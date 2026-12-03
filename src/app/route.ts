/**
 * 주소 ⇄ 화면 상태. 라우터 라이브러리 대신 이 파일 하나 — 페이지가 늘면 여기만 갈아끼운다.
 * 주소엔 '언어 + 크게 열린 프로젝트'만. hover·미리보기는 주소에 안 남긴다.
 */

import { useCallback, useMemo, useSyncExternalStore } from 'react';
import { fromAddress, toAddress } from '../core/address';
import type { Lang } from '../core/model';

export type Route = { lang: Lang; open: string | null };

const BASE = import.meta.env.BASE_URL;
const listeners = new Set<() => void>();

const subscribe = (fn: () => void) => {
  listeners.add(fn);
  window.addEventListener('popstate', fn);
  return () => {
    listeners.delete(fn);
    window.removeEventListener('popstate', fn);
  };
};
const getPath = () => window.location.pathname;

export function readRoute(pathname: string): Route {
  const rest = pathname.startsWith(BASE) ? pathname.slice(BASE.length) : '';
  const { lang, id } = fromAddress(rest);
  return { lang, open: id };
}

export const routeUrl = (route: Route) => BASE + toAddress(route.lang, route.open);

/** push: 뒤로가기로 돌아올 자리 / replace: 기록 안 남김 (언어 바꾸기 등) */
export type Go = (next: Route, how?: 'push' | 'replace') => void;

export function useRoute(): { route: Route; go: Go } {
  const pathname = useSyncExternalStore(subscribe, getPath);
  const route = useMemo(() => readRoute(pathname), [pathname]);
  const go = useCallback<Go>((next, how = 'push') => {
    const url = routeUrl(next);
    if (url === window.location.pathname) return;
    if (how === 'push') window.history.pushState({ ours: true }, '', url);
    else window.history.replaceState(window.history.state, '', url);
    listeners.forEach((fn) => fn());
  }, []);
  return { route, go };
}

/**
 * 크게 연 걸 닫기. 이 사이트 안에서 연 거면 뒤로가기와 같게,
 * 이력서 링크로 바로 들어온 거면 사이트 밖으로 나가지 않게 주소만 바꿔치기.
 */
export function closeOpen(route: Route, go: Go) {
  if ((window.history.state as { ours?: boolean } | null)?.ours) window.history.back();
  else go({ ...route, open: null }, 'replace');
}
