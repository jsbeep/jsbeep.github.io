import { neighbors, reaches } from './dag.ts';
import { MONTH_PATTERN, type EdgeKind, type NodeKind, type Period } from './model.ts';
import { monthIndex } from './month.ts';

/**
 * 배포 화면(지도)의 배치. 순수 함수 — 화면은 결과를 SVG로 그리기만 한다.
 *
 * 가로 = 시간. 달마다 폭이 다르다: 그달 시작한 노드 하나마다 한 칸씩 넓어지고, 빈 달은 좁게 접힌다
 *        (월드맵처럼 정거장이 고르게 보이도록. 시간 비례가 아님).
 *        같은 달에 시작한 노드는 칸을 나눠 갖는다 — 緣 순서대로 (파생의 상류가 먼저).
 * 세로 = 줄. 영향(하류로 닿는 노드 수)이 큰 노드부터 줄을 잡는다. 대표작은 맨 먼저.
 *        이미 놓인 상류(없으면 하류)가 있으면 **그 줄을 이어서** 잡는다 → 한 줄기가 한 줄로 흐른다.
 *        이어 잡을 땐 둘 사이도 비워 둔다 (줄기 사이에 남이 끼지 않게).
 *        이어 잡을 수 없으면 그 줄 가까이, 가까운 게 여럿이면 0번 줄 쪽.
 * 구역 = 학교·연구실처럼 품는 곳. 노드가 아니라 땅(고을)으로 그리고, 품는 緣은 선으로 안 그린다.
 *        깊은 구역(구역 안의 구역)이 품은 노드는 0번 줄 위쪽, 바깥 구역만 품은 노드는 0번 줄과 아래쪽에 둔다
 *        → 같은 구역 노드끼리 모여서 경계가 한 덩어리가 된다.
 *        구역 노드를 먼저 놓아 땅을 정하고, 바깥 노드는 그다음에 남의 땅(과 위아래 한 줄)을 피해서 놓는다.
 * 緣 = 줄기 위의 한 점에서 한 점으로 (PlacedEdge). 노드는 시작(정거장)부터 끝까지 줄기를 갖는다.
 *
 * 고정 = 에디터 캔버스(같은 배치를 그린다)에서 끌어 정한 `lane`. 그 노드는 맨 먼저 그 줄에 놓고 4)의 가운데 맞춤에서도 안 옮긴다.
 *        하류는 이어 잡기로 따라온다. 구역 노드의 lane은 안 쓴다 (땅은 품은 것으로 정해짐)
 */

export type LayoutNode = {
  id: string;
  kind: NodeKind;
  period: Period;
  featured?: boolean;
  /** 고정한 줄 (에디터에서 끌어 정함). 없으면 자동 */
  lane?: number;
};
export type LayoutEdge = { from: string; to: string; kind?: EdgeKind };

export type LayoutOptions = {
  /** 'YYYY-MM' — 흐르는 중인 노드의 끝, 축의 끝 */
  now: string;
  /** 노드 하나가 가로로 차지하는 최소 폭 (이름표 포함) */
  extent(id: string): number;
  /** 시작하는 노드가 없는 달의 폭 */
  monthMin?: number;
  /** 그달 시작한 노드 하나당 더할 폭 = 같은 달 정거장 사이 */
  perNode?: number;
  /** 같은 줄 앞뒤 노드 사이 */
  gap?: number;
  /** 구역 땅이 품은 정거장 바깥으로 더 나가는 폭 (안쪽 구역마다 한 번 더) */
  regionPad?: number;
  /** 갈래·병합 곡선이 가로로 차지하는 폭 */
  bend?: number;
  /** 지금이 든 해 뒤로 축을 더 그릴 해 수 (빈 해 — 앞으로도 이어진다는 느낌) */
  yearsAfter?: number;
};

export type PlacedNode = {
  id: string;
  /** 정거장 (시작) */
  x: number;
  /** 줄기 끝 (기간 끝) */
  xEnd: number;
  /** 이름표까지 차지하는 오른쪽 끝 */
  right: number;
  lane: number;
  /** 영향 = 하류로 닿는 노드 수 (병합 緣은 빼고). 줄기 굵기 */
  reach: number;
};

/** x~xEnd는 구역 기간. 품은 노드의 정거장(안쪽 구역 땅 포함)이 기간 밖이면 거기에 regionPad를 더한 데까지 */
export type PlacedRegion = { id: string; x: number; xEnd: number; laneTop: number; laneBottom: number; depth: number };

