import { useId, type CSSProperties } from 'react';
import type { SiteNode } from '../../core/site';
import { clip, textWidth } from './text';

/**
 * 지도의 노드 = **기간만큼 늘어난 칩**. 아래 두께(옆면)가 보이는 버튼식 2.5D.
 *
 * 모양을 바꿀 땐 이 파일만 고치면 된다:
 *   CHIP        크기·둥글기·두께·글자·마우스 범위 (배치는 chipWidth로 폭을 받아 간다)
 *   KIND_STYLE  종류별 색 (값은 src/styles/tokens.css)
 * 칩 폭 = 기간 폭, 단 이름이 들어갈 만큼은 늘 넓다 (짧은 프로젝트는 이름 폭).
 * 이름 때문에 기간보다 넓어진 칩은 아래 두께(옆면)를 실제 기간만큼만 진하게 칠한다 (KIND_STYLE.bar).
 * ~~윗면 안쪽 막대~~는 글자 밑줄처럼 보여서 뺐다.
 * hover를 유지하면 윗면이 왼쪽부터 차오르고(charging), 다 차면 작게보기가 뜬다 — 차오르는 시간은 RiverMap이 준다.
 */
export const CHIP = {
  height: 24,
  /** height / 2 = 알약 */
  radius: 12,
  /** 아래 두께 */
  depth: 4,
  /** 올리면 윗면이 눌리는 깊이 */
  press: 1.5,
  padX: 11,
  fontSize: 12.5,
  /** 이름 최대 폭 (em — map/text.ts 어림 단위, 한글 14자쯤). 넘으면 … */
  labelMax: 12.2,
  /**
   * 마우스가 '올린' 걸로 치는 범위 — 칩 둘레로 가로·세로 이만큼 더.
   * 줄 간격(RiverMap ROW_H)의 빈틈보다 작게: 위아래 칩 범위가 겹치지 않도록
   */
  hitX: 6,
  hitY: 8,
  /** 실제 기간 막대(진한 두께)의 최소 폭 — 아주 짧은 기간도 둥근 끝에서 보이게 */
  barMin: 8,
} as const;

export type ChipKind = 'featured' | 'project' | 'activity' | 'unfinished';

export const chipKind = (n: SiteNode): ChipKind =>
  n.unfinished ? 'unfinished' : n.kind === 'activity' ? 'activity' : n.featured ? 'featured' : 'project';

/** 윗면 · 옆면 · 글자 · 차오르는 색 · 실제 기간(두께 중 진한 부분) (Tailwind 클래스). edge = 윗면 테두리 */
const KIND_STYLE: Record<ChipKind, { top: string; side: string; text: string; charge: string; bar: string; edge?: 'solid' | 'dashed' }> = {
  featured: { top: 'fill-ink', side: 'fill-chip-side-dark', text: 'fill-paper font-semibold', charge: 'fill-paper/20', bar: 'fill-ink-faint' },
  project: {
    top: 'fill-paper stroke-chip-side',
    side: 'fill-chip-side',
    text: 'fill-ink font-medium',
    charge: 'fill-ink/12',
    bar: 'fill-ink/45',
    edge: 'solid',
  },
  activity: { top: 'fill-surface stroke-line', side: 'fill-chip-side', text: 'fill-ink-soft', charge: 'fill-ink/12', bar: 'fill-ink/35', edge: 'solid' },
  unfinished: {
    top: 'fill-paper stroke-ink-faint',
    side: 'fill-surface',
    text: 'fill-ink-faint',
    charge: 'fill-ink/10',
    bar: 'fill-ink/25',
    edge: 'dashed',
  },
};

export const chipLabel = (title: string) => clip(title, CHIP.labelMax);

/** 이름이 들어가는 최소 폭 */
export const chipMinWidth = (label: string) => textWidth(label, CHIP.fontSize) + CHIP.padX * 2;

/** 실제 그리는 폭: 기간 폭과 이름 폭 중 넓은 쪽 */
export const chipWidth = (label: string, periodWidth: number) => Math.max(periodWidth, chipMinWidth(label));

type Props = {
  kind: ChipKind;
  label: string;
  width: number;
  /** 실제 기간 폭 — width보다 좁으면(이름 때문에 넓어진 칩) 두께를 이만큼만 진하게 */
  period?: number;
  /** 둘레에 고리 — 모달로 연 노드 · 키보드 포커스 */
  ring?: boolean;
  /** hover 유지 중 — 윗면이 이 시간(ms) 동안 왼쪽부터 차오른다 (다 차면 작게보기) */
  charging?: number | false;
  /** 칩 아래 붙은 것(처음 쓴 기술 줄)까지 마우스 범위에 넣기 */
  below?: { width: number; height: number };
};

