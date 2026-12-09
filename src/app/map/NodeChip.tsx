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
 * 흐르는 중인 칩은 오른쪽 끝을 둥글게 닫지 않고 옅게 풀어 둔다 (open · CHIP.openFade). 글자는 안 흐려진다.
 * ~~윗면 안쪽 막대~~는 글자 밑줄처럼 보여서 뺐다.
 * 올린 칩은 윗면이 눌리고(press), 그 계보 칩은 윗면이 떠오른다(lift) — 지도 전체를 흐리는 대신.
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
  /** 흐르는 중인 칩의 열린 끝: 오른쪽 끝에서 이만큼 옅어지며 사라진다. 이름 뒤로 이만큼은 늘 남긴다 */
  openFade: 28,
  /** 계보 칩이 떠오르는 높이 — 올린 칩은 press만큼 눌리고, 이어진 칩은 이만큼 떠오른다 */
  lift: 2,
} as const;

export type ChipKind = 'featured' | 'project' | 'activity' | 'unfinished';

export const chipKind = (n: SiteNode): ChipKind =>
  n.unfinished ? 'unfinished' : n.kind === 'activity' ? 'activity' : n.featured ? 'featured' : 'project';

/**
 * 칩 무게 = 글 깊이 (12-09, core/depth.ts). 모양(알약 + 아래 두께)은 그대로, 높이 · 두께 · 글자 굵기 · 색만 다르다.
 * 깊게 쓴 것과 요약뿐인 것이 같은 무게로 보이지 않게. 대표는 늘 deep.
 * 글자 크기는 deep만 크게 (12-09) — 칩 폭도 따라 넓어져서 지도 배치(mapLayout)가 무게별 글자 크기로 잰다
 */
export type ChipWeight = 'deep' | 'brief' | 'stub';
export const chipWeight = (n: SiteNode): ChipWeight => (chipKind(n) === 'featured' ? 'deep' : n.depth);

/** 무게별 높이 · 두께 · 글자 크기 (CHIP.height · CHIP.depth · CHIP.fontSize는 기준값 — 에디터 캔버스가 쓴다) */
export const CHIP_SIZE: Record<ChipWeight, { height: number; depth: number; fontSize: number }> = {
  deep: { height: 26, depth: 5, fontSize: 14 },
  brief: { height: 23, depth: 3, fontSize: CHIP.fontSize },
  stub: { height: 20, depth: 1.5, fontSize: CHIP.fontSize },
};

/** 요약뿐(stub)은 글자를 보통 굵기 · 한 톤 옅게, 테두리도 옅게 (글자는 ink-mute까지만 — 대비 기준) */
const STUB_TONE: Partial<Record<ChipKind, Partial<(typeof KIND_STYLE)[ChipKind]>>> = {
  project: { top: 'fill-paper stroke-line', text: 'fill-ink-soft' },
  activity: { text: 'fill-ink-mute' },
};

/** 윗면 · 옆면 · 글자 · 실제 기간(두께 중 진한 부분) (Tailwind 클래스). edge = 윗면 테두리 */
const KIND_STYLE: Record<ChipKind, { top: string; side: string; text: string; bar: string; edge?: 'solid' | 'dashed' }> = {
  featured: { top: 'fill-ink', side: 'fill-chip-side-dark', text: 'fill-paper font-semibold', bar: 'fill-ink-faint' },
  project: {
    top: 'fill-paper stroke-chip-side',
    side: 'fill-chip-side',
    text: 'fill-ink font-medium',
    bar: 'fill-ink/45',
    edge: 'solid',
  },
  activity: { top: 'fill-surface stroke-line', side: 'fill-chip-side', text: 'fill-ink-soft', bar: 'fill-ink/35', edge: 'solid' },
  unfinished: {
    top: 'fill-paper stroke-ink-faint',
    side: 'fill-surface',
    text: 'fill-ink-mute',
    bar: 'fill-ink/25',
    edge: 'dashed',
  },
};

