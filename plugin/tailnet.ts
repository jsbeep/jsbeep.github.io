import type { IncomingMessage } from 'node:http';
import type { Plugin } from 'vite';

/**
 * 개발 서버를 모든 네트워크에 열 때(`DEV_TAILSCALE=1`) 이 기기 자신과 Tailscale 기기만 들인다.
 * 에디터 API가 content/에 파일을 쓰므로, 같은 와이파이의 다른 기기는 403으로 막는다.
 * Tailscale 주소: IPv4 100.64.0.0/10 (CGNAT), IPv6 fd7a:115c:a1e0::/48
 */
export function tailnetOnly(): Plugin {
  return {
    name: 'tailnet-only',
    configureServer(server) {
      server.middlewares.use(guard);
      server.httpServer?.on('upgrade', (req: IncomingMessage, socket) => {
        if (!allowed(req.socket.remoteAddress)) socket.destroy(); // HMR 웹소켓도
      });
    },
    configurePreviewServer(server) {
      server.middlewares.use(guard);
    },
  };
}

function guard(req: IncomingMessage, res: { statusCode: number; end(body?: string): void }, next: () => void) {
  if (allowed(req.socket.remoteAddress)) return next();
  res.statusCode = 403;
  res.end('tailnet only');
}

export function allowed(address: string | undefined): boolean {
  if (!address) return false;
  const ip = address.toLowerCase().replace(/^::ffff:/, '');
  if (ip === '127.0.0.1' || ip === '::1') return true;
  const v4 = /^(\d+)\.(\d+)\.\d+\.\d+$/.exec(ip);
  if (v4) return Number(v4[1]) === 100 && Number(v4[2]) >= 64 && Number(v4[2]) <= 127;
  return ip.startsWith('fd7a:115c:a1e0:');
}
