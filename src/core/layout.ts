import { MONTH_PATTERN, type NodeKind, type Period } from './model.ts';
import { monthIndex } from './month.ts';

/**
 * 배포 화면(지도)의 배치. 순수 함수 — 화면은 결과를 SVG로 그리기만 한다.
 *
 * 가로 = 시간. 해마다 폭이 다르다: 그해 시작한 노드가 많을수록 넓고, 빈 해는 좁게 접힌다.
 *        (월드맵처럼 칸이 고르게 보이도록. 시간 비례가 아님)
 * 세로 = 줄. 0번 줄이 본류(시간선). 영향이 큰 노드부터 본류에 가까운 빈 줄을 잡는다.
 *        영향 = 하류로 이어진 노드 수 (구역 緣은 빼고). 대표작은 맨 먼저.
 * 구역 = 학교·연구실처럼 품는 곳. 노드가 아니라 땅(고을)으로 그리고, 품는 緣은 선으로 안 그린다.
 *        깊은 구역(구역 안의 구역)이 품은 노드는 본류 위쪽, 바깥 구역만 품은 노드는 본류와 아래쪽에 둔다
 *        → 같은 구역 노드끼리 모여서 경계가 한 덩어리가 된다.
 *        구역 노드를 먼저 놓아 땅을 정하고, 바깥 노드는 그다음에 남의 땅을 피해서 놓는다.
 *
 * 에디터에서 끌어 정한 `lane`은 여기선 안 쓴다 (에디터 캔버스 전용).
 */

export type LayoutNode = { id: string; kind: NodeKind; period: Period; featured?: boolean };
export type LayoutEdge = { from: string; to: string };

export type LayoutOptions = {
  /** 'YYYY-MM' — 흐르는 중인 노드의 끝, 축의 끝 */
  now: string;
  /** 노드 하나가 가로로 차지하는 최소 폭 (이름표 포함) */
  extent(id: string): number;
  /** 노드가 하나도 없는 해의 폭 */
  yearMin?: number;
  /** 그해 시작한 노드 하나당 더할 폭 */
  perNode?: number;
  /** 같은 줄 앞뒤 노드 사이 */
  gap?: number;
  /** 구역 땅이 품은 정거장 바깥으로 더 나가는 폭 (안쪽 구역마다 한 번 더) */
  regionPad?: number;
};

export type PlacedNode = {
  id: string;
  x: number;
  /** 기간 끝 */
  xEnd: number;
  /** 이름표까지 차지하는 오른쪽 끝 */
  right: number;
  lane: number;
};
/** x~xEnd는 품은 노드의 정거장(안쪽 구역 땅 포함)에 regionPad를 더한 폭. 품은 게 없으면 기간 */
export type PlacedRegion = { id: string; x: number; xEnd: number; laneTop: number; laneBottom: number; depth: number };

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
  edges: LayoutEdge[];
  years: { year: number; x: number; width: number }[];
  nowX: number;
};

