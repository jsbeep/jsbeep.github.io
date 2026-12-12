import type { Plugin } from 'vite';
import { SITE_URL } from '../src/core/model.ts';

/**
 * 방문 통계 (Umami, 12-12) — 배포 빌드에만. 개발 서버 · 에디터 · Tailscale 접속은 안 센다.
 * 사이트에 처음 들어올 때만 한 번 센다 (어느 주소로 들어왔나: 지도 / 이력서 링크 /<id>/).
 * 사이트 안에서 옮겨 다니는 건(pushState) 안 센다 — auto-track을 끄고 불러진 뒤 track() 한 번.
 * data-domains: 배포 주소에서만 (vite preview · 로컬에서 연 dist/는 안 셈).
 * 내 방문 빼기: 배포 사이트 콘솔에서 localStorage.setItem('umami.disabled', 1)
 * 주소마다 index.html 사본 · 404.html은 이게 들어간 index.html을 복사하니 전부 들어간다.
 */
const WEBSITE_ID = 'aa202da2-ff68-4353-9074-638268ea578a';

export function analyticsPlugin(): Plugin {
  return {
    name: 'analytics',
    apply: 'build',
    transformIndexHtml: () => [
      {
        tag: 'script',
        injectTo: 'head',
        attrs: {
          defer: true,
          src: 'https://cloud.umami.is/script.js',
          'data-website-id': WEBSITE_ID,
          'data-domains': new URL(SITE_URL).host,
          'data-auto-track': 'false',
          onload: 'umami.track()',
        },
      },
    ],
  };
}
