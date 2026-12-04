/**
 * 주소 ⇄ 화면 상태. 라우터 라이브러리 대신 이 파일 하나 — 페이지가 늘면 여기만 갈아끼운다.
 * 주소엔 '언어 + 크게 열린 프로젝트'만. hover·미리보기는 주소에 안 남긴다.
 *
 * 모달은 전부 방문 기록에 한 칸씩 남겨서 뒤로가기로 닫힌다.
 *   open  크게 열린 프로젝트 — 주소에 (<base>/<id>, 공유·이력서 링크)
 *   peek  주소 없이 연 모달 (활동·미완·구역) — 주소는 그대로, 기록의 state에만
 */

import { useCallback, useMemo, useSyncExternalStore } from 'react';
import { fromAddress, toAddress } from '../core/address';
import type { Lang } from '../core/model';

export type Route = { lang: Lang; open: string | null; peek: string | null };

/** history.state에 넣는 것. ours = 이 사이트가 쌓은 칸 (뒤로가도 사이트 안) */
type HistoryState = { ours?: boolean; peek?: string | null } | null;

const BASE = import.meta.env.BASE_URL;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((fn) => fn());

const subscribe = (fn: () => void) => {
  listeners.add(fn);
  window.addEventListener('popstate', fn);
  return () => {
    listeners.delete(fn);
    window.removeEventListener('popstate', fn);
  };
};
const historyState = () => window.history.state as HistoryState;
/** 주소 + peek를 한 문자열로 (useSyncExternalStore는 값이 같으면 다시 안 그린다) */
const getSnapshot = () => `${window.location.pathname}\n${historyState()?.peek ?? ''}`;

export function readRoute(pathname: string, peek: string | null = null): Route {
  const rest = pathname.startsWith(BASE) ? pathname.slice(BASE.length) : '';
  const { lang, id } = fromAddress(rest);
  return { lang, open: id, peek };
}

export const routeUrl = (route: Pick<Route, 'lang' | 'open'>) => BASE + toAddress(route.lang, route.open);

/** push: 뒤로가기로 돌아올 자리 / replace: 기록 안 남김 (언어 바꾸기, 모달 안에서 옮겨 가기) */
export type Go = (next: Route, how?: 'push' | 'replace') => void;

export function useRoute(): { route: Route; go: Go } {
  const snapshot = useSyncExternalStore(subscribe, getSnapshot);
  const route = useMemo(() => {
    const [pathname, peek] = snapshot.split('\n');
    return readRoute(pathname, peek || null);
  }, [snapshot]);
  const go = useCallback<Go>((next, how = 'push') => {
    const url = routeUrl(next);
    const peek = next.peek ?? null;
    const cur = historyState();
    if (url === window.location.pathname && (cur?.peek ?? null) === peek) return;
    if (how === 'push') window.history.pushState({ ours: true, peek } satisfies HistoryState, '', url);
    else window.history.replaceState({ ours: cur?.ours ?? false, peek } satisfies HistoryState, '', url);
    emit();
  }, []);
  return { route, go };
}

/**
 * 모달 닫기. 이 사이트 안에서 연 거면 뒤로가기와 같게,
 * 이력서 링크로 바로 들어온 거면 사이트 밖으로 나가지 않게 주소만 바꿔치기.
 */
export function closeOpen(route: Route, go: Go) {
  if (historyState()?.ours) window.history.back();
  else go({ ...route, open: null, peek: null }, 'replace');
}
