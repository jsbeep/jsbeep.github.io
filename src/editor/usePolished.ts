import { useCallback, useEffect, useRef, useState } from 'react';
import { POLISHED_API } from '../core/content-api';

/**
 * 손 다 본 노드 (임시, 12-05) — 하나씩 다듬어 가며 어디까지 했나 보려고.
 * 콘텐츠가 아니라서 graph.json엔 안 넣고 docs/polished.json에 (개발 서버 plugin/polished.ts).
 * 처음엔 localStorage에 뒀는데 주소(localhost · jsbin · IP)마다 따로라 → 파일로. 옛 localStorage 것은 처음 열 때 합친다.
 * 다 끝나면 이 파일 · plugin/polished.ts · POLISHED_API째 지운다
 */
const OLD_KEY = 'musubi.editor.polished';

const fromLocal = (): string[] => {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(OLD_KEY) ?? '[]');
    return Array.isArray(raw) ? raw.filter((v): v is string => typeof v === 'string') : [];
  } catch {
    return [];
  }
};

const put = (ids: Set<string>) =>
  fetch(POLISHED_API, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify([...ids]) });

export function usePolished() {
  const [polished, setAll] = useState<Set<string>>(() => new Set());
  /** 파일을 읽기 전엔 쓰지 않는다 (빈 목록으로 덮어쓰기 방지) */
  const loaded = useRef(false);

  useEffect(() => {
    let alive = true;
    void (async () => {
      const res = await fetch(POLISHED_API).catch(() => null);
      const file: unknown = res?.ok ? await res.json() : null;
      if (!alive || !Array.isArray(file)) return;
      const old = fromLocal();
      const all = new Set([...(file as string[]), ...old]);
      loaded.current = true;
      setAll(all);
      if (old.length) {
        const saved = await put(all).catch(() => null);
        if (saved?.ok) localStorage.removeItem(OLD_KEY);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const setPolished = useCallback((id: string, on: boolean) => {
    if (!loaded.current) return;
    setAll((prev) => {
      if (prev.has(id) === on) return prev;
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      void put(next);
      return next;
    });
  }, []);
  return { polished, setPolished };
}
