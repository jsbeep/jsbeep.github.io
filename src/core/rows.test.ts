import { describe, expect, it } from 'vitest';
import { layoutRows, rowOrder, type RowEdge, type RowNode } from './rows.ts';

const node = (id: string, from: string, to?: string, kind: RowNode['kind'] = 'project'): RowNode => ({ id, kind, period: { from, to } });
const edge = (from: string, to: string, kind?: RowEdge['kind']): RowEdge => ({ from, to, kind });
const at = (l: ReturnType<typeof layoutRows>) => Object.fromEntries(l.rows.map((r) => [r.id, [r.row, r.lane]]));

describe('폰 지도 배치 (세로 git graph)', () => {
  it('위가 최근. 같은 달이면 하류가 위, 그다음 늦게 끝난 것이 위', () => {
    const nodes = [node('old', '2020-01', '2020-02'), node('up', '2024-05', '2024-06'), node('down', '2024-05', '2024-06'), node('long', '2024-05')];
    const order = rowOrder(nodes, [edge('up', 'down')]).map((n) => n.id);
    expect(order).toEqual(['long', 'down', 'up', 'old']);
  });

  it('구역과 구역 緣은 그리지 않는다', () => {
    const l = layoutRows([node('school', '2018-03', '2024-02', 'region'), node('a', '2020-01', '2020-02')], [edge('school', 'a')]);
    expect(l.rows.map((r) => r.id)).toEqual(['a']);
    expect(l.lines).toEqual([]);
  });

  it('한 줄기는 한 칸으로 곧게 내려간다', () => {
    // c ← b ← a (a가 가장 오래됨)
    const l = layoutRows([node('a', '2020-01', '2020-02'), node('b', '2021-01', '2021-02'), node('c', '2022-01', '2022-02')], [edge('a', 'b'), edge('b', 'c')]);
    expect(at(l)).toEqual({ c: [0, 0], b: [1, 0], a: [2, 0] });
    expect(l.lanes).toBe(1);
  });

  it('갈래: 가까운 쪽이 제 칸을 이어 쓰고, 나머지는 비어 있는 가장 왼쪽 칸', () => {
    // top이 위. top에서 near(바로 아래), far(그 아래)로 이어짐
    const l = layoutRows(
      [node('top', '2024-01', '2024-02'), node('near', '2023-01', '2023-02'), node('far', '2022-01', '2022-02')],
      [edge('near', 'top'), edge('far', 'top')],
    );
    expect(at(l)).toEqual({ top: [0, 0], near: [1, 0], far: [2, 1] });
    const toFar = l.lines.find((x) => x.from === 'far')!;
    expect([toFar.lane1, toFar.via, toFar.lane2]).toEqual([0, 1, 1]);
    expect(l.lanes).toBe(2);
  });

  it('아래 노드를 이미 기다리는 칸이 있으면 그 칸으로 합치고, 빈 칸은 다시 쓴다', () => {
    // x, y 둘 다 base에서 흘러나옴. y는 base를 기다리는 칸0으로 합친다. base 뒤로 칸0이 비어 lone이 다시 쓴다
    const l = layoutRows(
      [node('x', '2024-03', '2024-04'), node('y', '2024-02', '2024-03'), node('base', '2023-01', '2023-02'), node('lone', '2022-01', '2022-02')],
      [edge('base', 'x'), edge('base', 'y')],
    );
    expect(at(l)).toEqual({ x: [0, 0], y: [1, 1], base: [2, 0], lone: [3, 0] });
    expect(l.lanes).toBe(2);
  });

  it('먼 줄로 가는 선도 기다리는 칸을 찾아 합친다', () => {
    const l = layoutRows(
      [node('a', '2024-03', '2024-04'), node('b', '2024-02', '2024-03'), node('mid', '2023-06', '2023-07'), node('root', '2023-01', '2023-02')],
      [edge('mid', 'a'), edge('root', 'a'), edge('root', 'b')],
    );
    // a: 칸0. 가까운 mid가 칸0을 이어 쓰고 root는 칸1. b는 빈 칸2에 찍히고, root를 기다리는 칸1로 합친다
    const fromB = l.lines.find((x) => x.to === 'b')!;
    expect(fromB.via).toBe(1);
    expect(at(l).root[1]).toBe(1);
    expect(l.lanes).toBe(3);
  });

  it('선은 위 점과 아래 점을 다 안다 (방향은 그대로 둔다)', () => {
    const l = layoutRows([node('a', '2020-01', '2020-02'), node('b', '2021-01', '2021-02')], [edge('a', 'b', 'spawn')]);
    expect(l.lines).toEqual([{ from: 'a', to: 'b', kind: 'spawn', row1: 0, lane1: 0, via: 0, row2: 1, lane2: 0 }]);
  });
});
