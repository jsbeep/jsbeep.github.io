import { useCallback, useEffect, useState } from 'react';

/**
 * 손 다 본 노드 (임시, 12-05) — 하나씩 다듬어 가며 어디까지 했나 보려고.
 * 콘텐츠가 아니라서 graph.json엔 안 넣고 이 브라우저(localStorage)에만. 다 끝나면 이 파일째 지운다
 */
const KEY = 'musubi.editor.polished';

const load = (): Set<string> => {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return new Set(Array.isArray(raw) ? raw.filter((v): v is string => typeof v === 'string') : []);
  } catch {
    return new Set();
  }
};

export function usePolished() {
  const [polished, setAll] = useState(load);
  useEffect(() => {
    localStorage.setItem(KEY, JSON.stringify([...polished].sort()));
  }, [polished]);
  const setPolished = useCallback(
    (id: string, on: boolean) =>
      setAll((prev) => {
        if (prev.has(id) === on) return prev;
        const next = new Set(prev);
        if (on) next.add(id);
        else next.delete(id);
        return next;
      }),
    [],
  );
  return { polished, setPolished };
}
