import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { hostname } from 'node:os';
import { defineConfig, loadEnv } from 'vite';
import { analyticsPlugin } from './plugin/analytics.ts';
import { contentPlugin } from './plugin/content.ts';
import { polishedPlugin } from './plugin/polished.ts';
import { tailnetOnly } from './plugin/tailnet.ts';

export default defineConfig(({ mode }) => {
  // 기기마다 다른 설정은 .env.local (git에 안 올라감). DEV_로 시작하는 것만 읽고, 화면 번들엔 안 들어간다
  const env = loadEnv(mode, process.cwd(), 'DEV_');
  // DEV_TAILSCALE=1: Tailscale 기기에서도 개발 서버(사이트·에디터)를 연다 — 이 기기 + Tailscale 주소만 들임.
  // IP로도, 기기 이름(MagicDNS: http://<이 기기 이름>:5173 · <이름>.<tailnet>.ts.net)으로도 접속 (12-05)
  const tailnet = env.DEV_TAILSCALE === '1';
  const open = tailnet ? { host: true, allowedHosts: [hostname().toLowerCase(), '.ts.net'] } : {};

  return {
    // GitHub Pages 사용자 사이트: jsbeep.github.io/ 바로 아래. 노드 주소는 /<id> — 주소별 index.html 사본이 하위 경로에 깔리므로 상대경로가 아닌 절대 base
    base: '/',
    plugins: [react(), tailwindcss(), contentPlugin(), polishedPlugin(), analyticsPlugin(), tailnet && tailnetOnly()],
    server: open,
    preview: open,
  };
});