/**
 * continue: 같은 줄에서 이어감 (상류 줄기 끝 → 하류 정거장). 한 줄기로 그린다
 * hop: 같은 줄인데 사이에 남이 있음 — 넘어가는 호로 그린다
 * branch: 다른 줄로 갈래. 상류가 흐르는 중이면 그 줄기 중간에서, 끝났으면 끝에서 나간다
 * merge: 먼저 시작해 아직 흐르는 하류로 합류 — 하류 줄기 중간으로 들어간다 (샛강의 돌아오는 쪽)
 */
export type EdgeShape = 'continue' | 'hop' | 'branch' | 'merge';

export type PlacedEdge = {
  from: string;
  to: string;
  kind: EdgeKind;
  shape: EdgeShape;
  x1: number;
  lane1: number;
  x2: number;
  lane2: number;
};

export type Layout = {
  width: number;
  /** 쓰인 줄의 범위 (구역 포함). 위가 음수 */
  laneTop: number;
  laneBottom: number;
  /** 구역이 아닌 노드 */
  nodes: PlacedNode[];
  /** 바깥 구역부터 — 이 순서로 그리면 안쪽이 위에 온다 */
  regions: PlacedRegion[];
  /** 선으로 그릴 緣 (구역이 낀 緣은 뺌) */
  edges: PlacedEdge[];
  years: { year: number; x: number; width: number }[];
  /** 달마다 시작 x (축 처음부터 끝까지) */
  months: number[];
  nowX: number;
};

