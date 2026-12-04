import type { EdgeKind, NodeKind, Period } from './model.ts';
import { compareText, monthIndex } from './month.ts';

/**
 * 폰 지도(세로 git graph)의 배치. 순수 함수 — 화면(app/map/PhoneMap.tsx)은 결과를 그리기만 한다.
 *
 * 줄(row) = 노드 하나. **위가 최근** (시작 달이 늦은 것부터). 같은 달이면 緣의 하류가 위, 그다음 늦게 끝난 것이 위.
 * 칸(lane) = 왼쪽 거터의 세로 줄. 위에서 아래로 한 줄씩 훑으며 욕심껏(greedy) 정한다 — git log --graph와 같은 방식:
 *   1. 위에서 내려오는 선이 이 노드를 기다리던 칸이 있으면 그 칸에 점을 찍는다 (3에서 합치므로 기다리는 칸은 늘 하나).
 *   2. 기다리던 칸이 없으면 비어 있는 가장 왼쪽 칸.
 *   3. 아래 줄로 이어질 緣은 가까운(먼저 오는) 것부터: 이미 그 노드를 기다리는 칸이 있으면 거기로 합치고,
 *      아니면 처음 것은 이 노드의 칸을 이어 쓰고, 나머지는 비어 있는 가장 왼쪽 칸을 새로 잡는다.
 *   점을 찍은 칸은 비워지고, 끝에 붙은 빈 칸은 걷는다 → 빈 칸은 아래 줄에서 다시 쓴다.
 * 緣의 방향(상류·하류)은 칸에 안 쓴다 — 위 줄과 아래 줄을 잇는 선일 뿐. 구역(region)과 구역 緣은 그리지 않는다.
 */

export type RowNode = { id: string; kind: NodeKind; period: Period };
export type RowEdge = { from: string; to: string; kind?: EdgeKind };

export type PlacedRow = { id: string; row: number; lane: number };

/**
 * 緣 하나 = 위 줄 점 (row1, lane1) → via 칸을 따라 내려가 → 아래 줄 점 (row2, lane2).
 * 바로 다음 줄이면 via는 안 쓴다 (곧장 잇는다)
 */
export type RowLine = {
  from: string;
  to: string;
  kind: EdgeKind;
  row1: number;
  lane1: number;
  via: number;
  row2: number;
  lane2: number;
};

export type RowLayout = { rows: PlacedRow[]; lines: RowLine[]; lanes: number };

/** 위가 최근: 시작 달 내림차순 → 같은 달이면 하류가 위 → 늦게 끝난(흐르는 중) 것이 위 → id */
export function rowOrder(nodes: readonly RowNode[], edges: readonly RowEdge[]): RowNode[] {
  const start = (n: RowNode) => monthIndex(n.period.from);
  const end = (n: RowNode) => (n.period.to ? monthIndex(n.period.to) : Infinity);
  const isEdge = (from: string, to: string) => edges.some((e) => e.from === from && e.to === to);
  return [...nodes].sort(
    (a, b) =>
      start(b) - start(a) ||
      (isEdge(a.id, b.id) ? 1 : isEdge(b.id, a.id) ? -1 : 0) ||
      end(b) - end(a) ||
      compareText(a.id, b.id),
  );
}

export function layoutRows(nodes: readonly RowNode[], edges: readonly RowEdge[]): RowLayout {
  const shown = nodes.filter((n) => n.kind !== 'region');
  const ids = new Set(shown.map((n) => n.id));
  const kept = edges.filter((e) => ids.has(e.from) && ids.has(e.to) && e.from !== e.to);
  const order = rowOrder(shown, kept);
  const rowOf = new Map(order.map((n, i) => [n.id, i]));

  /** 위 줄 노드 → 아래 줄로 이어질 緣들 (가까운 것부터) */
  const below = new Map<string, RowEdge[]>();
  for (const e of kept) {
    const upper = rowOf.get(e.from)! < rowOf.get(e.to)! ? e.from : e.to;
    below.set(upper, [...(below.get(upper) ?? []), e]);
  }
  const lower = (e: RowEdge) => (rowOf.get(e.from)! > rowOf.get(e.to)! ? e.from : e.to);
  for (const list of below.values()) list.sort((a, b) => rowOf.get(lower(a))! - rowOf.get(lower(b))!);

  /** 칸마다 기다리는 아래 줄 노드 id (null = 빈 칸) */
  const active: (string | null)[] = [];
  const firstFree = () => {
    const i = active.indexOf(null);
    return i === -1 ? active.length : i;
  };
  /** 아래 줄 노드 id → 그 노드에 닿을 선들 (닿을 때 row2·lane2를 채운다) */
  const pending = new Map<string, RowLine[]>();
  const rows: PlacedRow[] = [];
  const lines: RowLine[] = [];
  let lanes = 0;

  order.forEach((n, row) => {
    const waiting = active.indexOf(n.id);
    const lane = waiting === -1 ? firstFree() : waiting;
    for (const line of pending.get(n.id) ?? []) {
      line.row2 = row;
      line.lane2 = lane;
    }
    rows.push({ id: n.id, row, lane });
    active[lane] = null;

    let ownUsed = false;
    for (const e of below.get(n.id) ?? []) {
      const target = lower(e);
      let via = active.indexOf(target);
      if (via === -1) {
        via = ownUsed ? firstFree() : lane;
        ownUsed = true;
        active[via] = target;
      }
      const line: RowLine = { from: e.from, to: e.to, kind: e.kind ?? 'flow', row1: row, lane1: lane, via, row2: -1, lane2: -1 };
      lines.push(line);
      pending.set(target, [...(pending.get(target) ?? []), line]);
    }
    lanes = Math.max(lanes, active.length, lane + 1);
    // 끝에 붙은 빈 칸은 걷는다 (오른쪽으로 쓸데없이 넓어지지 않게)
    while (active.length && active[active.length - 1] === null) active.pop();
  });

  return { rows, lines, lanes };
}
