import { compareText, monthIndex } from './month.ts';

type Span = { id: string; from: string; to?: string; lane?: number };

type Options = {
  /** 흐르는 중인 노드의 끝으로 칠 달 */
  now: string;
  /** 짧은 프로젝트도 화면에선 최소 폭이 있으니 그만큼은 차지한다고 본다 (달 수) */
  minSpan?: number;
  /** 같은 줄 앞뒤 노드 사이에 비울 달 수 */
  gap?: number;
};

/**
 * 줄 배정. lane을 정해 둔 노드는 그 줄에 두고, 나머지는 시작이 이른 순서로
 * 기간이 안 겹치는 가장 위 줄(0부터)에 놓는다.
 */
export function assignLanes(spans: readonly Span[], opts: Options): Map<string, number> {
  const { now, minSpan = 1, gap = 0 } = opts;
  const range = (s: Span): [number, number] => {
    const start = monthIndex(s.from);
    const end = Math.max(monthIndex(s.to ?? now), start + minSpan - 1);
    return [start, end + gap];
  };

  const taken = new Map<number, [number, number][]>();
  const isFree = (lane: number, [a, b]: [number, number]) =>
    !(taken.get(lane) ?? []).some(([c, d]) => a <= d && c <= b);
  const occupy = (lane: number, r: [number, number]) => taken.set(lane, [...(taken.get(lane) ?? []), r]);

  const lanes = new Map<string, number>();
  for (const s of spans) {
    if (s.lane === undefined) continue;
    lanes.set(s.id, s.lane);
    occupy(s.lane, range(s));
  }

  const rest = spans
    .filter((s) => s.lane === undefined)
    .sort((a, b) => compareText(a.from, b.from) || compareText(a.id, b.id));
  for (const s of rest) {
    const r = range(s);
    let lane = 0;
    while (!isFree(lane, r)) lane++;
    lanes.set(s.id, lane);
    occupy(lane, r);
  }
  return lanes;
}
