import { useLayoutEffect, useSyncExternalStore } from 'react';

/**
 * 밝게 / 어둡게 (12-05). 색 값은 src/styles/tokens.css의 [data-theme='dark'].
 * 고른 적 없으면 기기 설정을 따르고, 한 번 고르면 이 브라우저(주소별 localStorage)에 남는다.
 *
 *   useApplyTheme()  화면 맨 위에서 한 번 — 떠 있는 동안 <html data-theme>을 맞춘다 (지금은 에디터만)
 *   useTheme()       어디서든 — 지금 테마 + 바꾸기 (토글 버튼)
 */
export type Theme = 'light' | 'dark';

const KEY = 'theme';
const dark = () => window.matchMedia('(prefers-color-scheme: dark)');

function chosen(): Theme | null {
  const v = localStorage.getItem(KEY);
  return v === 'light' || v === 'dark' ? v : null;
}

function current(): Theme {
  return chosen() ?? (dark().matches ? 'dark' : 'light');
}

const listeners = new Set<() => void>();

function subscribe(onChange: () => void) {
  const media = dark();
  const onStorage = (e: StorageEvent) => e.key === KEY && onChange(); // 다른 탭에서 바꿔도
  listeners.add(onChange);
  media.addEventListener('change', onChange);
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(onChange);
    media.removeEventListener('change', onChange);
    window.removeEventListener('storage', onStorage);
  };
}

export function setTheme(theme: Theme) {
  localStorage.setItem(KEY, theme);
  listeners.forEach((l) => l());
}

export function useTheme() {
  const theme = useSyncExternalStore(subscribe, current);
  return [theme, setTheme] as const;
}

export function useApplyTheme() {
  const [theme] = useTheme();
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = theme;
    return () => {
      delete root.dataset.theme;
    };
  }, [theme]);
}