/** 배치에 쓰는 이름: labelMax까지 (넘으면 …) */
export const chipLabel = (title: string) => clip(title, CHIP.labelMax);

/** 그리는 이름: 기간 때문에 칩이 넉넉하면 그 안에 들어가는 만큼 더 (칩 폭은 안 바뀐다 — 기간 폭 안에서만 늘어나므로) */
export const chipLabelIn = (title: string, periodWidth: number, fontSize: number = CHIP.fontSize) =>
  clip(title, Math.max(CHIP.labelMax, (periodWidth - CHIP.padX * 2) / fontSize));

/** 이름이 들어가는 최소 폭 */
export const chipMinWidth = (label: string, fontSize: number = CHIP.fontSize) => textWidth(label, fontSize) + CHIP.padX * 2;

/** 실제 그리는 폭: 기간 폭과 이름 폭 중 넓은 쪽. 흐르는 중(open)이면 이름 뒤로 열린 끝 자리를 더 둔다 */
export const chipWidth = (label: string, periodWidth: number, open = false, fontSize: number = CHIP.fontSize) =>
  Math.max(periodWidth, chipMinWidth(label, fontSize) + (open ? CHIP.openFade - CHIP.padX : 0));

type Props = {
  kind: ChipKind;
  /** 무게 (chipWeight) — 높이 · 두께 · 글자. 없으면 기준값 */
  weight?: ChipWeight;
  label: string;
  width: number;
  /** 실제 기간 폭 — width보다 좁으면(이름 때문에 넓어진 칩) 두께를 이만큼만 진하게 */
  period?: number;
  /** 흐르는 중 — 오른쪽 끝을 열어 둔다 */
  open?: boolean;
  /** 둘레에 고리 — 모달로 연 노드 · 키보드 포커스 */
  ring?: boolean;
  /** 떠오름 — 올리거나 고른 노드의 계보 (윗면이 CHIP.lift만큼 올라가 두께가 두꺼워 보인다) */
  lift?: boolean;
  /** 칩 아래 붙은 것(처음 쓴 기술 줄)까지 마우스 범위에 넣기 */
  below?: { width: number; height: number };
};

/**
 * (0, 0) = 칩 왼쪽 끝 · 세로 가운데. 옆면을 아래에 깔고 윗면을 얹는다.
 * 감싼 <g>에 `group` 클래스가 있어야 올렸을 때 눌린다 (RiverMap).
 */
