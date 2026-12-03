import { describe, expect, it } from 'vitest';
import { layoutMap, type LayoutEdge, type LayoutNode } from './layout.ts';

const node = (id: string, from: string, to?: string, more: Partial<LayoutNode> = {}): LayoutNode => ({
  id,
  kind: 'project',
  period: { from, to },
  ...more,
});
const opts = { now: '2026-12', extent: () => 100, yearMin: 50, perNode: 40, gap: 0 };
const lanes = (l: ReturnType<typeof layoutMap>) => Object.fromEntries(l.nodes.map((n) => [n.id, n.lane]));

describe('지도 배치', () => {
  it('해 폭: 빈 해는 좁게, 노드가 많은 해는 넓게. x는 시간 순으로 커진다', () => {
    const l = layoutMap(
      { nodes: [node('a', '2024-01', '2024-01'), node('b', '2026-03'), node('c', '2026-06')], edges: [] },
      opts,
    );
    expect(l.years.map((y) => [y.year, y.width])).toEqual([
      [2024, 90],
      [2025, 50],
      [2026, 130],
    ]);
    const x = Object.fromEntries(l.nodes.map((n) => [n.id, n.x]));
    expect(x.a).toBe(0);
    expect(x.b).toBeGreaterThan(x.a);
    expect(x.c).toBeGreaterThan(x.b);
    expect(l.width).toBe(270);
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
    expect(l.edges).toEqual([{ from: 'paper', to: 'class' }]);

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

  it('바깥 노드의 정거장은 남의 땅 안에 안 떨어진다', () => {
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
      const inLand = school.laneTop <= n.lane && n.lane <= school.laneBottom && school.x <= n.x && n.x <= school.xEnd;
      expect(inLand, n.id).toBe(false);
    }
    expect(lanes(l).later).toBe(0); // 땅이 끝난 뒤면 본류로
  });
});
