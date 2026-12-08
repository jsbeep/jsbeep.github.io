import { describe, expect, it } from 'vitest';
import { lineage } from './lineage.ts';

const n = (id: string, kind: 'project' | 'region' = 'project') => ({ id, kind }) as never;
const e = (from: string, to: string) => ({ from, to }) as never;

describe('계보', () => {
  // a → b → c, x → b (옆 갈래), b → d, 구역 r이 a·z를 품음
  const site = {
    nodes: [n('a'), n('b'), n('c'), n('d'), n('x'), n('z'), n('r', 'region')],
    edges: [e('a', 'b'), e('b', 'c'), e('x', 'b'), e('b', 'd'), e('r', 'a'), e('r', 'z')],
  };

  it('상류 전부 + 하류 전부 + 자기 — 상류의 다른 하류(형제)는 안 넣는다', () => {
    expect([...lineage(site, 'c')].sort()).toEqual(['a', 'b', 'c', 'x']);
    expect([...lineage(site, 'b')].sort()).toEqual(['a', 'b', 'c', 'd', 'x']);
  });

  it('구역 緣은 구역 아닌 노드의 계보에 안 들어간다 · 구역이면 품은 것만', () => {
    expect(lineage(site, 'a').has('r')).toBe(false);
    expect([...lineage(site, 'r')].sort()).toEqual(['a', 'r', 'z']);
  });
});
