import type { CSSProperties } from 'react';
import { CHIP } from './NodeChip';
import { textWidth } from './text';

/**
 * 처음 쓴 기술 = 노드 칩 바로 아래에 '주운 아이템'처럼 붙는 작은 칩 (core/stacks.ts firstStacks).
 * 모양은 STACK 값으로. 배치(core/layout)는 stackRowWidth로 줄 폭을 받아 간다.
 */
export const STACK = {
  height: 16,
  radius: 8,
  padX: 6,
  /** 반짝이 아이콘 크기 · 아이콘과 글자 사이 */
  icon: 7,
  iconGap: 3,
  gap: 4,
  fontSize: 10.5,
  /** 노드 칩 왼쪽 끝에서 들여쓰기 */
  indent: 6,
  /** 노드 칩 아래 두께에서 띄우는 거리 */
  offset: 4,
} as const;

/** 노드 칩 가운데 → 기술 줄 가운데 */
/** 기술 줄 가운데 높이 (칩 가운데 기준) — 칩 아래 두께 밑으로 offset만큼. 칩 크기는 무게마다 달라서 받아 간다 (CHIP_SIZE) */
export const stackRowY = (chip: { height: number; depth: number } = CHIP) => chip.height / 2 + chip.depth + STACK.offset + STACK.height / 2;
/** 기술 줄이 노드 칩 아래로 내려오는 높이 (칩 마우스 범위에 넣는다) */
export const STACK_ROW_BELOW = STACK.offset + STACK.height;

const chipW = (name: string) => STACK.padX * 2 + STACK.icon + STACK.iconGap + textWidth(name, STACK.fontSize);

export const stackRowWidth = (names: readonly string[]) =>
  names.length ? STACK.indent + names.reduce((w, n) => w + chipW(n), 0) + STACK.gap * (names.length - 1) : 0;

/** (0, 0) = 노드 칩 왼쪽 끝 · 세로 가운데 */
export function StackRow({ names, label, y = stackRowY() }: { names: readonly string[]; label: string; y?: number }) {
  let x = STACK.indent;
  return (
    <g transform={`translate(0,${y})`} className="pointer-events-none">
      {names.map((name, i) => {
        const w = chipW(name);
        const at = x;
        x += w + STACK.gap;
        return (
          <g key={name} transform={`translate(${at},0)`}>
            <g className="stack-pop" style={{ '--i': i } as CSSProperties}>
              <title>{`${name} — ${label}`}</title>
              <rect x={0} y={-STACK.height / 2} width={w} height={STACK.height} rx={STACK.radius} className="fill-paper stroke-chip-side" strokeWidth={1} />
              <Sparkle x={STACK.padX} size={STACK.icon} />
              <text
                x={STACK.padX + STACK.icon + STACK.iconGap}
                y={0.5}
                dominantBaseline="central"
                fontSize={STACK.fontSize}
                className="fill-ink-soft font-medium"
              >
                {name}
              </text>
            </g>
          </g>
        );
      })}
    </g>
  );
}

/** 네 갈래 반짝이 — 왼쪽 끝 x, 세로 가운데 0 */
function Sparkle({ x, size }: { x: number; size: number }) {
  const r = size / 2;
  const k = r * 0.28;
  const d = `M${r},${-r} L${r + k},${-k} L${size},0 L${r + k},${k} L${r},${r} L${r - k},${k} L0,0 L${r - k},${-k} Z`;
  return <path d={d} transform={`translate(${x},0)`} className="fill-ink" />;
}

/** 보기 패널(범례)에 쓰는 작은 견본 */
export function StackSample() {
  return (
    <svg width={28} height={16} viewBox="-1 -8 28 16" aria-hidden className="shrink-0">
      <rect x={0} y={-6} width={26} height={12} rx={6} className="fill-paper stroke-chip-side" strokeWidth={1} />
      <Sparkle x={5} size={7} />
      <rect x={15} y={-1} width={7} height={2} rx={1} className="fill-ink-faint" />
    </svg>
  );
}