export function layoutMap(
  input: { nodes: readonly LayoutNode[]; edges: readonly LayoutEdge[] },
  opts: LayoutOptions,
): Layout {
  const { now, extent, monthMin = 6, perNode = 44, gap = 20, regionPad = 12, bend = 32, yearsAfter = 0 } = opts;
  const isRegion = new Set(input.nodes.filter((n) => n.kind === 'region').map((n) => n.id));
  const nodes = input.nodes.filter((n) => !isRegion.has(n.id));
  const regionNodes = input.nodes.filter((n) => isRegion.has(n.id));

  // ── 구역: 품은 것과 깊이 ──
  const containers = new Map<string, string[]>();
  for (const e of input.edges) {
    if (isRegion.has(e.from)) containers.set(e.to, [...(containers.get(e.to) ?? []), e.from]);
  }
  const regionDepth = new Map<string, number>();
  const depthOfRegion = (id: string, seen = new Set<string>()): number => {
    if (regionDepth.has(id)) return regionDepth.get(id)!;
    if (seen.has(id)) return 1; // 순환은 빌더가 오류로 알린다
    seen.add(id);
    const d = 1 + Math.max(0, ...(containers.get(id) ?? []).map((c) => depthOfRegion(c, seen)));
    regionDepth.set(id, d);
    return d;
  };
  regionNodes.forEach((r) => depthOfRegion(r.id));
  /** 노드가 든 가장 깊은 구역의 깊이. 구역 밖이면 0 */
  const depthOf = (id: string) => Math.max(0, ...(containers.get(id) ?? []).map((c) => regionDepth.get(c) ?? 0));

  // ── 선으로 그릴 緣. 병합(샛강의 돌아오는 쪽)은 순서·영향 계산에서 뺀다 ──
  //    병합 = 파생으로 갈라져 나간 상류로 되돌아가는 flow: to ⇒ s … → from 이 있는 from → to
  const ids = new Set(nodes.map((n) => n.id));
  const lines = input.edges.filter((e) => ids.has(e.from) && ids.has(e.to));
  const isMerge = (e: LayoutEdge) => {
    if ((e.kind ?? 'flow') !== 'flow') return false;
    const rest = lines.filter((o) => o !== e);
    return lines.some((s) => s.kind === 'spawn' && s.from === e.to && reaches(rest, s.to, e.from));
  };
  const merges = new Set(lines.filter(isMerge));
  const forward = lines.filter((e) => !merges.has(e));
  const { up, down } = neighbors(lines);

  const forwardDown = neighbors(forward).down;
  const reachOf = (id: string) => {
    const seen = new Set<string>();
    const stack = [...(forwardDown.get(id) ?? [])];
    while (stack.length) {
      const next = stack.pop()!;
      if (seen.has(next) || next === id) continue;
      seen.add(next);
      stack.push(...(forwardDown.get(next) ?? []));
    }
    return seen.size;
  };
  const reach = new Map(nodes.map((n) => [n.id, reachOf(n.id)]));

  // ── 가로: 달마다 폭이 다른 시간축 ──
  const month = (m: string | undefined) => (m && MONTH_PATTERN.test(m) ? monthIndex(m) : undefined);
  const nowIndex = month(now) ?? 0;
  const starts = input.nodes.map((n) => month(n.period.from)).filter((m) => m !== undefined);
  const first = Math.floor(Math.min(nowIndex, ...starts) / 12) * 12;
  const last = Math.floor(Math.max(nowIndex + yearsAfter * 12, ...starts) / 12) * 12 + 11;
  const startOf = (n: LayoutNode) => Math.min(last, Math.max(first, month(n.period.from) ?? first));

  // 같은 달 안의 순서 = 緣 순서 (병합 뺀 緣으로 위상 정렬)
  const rank = topoRank(
    [...nodes].sort((a, b) => startOf(a) - startOf(b) || (a.id < b.id ? -1 : 1)).map((n) => n.id),
    forward,
  );
  const perMonth = new Map<number, string[]>();
  for (const n of [...nodes].sort((a, b) => rank.get(a.id)! - rank.get(b.id)!)) {
    perMonth.set(startOf(n), [...(perMonth.get(startOf(n)) ?? []), n.id]);
  }
  const months: number[] = [];
  let cursor = 0;
  for (let m = first; m <= last; m++) {
    months.push(cursor);
    cursor += monthMin + perNode * (perMonth.get(m)?.length ?? 0);
  }
  /** 달 번호 → 그 달이 시작하는 x. 축 밖은 양 끝에 붙인다 */
  const xAt = (index: number) => (index < first ? 0 : index > last ? cursor : (months[index - first] ?? cursor));
  const slot = new Map<string, number>();
  for (const [m, list] of perMonth) list.forEach((id, k) => slot.set(id, xAt(m) + monthMin / 2 + perNode * k));
  const xEndOf = (p: Period) => xAt((month(p.to) ?? nowIndex) + 1);

  const years: Layout['years'] = [];
  for (let y = first; y <= last; y += 12) years.push({ year: y / 12, x: xAt(y), width: xAt(y + 12) - xAt(y) });

  // ── 세로 ──
  const priority = (a: LayoutNode, b: LayoutNode) =>
    Number(!!b.featured) - Number(!!a.featured) ||
    reach.get(b.id)! - reach.get(a.id)! ||
    startOf(a) - startOf(b) ||
    (a.id < b.id ? -1 : 1);
  // 놓는 순서: 우선순위대로 하나 놓고, 곧바로 그 하류를 따라 내려가며 놓는다 (한 줄기씩 통째로)
  const nodeById = new Map(nodes.map((n) => [n.id, n]));
  const order: LayoutNode[] = [];
  const visit = (n: LayoutNode) => {
    if (order.includes(n)) return;
    order.push(n);
    (forwardDown.get(n.id) ?? []).map((id) => nodeById.get(id)!).sort(priority).forEach(visit);
  };
  [...nodes].sort(priority).forEach(visit);
  const taken = new Map<number, [number, number][]>();
  const free = (lane: number, [a, b]: [number, number]) => !(taken.get(lane) ?? []).some(([c, d]) => a < d && c < b);
  const take = (lane: number, span: [number, number]) => taken.set(lane, [...(taken.get(lane) ?? []), span]);
  const placed = new Map<string, PlacedNode>();

  /** 이어 잡을 이웃: 먼저 놓인 상류, 없으면 먼저 놓인 하류 */
  const anchorOf = (id: string) => {
    const pick = (list: string[]) => list.map((n) => placed.get(n)).find((p) => p !== undefined);
    const byPlacement = (list: string[] = []) => [...placed.keys()].filter((p) => list.includes(p));
    return pick(byPlacement(up.get(id))) ?? pick(byPlacement(down.get(id)));
  };

  /** 이어 잡을 줄(없으면 0번)부터 가까운 순, 같은 거리면 0번 줄 쪽 → 그다음 아래 */
  const around = function* (p: number): Generator<number> {
    yield p;
    for (let d = 1; ; d++) {
      if (Math.abs(p + d) <= Math.abs(p - d)) yield* [p + d, p - d];
      else yield* [p - d, p + d];
    }
  };

  const place = (n: LayoutNode, allowed: (lane: number, x: number) => boolean) => {
    if (placed.has(n.id)) return;
    const x = slot.get(n.id)!;
    const xEnd = Math.max(x, xEndOf(n.period));
    const right = Math.max(xEnd, x + extent(n.id));
    const span: [number, number] = [x, right + gap];
    const anchor = anchorOf(n.id);
    for (const lane of around(anchor?.lane ?? 0)) {
      if (!allowed(lane, x) || !free(lane, span)) continue;
      if (anchor && lane === anchor.lane) {
        // 같은 줄로 이어가면 둘 사이도 비어 있어야
        const between: [number, number] = anchor.x < x ? [anchor.right + gap, x] : [span[1], anchor.x];
        if (between[0] < between[1] && !free(lane, between)) continue;
        if (between[0] < between[1]) take(lane, between);
      }
      take(lane, span);
      placed.set(n.id, { id: n.id, x, xEnd, right, lane, reach: reach.get(n.id)! });
      return;
    }
  };

  // 0) 고정한 노드: 그 줄 그대로 (구역·남과 겹쳐도 — 에디터에서 보고 정한 것)
  const pinned = new Set(nodes.filter((n) => n.lane !== undefined).map((n) => n.id));
  for (const n of order) {
    if (!pinned.has(n.id)) continue;
    const x = slot.get(n.id)!;
    const xEnd = Math.max(x, xEndOf(n.period));
    const right = Math.max(xEnd, x + extent(n.id));
    take(n.lane!, [x, right + gap]);
    placed.set(n.id, { id: n.id, x, xEnd, right, lane: n.lane!, reach: reach.get(n.id)! });
  }

  // 1) 구역에 든 노드 먼저: 깊은 구역 것은 위(-1, -2, …), 바깥 구역만 든 것은 0번 줄부터 아래
  for (const n of order) {
    const depth = depthOf(n.id);
    if (depth >= 2) place(n, (lane) => lane <= -1);
    else if (depth === 1) place(n, (lane) => lane >= 0);
  }

  // 2) 구역의 땅: 구역 기간 (양끝이 시간 자와 딱 맞게 여백 없이) + 품은 노드(안쪽 구역 것까지)의 정거장.
  //    기간 밖에 정거장이 있으면 거기까지 regionPad를 두고 넓힌다. 이름표·줄기는 경계 밖으로 나가도 둔다 (지도 글씨처럼)
  const members = new Map<string, string[]>();
  for (const [id, regions] of containers) for (const r of regions) members.set(r, [...(members.get(r) ?? []), id]);
  type Box = { x: number; right: number; top: number; bottom: number };
  const regionById = new Map(regionNodes.map((r) => [r.id, r]));
  const boxOf = (id: string, seen = new Set<string>()): Box => {
    const r = regionById.get(id)!;
    const period = { x: xAt(month(r.period.from) ?? first), right: xEndOf(r.period), top: 0, bottom: 0 };
    if (seen.has(id)) return period;
    seen.add(id);
    const inside = (members.get(id) ?? []).flatMap((m): Box[] => {
      if (isRegion.has(m)) return [boxOf(m, seen)];
      const p = placed.get(m);
      return p ? [{ x: p.x, right: p.x, top: p.lane, bottom: p.lane }] : [];
    });
    if (!inside.length) return period;
    return {
      x: Math.min(period.x, ...inside.map((b) => b.x - regionPad)),
      right: Math.max(period.right, ...inside.map((b) => b.right + regionPad)),
      top: Math.min(...inside.map((b) => b.top)),
      bottom: Math.max(...inside.map((b) => b.bottom)),
    };
  };
  const regions: PlacedRegion[] = regionNodes
    .map((r) => {
      const box = boxOf(r.id);
      return { id: r.id, x: box.x, xEnd: box.right, laneTop: box.top, laneBottom: box.bottom, depth: regionDepth.get(r.id)! };
    })
    .sort((a, b) => a.depth - b.depth || a.x - b.x);

  // 3) 바깥 노드: 정거장이 남의 땅 안이나 땅 가장자리(위아래 한 줄)에 떨어지는 줄은 건너뛴다
  const outsideLand = (lane: number, x: number) =>
    !regions.some((r) => r.laneTop - 1 <= lane && lane <= r.laneBottom + 1 && r.x <= x && x <= r.xEnd);
  for (const n of order) if (depthOf(n.id) === 0) place(n, outsideLand);

  // 4) 땅이 다 끝난 뒤(오른쪽) 노드는 통째로 위아래 가운데로 — 지도 높이는 구역(학교 등)이 정하는데
  //    그 뒤 줄기는 0번 줄 근처에서 이어 와 아래로만 쏠려 위가 비던 것 (12-04 다듬기).
  //    서로의 줄 관계는 그대로, 넘어오는 緣만 갈래로 꺾인다. 반 줄이 남으면 위로. 지도 높이 밖으로는 안 나간다.
  //    앞쪽 노드와 겹치면 한 줄 위·아래도 보고, 그래도 막히면 옮길 묶음의 시작을 한 노드씩 뒤로 미룬다
  if (regions.length) {
    const landEnd = Math.max(...regions.map((r) => r.xEnd));
    const all = [...placed.values()];
    /** 고정한 노드와 그 줄로 이어진 줄기는 안 옮긴다 (rest에 남아 부딪힘·높이 계산에만 낀다) */
    const stay = new Set(pinned);
    for (let grew = true; grew; ) {
      grew = false;
      for (const e of lines) {
        const [a, b] = [placed.get(e.from), placed.get(e.to)];
        if (!a || !b || a.lane !== b.lane || stay.has(a.id) === stay.has(b.id)) continue;
        stay.add(a.id).add(b.id);
        grew = true;
      }
    }
    const movable = all.filter((p) => !stay.has(p.id));
    const starts = [...new Set(movable.filter((p) => p.x > landEnd).map((p) => p.x))].sort((a, b) => a - b);
    for (const from of starts) {
      const tail = movable.filter((p) => p.x >= from);
      const rest = all.filter((p) => !tail.includes(p));
      const fixed = [0, ...rest.map((p) => p.lane), ...regions.flatMap((r) => [r.laneTop, r.laneBottom])];
      const lanes = tail.map((p) => p.lane);
      const [top, bottom] = [Math.min(...fixed), Math.max(...fixed)];
      const want = -Math.round((Math.min(...lanes) + Math.max(...lanes) - top - bottom) / 2);
      if (want === 0) break;
      const clear = (k: number) =>
        Math.min(...lanes) + k >= top &&
        Math.max(...lanes) + k <= bottom &&
        tail.every((t) => rest.every((r) => r.lane !== t.lane + k || r.right + gap <= t.x || t.right + gap <= r.x));
      // 딱 가운데가 막히면 한 줄 위·아래까지 (위 먼저). 0은 안 옮김
      const k = [want, want - 1, want + 1].find((k) => k !== 0 && clear(k));
      if (k === undefined) continue;
      for (const t of tail) t.lane += k;
      break;
    }
  }

  const list = [...placed.values()].sort((a, b) => a.x - b.x || a.lane - b.lane);

  // ── 緣의 두 끝 ──
  const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
  const edges: PlacedEdge[] = lines.flatMap((e): PlacedEdge[] => {
    const a = placed.get(e.from);
    const b = placed.get(e.to);
    if (!a || !b) return [];
    const base = { from: e.from, to: e.to, kind: e.kind ?? 'flow', lane1: a.lane, lane2: b.lane };
    if (b.x < a.x) {
      // 하류가 먼저 시작해 흐르는 중 → 하류 줄기 중간으로 합류
      const x2 = clamp(a.xEnd, b.x, b.xEnd);
      return [{ ...base, shape: 'merge', x1: clamp(x2 - bend, a.x, a.xEnd), x2 }];
    }
    if (a.lane === b.lane) {
      const blocked = list.some((p) => p.lane === a.lane && p.id !== a.id && p.id !== b.id && a.x < p.x && p.x < b.x);
      return [{ ...base, shape: blocked ? 'hop' : 'continue', x1: a.xEnd, x2: b.x }];
    }
    return [{ ...base, shape: 'branch', x1: clamp(b.x - bend, a.x, a.xEnd), x2: b.x }];
  });

  const lanes = [0, ...list.map((p) => p.lane), ...regions.flatMap((r) => [r.laneTop, r.laneBottom])];
  return {
    width: cursor,
    laneTop: Math.min(...lanes),
    laneBottom: Math.max(...lanes),
    nodes: list,
    regions,
    edges,
    years,
    months,
    nowX: xAt(nowIndex + 1),
  };
}

/** 緣 방향을 지키는 순서. 들어온 순서(시작 달 → id)를 되도록 유지하고, 고리가 남으면 들어온 순서대로 끊는다 */
function topoRank(ids: readonly string[], edges: readonly LayoutEdge[]): Map<string, number> {
  const known = new Set(ids);
  const indegree = new Map(ids.map((id) => [id, 0]));
  const out = new Map<string, string[]>();
  for (const e of edges) {
    if (!known.has(e.from) || !known.has(e.to)) continue;
    indegree.set(e.to, indegree.get(e.to)! + 1);
    out.set(e.from, [...(out.get(e.from) ?? []), e.to]);
  }
  const rank = new Map<string, number>();
  const left = [...ids];
  while (left.length) {
    const i = Math.max(0, left.findIndex((id) => indegree.get(id) === 0));
    const [id] = left.splice(i, 1);
    rank.set(id, rank.size);
    for (const next of out.get(id) ?? []) indegree.set(next, indegree.get(next)! - 1);
  }
  return rank;
}
