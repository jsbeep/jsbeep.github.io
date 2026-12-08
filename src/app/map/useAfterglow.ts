import { useEffect, useRef, useState } from 'react';

/** 닫은 뒤 그 노드의 계보 · 緣이 진하게 남는 시간 */
export const AFTERGLOW_MS = 1400;

/**
 * 연 노드 — 크게보기를 닫은 뒤에도 잠깐 그 노드를 돌려준다 (어디서 왔고 어디로 갔는지 한 번 더 보이게, 12-08).
 * 열려 있으면 그 노드, 닫은 직후 AFTERGLOW_MS 동안은 방금 닫은 노드, 그 뒤엔 null.
 * 폰 지도(PhoneMap)와 PC 지도(RiverMap)가 같이 쓴다 — 사라질 땐 각 지도의 전환(색 · 투명도)으로 옅어진다
 */
export function useAfterglow(selected: string | null | undefined): string | null {
  const [after, setAfter] = useState<string | null>(null);
  const was = useRef(selected);
  useEffect(() => {
    const prev = was.current;
    was.current = selected;
    if (!prev || selected) {
      setAfter(null);
      return;
    }
    setAfter(prev);
    const t = window.setTimeout(() => setAfter(null), AFTERGLOW_MS);
    return () => window.clearTimeout(t);
  }, [selected]);
  return selected ?? after;
}
