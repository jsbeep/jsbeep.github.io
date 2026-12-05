import { describe, expect, it } from 'vitest';
import { layoutMap, type LayoutEdge, type LayoutNode } from './layout.ts';

const node = (id: string, from: string, to?: string, more: Partial<LayoutNode> = {}): LayoutNode => ({
  id,
  kind: 'project',
  period: { from, to },
  ...more,
});
const opts = { now: '2026-12', extent: () => 100, monthMin: 5, perNode: 40, gap: 0 };
const lanes = (l: ReturnType<typeof layoutMap>) => Object.fromEntries(l.nodes.map((n) => [n.id, n.lane]));

describe('지도 배치', () => {
  it('달 폭: 빈 달은 좁게, 시작한 노드마다 넓게. x는 시간 순으로 커진다', () => {
    const l = layoutMap(
      { nodes: [node('a', '2024-01', '2024-01'), node('b', '2026-03'), node('c', '2026-06')], edges: [] },
      opts,
    );
    expect(l.years.map((y) => [y.year, y.width])).toEqual([
      [2024, 100],
      [2025, 60],
      [2026, 140],
    ]);
    expect(l.months).toHaveLength(36);
    const at = (id: string) => l.nodes.find((n) => n.id === id)!;
    expect(at('a').x).toBe(2.5); // 1월 칸 가운데쯤
    expect(at('a').xEnd).toBe(45); // 1월 끝 = 2월 시작
    expect(at('b').x).toBeGreaterThan(at('a').x);
    expect(at('c').x).toBeGreaterThan(at('b').x);
    expect(at('c').xEnd).toBe(300); // 흐르는 중 → 축 끝
    expect(l.width).toBe(300);
  });

  it('yearsAfter: 지금 해 뒤로 빈 해를 더 그린다 (흐르는 노드 끝 · 지금은 그대로)', () => {
    const nodes = [node('a', '2026-03')];
    const base = layoutMap({ nodes, edges: [] }, opts);
    const more = layoutMap({ nodes, edges: [] }, { ...opts, yearsAfter: 1 });
    expect(more.years.map((y) => y.year)).toEqual([2026, 2027]);
    expect(more.years[1].width).toBe(60); // 빈 달 12개
    expect(more.nowX).toBe(base.nowX);
    expect(more.nodes[0].xEnd).toBe(base.nodes[0].xEnd);
  });

  it('같은 달에 시작한 노드는 칸을 나눠 갖고, 緣 순서대로 (파생 상류 먼저, 병합은 순서에 안 끼침)', () => {
    const l = layoutMap(
      {
        nodes: [node('builder', '2026-07', '2026-07'), node('tool', '2026-07', '2026-07'), node('goal', '2026-07', '2026-08')],
        edges: [
          { from: 'goal', to: 'tool', kind: 'spawn' },
          { from: 'tool', to: 'builder' },
          { from: 'builder', to: 'goal' },
        ],
      },
      opts,
    );
    const x = Object.fromEntries(l.nodes.map((n) => [n.id, n.x]));
    expect(x.goal).toBeLessThan(x.tool);
    expect(x.tool).toBeLessThan(x.builder);
    expect(x.builder - x.tool).toBe(40);
  });

  it('영향이 큰 노드가 본류(0), 겹치는 나머지는 아래·위로 번갈아', () => {
    const edges: LayoutEdge[] = [
      { from: 'hub', to: 'x' },
      { from: 'x', to: 'y' },
    ];
    const l = layoutMap(
      {
        nodes: [
          node('leaf1', '2026-01', '2026-01'),
          node('hub', '2026-01', '2026-01'),
          node('leaf2', '2026-01', '2026-01'),
          node('x', '2026-08', '2026-08'),
          node('y', '2026-10', '2026-10'),
        ],
        edges,
      },
      opts,
    );
    const lane = lanes(l);
    expect(lane.hub).toBe(0);
    expect([lane.leaf1, lane.leaf2].sort()).toEqual([-1, 1].sort());
  });

  it('대표작은 영향보다 먼저 본류를 잡는다', () => {
    const l = layoutMap(
      { nodes: [node('big', '2026-01'), node('star', '2026-01', undefined, { featured: true }), node('z', '2026-05')], edges: [{ from: 'big', to: 'z' }] },
      opts,
    );
    expect(lanes(l).star).toBe(0);
  });

  it('구역: 깊은 구역 노드는 위, 바깥 구역 노드는 본류·아래, 구역 緣은 선에서 빠진다', () => {
    const l = layoutMap(
      {
        nodes: [
          node('school', '2022-01', '2024-12', { kind: 'region' }),
          node('lab', '2022-06', '2023-12', { kind: 'region' }),
          node('paper', '2022-07'),
          node('class', '2022-07'),
          node('outside', '2022-07', '2022-08'),
        ],
        edges: [
          { from: 'school', to: 'lab' },
          { from: 'school', to: 'class' },
          { from: 'lab', to: 'paper' },
          { from: 'paper', to: 'class' },
        ],
      },
      opts,
    );
    const lane = lanes(l);
    expect(lane.paper).toBeLessThan(0);
    expect(lane.class).toBeGreaterThanOrEqual(0);
    expect(lane.outside).toBeGreaterThanOrEqual(0); // 연구실 기간과 겹쳐서 위로 못 감
    expect(l.nodes.map((n) => n.id)).not.toContain('school');
    expect(l.edges.map((e) => `${e.from}→${e.to}`)).toEqual(['paper→class']);

    const school = l.regions.find((r) => r.id === 'school')!;
    const lab = l.regions.find((r) => r.id === 'lab')!;
    expect(l.regions[0].id).toBe('school'); // 바깥부터
    expect([school.depth, lab.depth]).toEqual([1, 2]);
    expect([lab.laneTop, lab.laneBottom]).toEqual([lane.paper, lane.paper]);
    expect(school.laneTop).toBe(lane.paper); // 안쪽 구역까지 품는다
    expect(school.laneBottom).toBe(lane.class);
    const at = (id: string) => l.nodes.find((n) => n.id === id)!;
    expect(lab.x).toBeLessThan(at('paper').x); // 품은 정거장을 감싼다
    expect(lab.xEnd).toBeGreaterThan(at('paper').x);
    expect(school.x).toBeLessThan(lab.x); // 안쪽 땅을 한 겹 더 감싼다
    expect(school.xEnd).toBeGreaterThan(lab.xEnd);
  });

  it('땅 = 구역 기간 (양끝이 시간 자와 딱 맞게) — 품은 정거장이 기간 밖이면 거기까지 넓힌다', () => {
    const l = layoutMap(
      {
        nodes: [
          node('school', '2022-03', '2023-06', { kind: 'region' }),
          node('a', '2022-05', '2022-05'),
          node('late', '2023-09', '2023-09'), // 기간 뒤에 시작했는데 품음
          node('mid', '2023-03', '2023-03'), // 기간 안, 안 품음 (재학 중 개인 프로젝트)
        ],
        edges: [
          { from: 'school', to: 'a' },
          { from: 'school', to: 'late' },
        ],
      },
      { ...opts, extent: () => 10 },
    );
    const school = l.regions[0];
    const at = (id: string) => l.nodes.find((n) => n.id === id)!;
    expect(school.x).toBe(l.months[2]); // 2022-03 시작
    expect(school.xEnd).toBe(at('late').x + 12); // 기간 끝보다 늦은 정거장 + regionPad
    expect(school.xEnd).toBeGreaterThan(l.months[18]); // 2023-07 시작 = 기간 끝
    const mid = at('mid');
    expect(school.x <= mid.x && mid.x <= school.xEnd).toBe(true);
    expect(mid.lane < school.laneTop - 1 || mid.lane > school.laneBottom + 1).toBe(true); // 땅 위아래로 비킨다
  });

  it('바깥 노드의 정거장은 남의 땅 안이나 가장자리에 안 떨어진다', () => {
    const l = layoutMap(
      {
        nodes: [
          node('school', '2022-01', '2024-12', { kind: 'region' }),
          node('a', '2022-03', '2022-03'),
          node('b', '2022-09', '2022-09'),
          node('outside', '2022-06', '2022-06'),
          node('later', '2025-01', '2025-01'),
        ],
        edges: [
          { from: 'school', to: 'a' },
          { from: 'school', to: 'b' },
        ],
      },
      { ...opts, extent: () => 10 },
    );
    const school = l.regions[0];
    for (const n of l.nodes.filter((n) => n.id === 'outside' || n.id === 'later')) {
      const inLand = school.laneTop - 1 <= n.lane && n.lane <= school.laneBottom + 1 && school.x <= n.x && n.x <= school.xEnd;
      expect(inLand, n.id).toBe(false);
    }
    expect(lanes(l).later).toBe(1); // 땅이 끝난 뒤엔 지도 높이(0 ~ outside 2)의 가운데로
  });

  it('땅이 끝난 뒤 노드는 통째로 지도 위아래 가운데로 (서로 줄 관계는 그대로), 앞쪽 노드와 겹치면 한 줄 위·아래로', () => {
    const nodes = [
      node('school', '2022-01', '2023-12', { kind: 'region' }),
      node('lab', '2022-01', '2023-12', { kind: 'region' }),
      node('p1', '2022-03', '2022-06'),
      node('p2', '2022-03', '2022-06'),
      node('p3', '2022-03', '2022-06'),
      node('r1', '2025-01', '2025-03'),
      node('r1-next', '2025-05'),
      node('r2', '2025-02', '2025-03'),
    ];
    const edges = [
      { from: 'school', to: 'lab' },
      ...['p1', 'p2', 'p3'].map((to) => ({ from: 'lab', to })),
      { from: 'r1', to: 'r1-next' },
    ];
    const lane = lanes(layoutMap({ nodes, edges }, opts));
    // 깊은 구역이 위 세 줄(-3 ~ -1), 0번 줄까지 → 지도 -3 ~ 0. 땅 뒤 노드(예전 0 · 0 · 1)는 두 줄 위로
    expect([lane.r1, lane['r1-next'], lane.r2]).toEqual([-2, -2, -1]);

    // 연구실 노드 p1이 2025-04까지 -1번 줄로 흐르면 가운데(r2 → -1)가 막힌다 → 한 줄 더 위로
    const longP1 = nodes.map((n) => (n.id === 'p1' ? node('p1', '2022-03', '2025-04') : n));
    const blocked = lanes(layoutMap({ nodes: longP1, edges }, { ...opts, extent: () => 10 }));
    expect([blocked.p1, blocked.r1, blocked.r2, blocked['r1-next']]).toEqual([-1, -3, -2, -3]);
  });

  it('하류는 상류 줄을 이어 잡고 (한 줄기), 그 사이는 남이 못 낀다', () => {
    const l = layoutMap(
      {
        nodes: [
          node('root', '2024-01', '2024-02'),
          node('next', '2026-01', '2026-02'),
          node('side', '2024-03', '2024-03'), // root 뒤에 시작 — 0번 줄 빈칸이지만 root→next 사이라 못 들어감
          node('other', '2025-01', '2025-01'),
        ],
        edges: [
          { from: 'root', to: 'next' },
          { from: 'side', to: 'other' },
        ],
      },
      { ...opts, extent: () => 10 },
    );
    const lane = lanes(l);
    expect(lane.root).toBe(0);
    expect(lane.next).toBe(0);
    expect(lane.side).not.toBe(0);
    expect(lane.other).toBe(lane.side); // side 줄기를 이어감
    const shapes = Object.fromEntries(l.edges.map((e) => [`${e.from}→${e.to}`, e.shape]));
    expect(shapes).toEqual({ 'root→next': 'continue', 'side→other': 'continue' });
    const e = l.edges.find((e) => e.from === 'root')!;
    expect(e.x1).toBe(l.nodes.find((n) => n.id === 'root')!.xEnd);
  });

  it('파생은 흐르는 상류 줄기 중간에서 갈라지고, 돌아오는 緣은 상류 줄기 중간으로 합류한다', () => {
    const l = layoutMap(
      {
        nodes: [node('goal', '2026-06', '2026-10'), node('tool', '2026-07', '2026-07'), node('builder', '2026-08', '2026-08')],
        edges: [
          { from: 'goal', to: 'tool', kind: 'spawn' },
          { from: 'tool', to: 'builder' },
          { from: 'builder', to: 'goal' },
        ],
      },
      { ...opts, extent: () => 10 },
    );
    const at = (id: string) => l.nodes.find((n) => n.id === id)!;
    const edge = (from: string) => l.edges.find((e) => e.from === from)!;
    expect(at('tool').lane).not.toBe(at('goal').lane);
    expect(edge('goal')).toMatchObject({ kind: 'spawn', shape: 'branch' });
    expect(edge('goal').x1).toBeGreaterThan(at('goal').x); // 줄기 중간에서
    expect(edge('goal').x2).toBe(at('tool').x);
    expect(edge('builder')).toMatchObject({ kind: 'flow', shape: 'merge', x2: at('builder').xEnd });
    expect(edge('builder').x2).toBeLessThan(at('goal').xEnd); // 상류가 아직 흐르는 중에 합류
    expect(at('goal').reach).toBe(2); // 병합은 영향에서 뺀다 (goal→tool→builder)
    expect(at('builder').reach).toBe(0);
  });

  it('고정한 노드는 그 줄에 (구역 규칙·가운데 맞춤보다 먼저), 하류는 따라오고 남은 비켜 간다', () => {
    const nodes = [
      node('school', '2022-01', '2023-12', { kind: 'region' }),
      node('lab', '2022-01', '2023-12', { kind: 'region' }),
      node('p1', '2022-03', '2022-06'),
      node('p2', '2022-03', '2022-06'),
      node('p3', '2022-03', '2022-06'),
      node('r1', '2025-01', '2025-03', { lane: 5 }),
      node('r1-next', '2025-05'),
      node('r2', '2025-01', '2025-03'),
      node('q', '2022-04', '2022-05', { lane: 0 }),
      node('in-lab', '2022-04', '2022-05', { lane: 2 }),
    ];
    const edges = [
      { from: 'school', to: 'lab' },
      ...['p1', 'p2', 'p3', 'in-lab'].map((to) => ({ from: 'lab', to })),
      { from: 'r1', to: 'r1-next' },
    ];
    const l = layoutMap({ nodes, edges }, opts);
    const lane = lanes(l);
    expect(lane.r1).toBe(5); // 가운데 맞춤도 안 옮긴다
    expect(lane['r1-next']).toBe(5); // 하류는 이어 잡는다
    expect(lane['in-lab']).toBe(2); // 깊은 구역 노드도 고정이 이긴다 (위쪽 규칙 무시)
    expect(lane.q).toBe(0);
    expect(new Set([lane.p1, lane.p2, lane.p3, lane.q, lane['in-lab']]).size).toBe(5); // 같은 때 남은 다른 줄로
    expect(l.laneBottom).toBeGreaterThanOrEqual(5);
  });
});