export function NodeChip({ kind, weight, label, width, period, open, ring, lift, below }: Props) {
  const { height: h, depth, fontSize } = weight ? CHIP_SIZE[weight] : CHIP;
  const r = h / 2;
  const s = weight === 'stub' ? { ...KIND_STYLE[kind], ...STUB_TONE[kind] } : KIND_STYLE[kind];
  const sideClipId = useId();
  const fadeId = useId();
  const short = period !== undefined && period < width - 1;
  /** 모양 폭. 열린 끝이면 둥근 끝을 마스크 밖(width 너머)으로 밀어서 안 보이게 — 옅어지는 구간에 둥근 테가 비치지 않는다 */
  const shapeW = open ? width + r : width;
  /** 올리면 윗면이 눌리고, 계보면 떠오른다 — 윗면과 글자가 같이 (둘이 다른 묶음이라 같은 걸 두 번 건다) */
  const press = {
    className:
      'translate-y-(--lift) transition-transform duration-200 group-hover:translate-y-(--press) group-active:translate-y-(--press-deep)',
    style: {
      '--lift': `${lift ? -CHIP.lift : 0}px`,
      // 눌림은 두께 안에서 (얇은 칩은 덜 눌린다)
      '--press': `${Math.min(CHIP.press, depth * 0.6)}px`,
      '--press-deep': `${Math.max(0.5, depth - 1)}px`,
    } as CSSProperties,
  };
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
      {open && <OpenEnd id={fadeId} width={width} height={h} />}
      {/*
        모양(고리·옆면·윗면)은 한 묶음에 열린 끝 마스크를 한 번만 건다.
        따로 걸면 겹친 가운데만 진하고 윗면 위쪽·두께 아래쪽 띠가 옅어져서, 옅어지는 끝에 흰 테두리가 생긴다 (12-04)
      */}
      <g mask={open ? `url(#${fadeId})` : undefined}>
        {/* 고리 */}
        <rect
          x={-4}
          y={-h / 2 - 4}
          width={shapeW + 8}
          height={h + depth + 8}
          rx={r + 4}
          strokeWidth={1.5}
          className={`pointer-events-none fill-none stroke-ink transition-opacity duration-150 ${ring ? 'opacity-100' : 'opacity-0'}`}
        />
        <rect x={0} y={-h / 2 + depth} width={shapeW} height={h} rx={r} className={s.side} />
        {short && (
          <>
            <clipPath id={sideClipId}>
              <rect x={0} y={-h / 2 + depth} width={shapeW} height={h} rx={r} />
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
        <g {...press}>
          <rect
            x={0}
            y={-h / 2}
            width={shapeW}
            height={h}
            rx={r}
            className={s.top}
            strokeWidth={s.edge ? 1 : 0}
            strokeDasharray={s.edge === 'dashed' ? '3 2.5' : undefined}
          />
        </g>
      </g>
      {/* 글자는 마스크 밖 — 열린 끝이어도 안 흐려진다 */}
      <g {...press}>
        <text x={CHIP.padX} y={0.5} dominantBaseline="central" fontSize={fontSize} className={s.text}>
          {label}
        </text>
      </g>
    </>
  );
}

/**
 * 열린 끝 마스크: 오른쪽 끝 fadeLen 만큼 흰색(보임) → 검은색(안 보임). (0, 0) = 칩 왼쪽 끝 · 세로 가운데.
 * 위아래·왼쪽은 넉넉히 (고리·두께까지)
 */
function OpenEnd({ id, width, height, fadeLen = CHIP.openFade }: { id: string; width: number; height: number; fadeLen?: number }) {
  const gradId = `${id}-g`;
  const [x0, y0, h] = [-8, -height * 1.5, height * 3];
  return (
    <defs>
      <linearGradient id={gradId}>
        <stop offset={0} stopColor="white" />
        <stop offset={1} stopColor="black" />
      </linearGradient>
      <mask id={id} maskUnits="userSpaceOnUse" x={x0} y={y0} width={width - x0 + 8} height={h}>
        <rect x={x0} y={y0} width={width - fadeLen - x0} height={h} fill="white" />
        <rect x={width - fadeLen} y={y0} width={fadeLen} height={h} fill={`url(#${gradId})`} />
      </mask>
    </defs>
  );
}

/** 보기 패널(범례)에 쓰는 작은 견본. bar = 두께를 진하게 칠할 길이 (범례의 '실제 기간') · open = 흐르는 중 */
export function ChipSample({ kind, width = 26, bar, open }: { kind: ChipKind; width?: number; bar?: number; open?: boolean }) {
  const s = KIND_STYLE[kind];
  const h = 12;
  const fadeId = useId();
  /** 열린 끝이면 둥근 끝을 마스크 밖으로 (NodeChip과 같은 이유) */
  const shapeW = open ? width + h / 2 : width;
  return (
    <svg width={width + 2} height={h + 4} viewBox={`-1 -1 ${width + 2} ${h + 4}`} aria-hidden className="shrink-0">
      {open && <OpenEnd id={fadeId} width={width} height={h} fadeLen={14} />}
      <g mask={open ? `url(#${fadeId})` : undefined}>
        <rect x={0} y={2} width={shapeW} height={h} rx={h / 2} className={s.side} />
        {bar && <rect x={0} y={2} width={bar} height={h} rx={h / 2} className={s.bar} />}
        <rect
          x={0}
          y={0}
          width={shapeW}
          height={h}
          rx={h / 2}
          className={s.top}
          strokeWidth={s.edge ? 1 : 0}
          strokeDasharray={s.edge === 'dashed' ? '2.5 2' : undefined}
        />
      </g>
    </svg>
  );
}
