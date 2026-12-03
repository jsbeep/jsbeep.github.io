import { useSyncExternalStore } from 'react';
import initial from 'virtual:site';
import type { Site } from '../core/site';

/** 화면용 데이터. 개발 중엔 content/가 바뀌면 새로고침 없이 갈아 끼운다 */
let current: Site = initial;
const listeners = new Set<() => void>();

const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

export function useSite(): Site {
  return useSyncExternalStore(subscribe, () => current);
}

if (import.meta.hot) {
  import.meta.hot.accept('virtual:site', (mod) => {
    if (!mod) return;
    current = mod.default as Site;
    listeners.forEach((fn) => fn());
  });
}
