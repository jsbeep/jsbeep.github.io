import { useLayoutEffect, useRef, type ReactNode } from 'react';
import type { Lang } from '../../core/model';
import { formatPeriod } from '../../core/month';
import type { SiteNode } from '../../core/site';
import { StackTags } from '../StackTags';
import type { Words } from '../words';

/**
 * 지도에서 노드를 보는 두 단계
 *   미리보기   hover 하자마자   HoverPreview (이 파일) — 마우스를 따라다니는 카드
 *   크게보기   클릭             LargeView (../LargeView.tsx) — 모달
 * 緣(선)에 올리면 그 緣의 메모가 같은 따라다니기(FollowTip)로 뜬다 — EdgeTip (./EdgeTip.tsx)
 * (12-04: 즉시 뜨던 작은 말풍선과 hover 유지 → 작게보기를 합쳤다. 작게보기 내용이 곧 미리보기)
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
 * 대표 미디어 — 카드 맨 위에 가장자리까지 꽉 차게. 16:9 고정이라 그림이 늦게 와도 카드 크기가 안 바뀐다
 * (FollowTip은 뜰 때 한 번 재서 자리를 잡는다). 영상은 소리 없이 되풀이 (12-05)
 */
function Cover({ url, kind, poster }: NonNullable<SiteNode['cover']>) {
  return (
    <div className="-mx-4 -mt-4 mb-3 aspect-video overflow-hidden rounded-t-2xl border-b border-line bg-surface">
      {kind === 'video' ? (
        <video src={url} poster={poster} className="size-full object-cover" muted autoPlay loop playsInline preload="auto" />
      ) : (
        <img src={url} alt="" className="size-full object-cover" decoding="async" />
      )}
    </div>
  );
}

/**
 * 미리보기 — (대표 미디어) · 종류 · 이름 전체 · 기간·맥락·팀 · 요약 · 역할 · 기술. 누를 수 없고 마우스를 따라다닌다 (누르면 크게보기).
 */
export function HoverPreview({ node, lang, words, x, y }: HoverProps) {
  const t = node.text[lang];
  const meta = [formatPeriod(node.period, words.ongoing), t.context, node.team && words.team(node.team)].filter(Boolean);
  return (
    <FollowTip key={node.id} x={x} y={y} card>
      {node.cover && <Cover {...node.cover} />}
      <p className="text-[11px] font-medium text-ink-faint">{words.kinds[kindOf(node)]}</p>
      <p className="mt-0.5 font-semibold text-ink">{t.title}</p>
      <p className="mt-0.5 text-xs text-ink-faint">{meta.join(' · ')}</p>
      {t.summary && <p className="mt-2 leading-relaxed text-ink-soft">{t.summary}</p>}
      {t.role && <p className="mt-2 text-ink">{t.role}</p>}
      <StackTags stack={node.stack} className="mt-3" />
      <p className="mt-3 border-t border-line pt-2 text-xs text-ink-faint">{words.clickToOpen}</p>
    </FollowTip>
  );
}

/** 마우스에서 떨어지는 거리 · 화면 끝 여백 */
const GAP = { x: 14, y: 18, flip: 10, edge: 8 };

/**
 * 마우스를 따라다니는 상자. 누를 수 없다. card = 흰 카드(미리보기) · 아니면 검은 말풍선(緣 메모).
 * 따라다닐 땐 다시 그리지 않고 DOM 위치만 옮긴다 (지도 전체를 다시 그리지 않게).
 * 화면 끝에 가까우면 반대쪽으로 펴고, 양쪽 다 모자라면 화면 안에 붙인다.
 * 내용이 바뀌면 key를 바꿔서 새로 띄운다 (크기를 다시 잰다)
 */
export function FollowTip({ x, y, card, children }: { x: number; y: number; card?: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    const fit = (p: number, size: number, gap: number, view: number) => {
      const at = p + gap + size > view - GAP.edge ? p - size - GAP.flip : p + gap;
      return Math.max(GAP.edge, Math.min(at, view - size - GAP.edge));
    };
    const place = (px: number, py: number) => {
      el.style.transform = `translate(${fit(px, w, GAP.x, window.innerWidth)}px, ${fit(py, h, GAP.y, window.innerHeight)}px)`;
    };
    place(x, y);
    const onMove = (e: PointerEvent) => place(e.clientX, e.clientY);
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, [x, y]);

  return (
    <div
      ref={ref}
      role="tooltip"
      className={`pointer-events-none fixed top-0 left-0 z-30 ${
        card
          ? 'preview-in w-82 rounded-2xl border border-line bg-paper p-4 text-sm shadow-[0_16px_40px_-16px_rgb(0_0_0/0.3)]'
          : 'tip-in max-w-72 rounded-xl bg-ink px-3 py-2 text-paper shadow-lg'
      }`}
    >
      {children}
    </div>
  );
}
