import { DEFAULT_LANG, LANGS, type Lang } from './model.ts';

/**
 * 주소 규칙 (vite `base` 뒤). 이력서 PDF에 박히므로 바꾸지 않는다.
 *   ''              지도 (ko)
 *   'mongolive'     mongolive 크게 열림 (ko)
 *   'en'            지도 (en)
 *   'en/mongolive'  mongolive 크게 열림 (en)
 * 화면(route.ts)과 빌드 때 깔리는 index.html 사본(plugin)이 같이 쓴다.
 */
export function toAddress(lang: Lang, id: string | null): string {
  return [lang === DEFAULT_LANG ? null : lang, id].filter(Boolean).join('/');
}

export function fromAddress(rest: string): { lang: Lang; id: string | null } {
  const parts = rest.split('/').filter(Boolean);
  const lang = (LANGS as readonly string[]).includes(parts[0]) ? (parts.shift() as Lang) : DEFAULT_LANG;
  return { lang, id: parts[0] ?? null };
}
