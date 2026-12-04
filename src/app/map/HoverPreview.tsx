import { useLayoutEffect, useRef, type ReactNode } from 'react';
import type { Lang } from '../../core/model';
import { formatPeriod } from '../../core/month';
import type { SiteNode } from '../../core/site';
import type { Words } from '../words';

/**
 * 지도에서 노드를 보는 세 단계
 *   미리보기   hover 하자마자          HoverPreview (이 파일) — 마우스를 따라다니는 작은 말풍선
 *   작게보기   hover를 SMALL_VIEW_DELAY_MS 유지 (칩이 다 차오르면)   SmallView (./SmallView.tsx)
 *   크게보기   클릭                    LargeView (../LargeView.tsx) — 모달
 * 緣(선)에 올리면 그 緣의 메모가 같은 말풍선(FollowTip)으로 뜬다 — EdgeTip (./EdgeTip.tsx)
 */

export type HoverProps = {
  node: SiteNode;
  lang: Lang;
  words: Words;
  /** 뜰 자리 = 그때의 마우스 위치 (화면 좌표) */
  x: number;
  y: number;
};

export const kindOf = (n: SiteNode) => (n.unfinished ? 'unfinished' : n.kind === 'project' && n.featured ? 'featured' : n.kind);

/**
 * 미리보기 — 이름 전체 · 종류 · 기간. 누를 수 없고 마우스를 따라다닌다.
 */
export function HoverPreview({ node, lang, words, x, y }: HoverProps) {
  return (
    <FollowTip key={node.id} x={x} y={y}>
      <p className="text-[13px] leading-snug font-semibold">{node.text[lang].title}</p>
      <p className="mt-0.5 text-[11px] text-paper/60">
        {words.kinds[kindOf(node)]} · {formatPeriod(node.period, words.ongoing)}
      </p>
    </FollowTip>
  );
}

/**
 * 마우스를 따라다니는 검은 말풍선 (노드 미리보기 · 緣 메모가 같이 쓴다). 누를 수 없다.
 * 따라다닐 땐 다시 그리지 않고 DOM 위치만 옮긴다 (지도 전체를 다시 그리지 않게). 화면 끝에 가까우면 반대쪽으로.
 * 내용이 바뀌면 key를 바꿔서 새로 띄운다 (크기를 다시 잰다)
 */
export function FollowTip({ x, y, children }: { x: number; y: number; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    const place = (px: number, py: number) => {
      const left = px + 14 + w > window.innerWidth - 8 ? px - w - 10 : px + 14;
      const top = py + 18 + h > window.innerHeight - 8 ? py - h - 10 : py + 18;
      el.style.transform = `translate(${left}px, ${top}px)`;
    };
    place(x, y);
    const onMove = (e: PointerEvent) => place(e.clientX, e.clientY);
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, [x, y]);

  return (
    <div ref={ref} role="tooltip" className="tip-in pointer-events-none fixed top-0 left-0 z-30 max-w-72 rounded-xl bg-ink px-3 py-2 text-paper shadow-lg">
      {children}
    </div>
  );
}
