import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { contentPlugin } from './plugin/content.ts';

export default defineConfig({
  // GitHub Pages: jsbeep.github.io/untitled/ — 주소별 index.html 사본이 하위 경로에 깔리므로 상대경로가 아닌 절대 base
  base: '/untitled/',
  plugins: [react(), tailwindcss(), contentPlugin()],
});
