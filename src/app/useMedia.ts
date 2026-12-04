import { useSyncExternalStore } from 'react';

/** CSS 미디어 질의가 지금 맞는가 — 화면을 돌리거나 창 크기를 바꾸면 따라 바뀐다 */
export function useMedia(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const m = window.matchMedia(query);
      m.addEventListener('change', onChange);
      return () => m.removeEventListener('change', onChange);
    },
    () => window.matchMedia(query).matches,
  );
}