export function layoutMap(
  input: { nodes: readonly LayoutNode[]; edges: readonly LayoutEdge[] },
  opts: LayoutOptions,
): Layout {
  const { now, extent, yearMin = 56, perNode = 44, gap = 20, regionPad = 12 } = opts;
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

  // ── 가로: 해마다 폭이 다른 시간축 ──
  const month = (m: string | undefined) => (m && MONTH_PATTERN.test(m) ? monthIndex(m) : undefined);
  const nowIndex = month(now) ?? 0;
  const starts = input.nodes.map((n) => month(n.period.from)).filter((m) => m !== undefined);
  const firstYear = Math.floor(Math.min(nowIndex, ...starts) / 12);
  const lastYear = Math.floor(nowIndex / 12);

  const perYear = new Map<number, number>();
  for (const n of nodes) {
    const m = month(n.period.from);
    if (m !== undefined) perYear.set(Math.floor(m / 12), (perYear.get(Math.floor(m / 12)) ?? 0) + 1);
  }
  const years: Layout['years'] = [];
  let cursor = 0;
  for (let year = firstYear; year <= lastYear; year++) {
    const width = yearMin + perNode * (perYear.get(year) ?? 0);
    years.push({ year, x: cursor, width });
    cursor += width;
  }
  /** 달 번호 → 그 달이 시작하는 x. 축 밖은 양 끝에 붙인다 */
  const xAt = (index: number) => {
    const y = Math.floor(index / 12) - firstYear;
    if (y < 0) return 0;
    if (y >= years.length) return cursor;
    return years[y].x + (years[y].width * (index % 12)) / 12;
  };
  const xStart = (p: Period) => xAt(month(p.from) ?? firstYear * 12);
  const xEnd = (p: Period) => xAt((month(p.to) ?? nowIndex) + 1);

  // ── 세로: 영향이 큰 노드부터 본류 가까이 ──
  const flow = input.edges.filter((e) => !isRegion.has(e.from) && !isRegion.has(e.to));
  const down = new Map<string, string[]>();
  for (const e of flow) down.set(e.from, [...(down.get(e.from) ?? []), e.to]);
  const influence = (id: string) => {
    const seen = new Set<string>();
    const stack = [...(down.get(id) ?? [])];
    while (stack.length) {
      const next = stack.pop()!;
      if (seen.has(next)) continue;
      seen.add(next);
      stack.push(...(down.get(next) ?? []));
    }
    return seen.size;
  };
  const score = new Map(nodes.map((n) => [n.id, influence(n.id)]));

  const order = [...nodes].sort(
    (a, b) =>
      Number(!!b.featured) - Number(!!a.featured) ||
      score.get(b.id)! - score.get(a.id)! ||
      (month(a.period.from) ?? 0) - (month(b.period.from) ?? 0) ||
      (a.id < b.id ? -1 : 1),
  );
  const taken = new Map<number, [number, number][]>();
  const placed: PlacedNode[] = [];
  /** 앞에서부터 처음으로 비어 있고 `allowed`인 줄에 놓는다 */
  const place = (n: LayoutNode, lanes: Iterable<number>, allowed: (lane: number, x: number) => boolean = () => true) => {
    const x = xStart(n.period);
    const end = Math.max(xEnd(n.period), x + extent(n.id));
    const span: [number, number] = [x, end + gap];
    for (const lane of lanes) {
      if (!allowed(lane, x)) continue;
      if ((taken.get(lane) ?? []).some(([c, d]) => span[0] < d && c < span[1])) continue;
      taken.set(lane, [...(taken.get(lane) ?? []), span]);
      placed.push({ id: n.id, x, xEnd: xEnd(n.period), right: end, lane });
      return;
    }
  };
  const count = function* (from: number, step: number): Generator<number> {
    for (let k = from; ; k += step) yield k;
  };

  // 1) 구역에 든 노드 먼저: 깊은 구역 것은 위(-1, -2, …), 바깥 구역만 든 것은 본류부터 아래(0, 1, …)
  for (const n of order) {
    const depth = depthOf(n.id);
    if (depth >= 2) place(n, count(-1, -1));
    else if (depth === 1) place(n, count(0, 1));
  }

  // 2) 구역의 땅: 품은 노드(안쪽 구역 것까지)의 정거장을 감싼다. 품은 게 없으면 기간.
  //    이름표·기간 막대는 경계 밖으로 나가도 둔다 (지도 글씨처럼)
  const placedById = new Map(placed.map((p) => [p.id, p]));
  const members = new Map<string, string[]>();
  for (const [id, regions] of containers) for (const r of regions) members.set(r, [...(members.get(r) ?? []), id]);
  type Box = { x: number; right: number; top: number; bottom: number };
  const regionById = new Map(regionNodes.map((r) => [r.id, r]));
  const boxOf = (id: string, seen = new Set<string>()): Box => {
    const r = regionById.get(id)!;
    const fallback = { x: xStart(r.period) - regionPad, right: xEnd(r.period) + regionPad, top: 0, bottom: 0 };
    if (seen.has(id)) return fallback;
    seen.add(id);
    const inside = (members.get(id) ?? []).flatMap((m): Box[] => {
      if (isRegion.has(m)) return [boxOf(m, seen)];
      const p = placedById.get(m);
      return p ? [{ x: p.x, right: p.x, top: p.lane, bottom: p.lane }] : [];
    });
    if (!inside.length) return fallback;
    return {
      x: Math.min(...inside.map((b) => b.x)) - regionPad,
      right: Math.max(...inside.map((b) => b.right)) + regionPad,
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

  // 3) 바깥 노드: 본류부터 아래·위로 번갈아. 정거장이 남의 땅 안에 떨어지는 줄은 건너뛴다
  const alternate = function* (): Generator<number> {
    yield 0;
    for (let k = 1; ; k++) {
      yield k;
      yield -k;
    }
  };
  const outsideLand = (lane: number, x: number) =>
    !regions.some((r) => r.laneTop <= lane && lane <= r.laneBottom && r.x <= x && x <= r.xEnd);
  for (const n of order) if (depthOf(n.id) === 0) place(n, alternate(), outsideLand);
  placed.sort((a, b) => a.x - b.x || a.lane - b.lane);

  const lanes = [0, ...placed.map((p) => p.lane), ...regions.flatMap((r) => [r.laneTop, r.laneBottom])];
  return {
    width: cursor,
    laneTop: Math.min(...lanes),
    laneBottom: Math.max(...lanes),
    nodes: placed,
    regions,
    edges: flow,
    years,
    nowX: xAt(nowIndex),
  };
}