/**
 * (0, 0) = 칩 왼쪽 끝 · 세로 가운데. 옆면을 아래에 깔고 윗면을 얹는다.
 * 감싼 <g>에 `group` 클래스가 있어야 올렸을 때 눌린다 (RiverMap).
 */
export function NodeChip({ kind, label, width, period, ring, charging, below }: Props) {
  const { height: h, radius: r, depth } = CHIP;
  const s = KIND_STYLE[kind];
  const clipId = useId();
  const sideClipId = useId();
  const short = period !== undefined && period < width - 1;
  // 마우스 범위: 칩(+아래 붙은 것) 둘레로 넉넉히. 눌려 내려가는 윗면이나 칩 사이 틈에서 hover가 끊기지 않게
  const hitBottom = h / 2 + depth + (below ? below.height + 2 : CHIP.hitY);
  return (
    <>
      <rect
        x={-CHIP.hitX}
        y={-h / 2 - CHIP.hitY}
        width={Math.max(width, below?.width ?? 0) + CHIP.hitX * 2}
        height={hitBottom + h / 2 + CHIP.hitY}
        fill="transparent"
      />
      {/* 고리 */}
      <rect
        x={-4}
        y={-h / 2 - 4}
        width={width + 8}
        height={h + depth + 8}
        rx={r + 4}
        strokeWidth={1.5}
        className={`pointer-events-none fill-none stroke-ink transition-opacity duration-150 ${ring ? 'opacity-100' : 'opacity-0'}`}
      />
      <rect x={0} y={-h / 2 + depth} width={width} height={h} rx={r} className={s.side} />
      {short && (
        <>
          <clipPath id={sideClipId}>
            <rect x={0} y={-h / 2 + depth} width={width} height={h} rx={r} />
          </clipPath>
          {/* 실제 기간: 옆면 모양으로 잘라서 왼쪽 둥근 끝을 따른다. 윗면이 덮고 아래 두께만 보인다 */}
          <rect
            x={0}
            y={-h / 2 + depth}
            width={Math.max(CHIP.barMin, period)}
            height={h}
            clipPath={`url(#${sideClipId})`}
            className={s.bar}
          />
        </>
      )}
      <g
        className="transition-transform duration-150 group-hover:translate-y-(--press) group-active:translate-y-(--press-deep)"
        style={{ '--press': `${CHIP.press}px`, '--press-deep': `${CHIP.depth - 1}px` } as CSSProperties}
      >
        <rect
          x={0}
          y={-h / 2}
          width={width}
          height={h}
          rx={r}
          className={s.top}
          strokeWidth={s.edge ? 1 : 0}
          strokeDasharray={s.edge === 'dashed' ? '3 2.5' : undefined}
        />
        {charging ? (
          <>
            <clipPath id={clipId}>
              <rect x={0} y={-h / 2} width={width} height={h} rx={r} />
            </clipPath>
            <rect
              x={0}
              y={-h / 2}
              width={width}
              height={h}
              clipPath={`url(#${clipId})`}
              className={`chip-charge ${s.charge}`}
              style={{ '--charge-ms': `${charging}ms` } as CSSProperties}
            />
          </>
        ) : null}
        <text x={CHIP.padX} y={0.5} dominantBaseline="central" fontSize={CHIP.fontSize} className={s.text}>
          {label}
        </text>
      </g>
    </>
  );
}

/** 보기 패널(범례)에 쓰는 작은 견본. bar = 두께를 진하게 칠할 길이 (범례의 '실제 기간') */
export function ChipSample({ kind, width = 26, bar }: { kind: ChipKind; width?: number; bar?: number }) {
  const s = KIND_STYLE[kind];
  const h = 12;
  return (
    <svg width={width + 2} height={h + 4} viewBox={`-1 -1 ${width + 2} ${h + 4}`} aria-hidden className="shrink-0">
      <rect x={0} y={2} width={width} height={h} rx={h / 2} className={s.side} />
      {bar && <rect x={0} y={2} width={bar} height={h} rx={h / 2} className={s.bar} />}
      <rect
        x={0}
        y={0}
        width={width}
        height={h}
        rx={h / 2}
        className={s.top}
        strokeWidth={s.edge ? 1 : 0}
        strokeDasharray={s.edge === 'dashed' ? '2.5 2' : undefined}
      />
    </svg>
  );
}
