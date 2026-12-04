import { describe, expect, it } from 'vitest';
import { canConnect, canSetKind, findCycle } from './dag.ts';
import { parseGraph, serializeGraph } from './graph-file.ts';
import { assignLanes } from './lanes.ts';

describe('graph.json', () => {
  it('id 순·하류 순으로 쓰고, 빈 링크·undefined는 뺀다', () => {
    const out = serializeGraph({
      nodes: [
        { id: 'b', period: { from: '2026-02' }, links: { demo: ' ' } },
        { id: 'a', period: { from: '2026-01', to: '2026-03' }, lane: 1, links: { repo: 'https://x.y' } },
      ],
      edges: [
        { from: 'b', to: 'c' },
        { from: 'a', to: 'b' },
      ],
    });
    const parsed = JSON.parse(out);
    expect(parsed.nodes.map((n: { id: string }) => n.id)).toEqual(['a', 'b']);
    expect(parsed.nodes[1]).toEqual({ id: 'b', period: { from: '2026-02' } });
    expect(parsed.edges[0]).toEqual({ from: 'a', to: 'b' });
    expect(parseGraph(out).problems).toEqual([]);
  });

  it('기본값(project·featured false)과 빈 기술은 빼고, 활동·인원·기술은 남긴다', () => {
    const out = serializeGraph({
      nodes: [
        { id: 'p', kind: 'project', period: { from: '2026-01' }, featured: false, stack: [' ', ''] },
        { id: 'q', kind: 'activity', period: { from: '2026-01' }, team: 4, featured: true, stack: [' React', 'Firebase '] },
        { id: 'r', period: { from: '2026-01' }, unfinished: true },
      ],
      edges: [],
    });
    const [p, q, r] = JSON.parse(out).nodes;
    expect(r).toEqual({ id: 'r', unfinished: true, period: { from: '2026-01' } });
    expect(p).toEqual({ id: 'p', period: { from: '2026-01' } });
    expect(q).toEqual({ id: 'q', kind: 'activity', period: { from: '2026-01' }, team: 4, featured: true, stack: ['React', 'Firebase'] });
    expect(parseGraph(out).problems).toEqual([]);
  });

  it('주력 기술은 맨 위에 고른 순서 그대로, 비면 뺀다', () => {
    const out = serializeGraph({ stacks: [' Go', '', 'React'], nodes: [], edges: [] });
    expect(Object.keys(JSON.parse(out))).toEqual(['stacks', 'nodes', 'edges']);
    expect(parseGraph(out).graph.stacks).toEqual(['Go', 'React']);
    expect(JSON.parse(serializeGraph({ stacks: [' '], nodes: [], edges: [] }))).toEqual({ nodes: [], edges: [] });
  });

  it('문법·모양이 틀리면 빈 그래프 + problems', () => {
    expect(parseGraph('{').problems[0]).toMatch(/JSON/);
    expect(parseGraph('{"nodes": 1, "edges": []}').graph.nodes).toEqual([]);
  });
});

describe('緣 계산', () => {
  const edges = [
    { from: 'a', to: 'b' },
    { from: 'b', to: 'c' },
  ];
  it('자기 자신·중복·순환은 못 잇는다', () => {
    expect(canConnect(edges, 'a', 'a')).toBe(false);
    expect(canConnect(edges, 'a', 'b')).toBe(false);
    expect(canConnect(edges, 'c', 'a')).toBe(false);
    expect(canConnect(edges, 'a', 'c')).toBe(true);
  });
  it('파생으로 갈라진 곳에서 돌아오는 緣은 이어진다. 종류를 바꿔 순환이 생기면 안 됨', () => {
    const spawned = [{ from: 'a', to: 'b', kind: 'spawn' }, { from: 'b', to: 'c' }];
    expect(canConnect(spawned, 'c', 'a')).toBe(true);
    const merged = [...spawned, { from: 'c', to: 'a' }];
    expect(canSetKind(merged, 'a', 'b', 'flow')).toBe(false); // a → b → c → a
    expect(canSetKind(merged, 'b', 'c', 'spawn')).toBe(true);
    expect(canSetKind([{ from: 'a', to: 'b', kind: 'spawn' }, { from: 'b', to: 'a' }], 'b', 'a', 'spawn')).toBe(false);
  });
  it('순환을 경로로 찾는다', () => {
    expect(findCycle(['a', 'b', 'c'], edges)).toBeNull();
    expect(findCycle(['a', 'b', 'c'], [...edges, { from: 'c', to: 'a' }])).toEqual(['a', 'b', 'c', 'a']);
  });
});

describe('줄 배정', () => {
  it('정한 줄은 그대로, 나머지는 안 겹치는 가장 위 줄', () => {
    const lanes = assignLanes(
      [
        { id: 'fixed', from: '2026-01', to: '2026-12', lane: 0 },
        { id: 'x', from: '2026-03', to: '2026-04' },
        { id: 'y', from: '2026-05', to: '2026-06' },
        { id: 'z', from: '2026-04', to: '2026-05' },
      ],
      { now: '2026-12' },
    );
    expect(lanes.get('fixed')).toBe(0);
    expect(lanes.get('x')).toBe(1);
    expect(lanes.get('z')).toBe(2); // x와 4월이 겹침
    expect(lanes.get('y')).toBe(1);
  });
});
