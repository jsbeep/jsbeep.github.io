import { describe, expect, it } from 'vitest';
import { allowed } from './tailnet.ts';

describe('Tailscale만 들이기', () => {
  it('이 기기와 Tailscale 주소는 들이고, 같은 와이파이·바깥은 막는다', () => {
    for (const ip of ['127.0.0.1', '::1', '::ffff:127.0.0.1', '100.72.98.26', '::ffff:100.64.0.1', '100.127.255.254', 'fd7a:115c:a1e0::e501:62f2']) {
      expect(allowed(ip), ip).toBe(true);
    }
    for (const ip of [undefined, '192.168.0.10', '::ffff:10.0.0.2', '100.63.255.255', '100.128.0.1', '8.8.8.8', 'fe80::1']) {
      expect(allowed(ip), String(ip)).toBe(false);
    }
  });
});
