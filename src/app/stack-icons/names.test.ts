import { describe, expect, it } from 'vitest';
import { STACK_ICON_COLORS, STACK_ICON_FILES, STACK_NO_ICON } from './names';

type Graph = { stacks?: string[]; nodes: { stack?: string[] }[] };
const graph = Object.values(import.meta.glob<Graph>('../../../content/graph.json', { eager: true, import: 'default' }))[0];
const svgs = Object.keys(import.meta.glob('./*.svg')).map((p) => p.slice(2, -4));
/** 기술이 아니라 링크 목적지 로고 (app/linkSite.ts) — names.ts엔 안 넣는다 */
const LINK_LOGOS = ['notion'];

const files = Object.values(STACK_ICON_FILES);
const lower = (names: Iterable<string>) => new Set([...names].map((n) => n.trim().toLowerCase()));

describe('기술 아이콘', () => {
  it('graph.json에 쓴 기술은 아이콘이 있거나 첫 글자 칸 목록(STACK_NO_ICON)에 있다', () => {
    const known = lower([...Object.keys(STACK_ICON_FILES), ...STACK_NO_ICON]);
    const used = new Set([...(graph.stacks ?? []), ...graph.nodes.flatMap((n) => n.stack ?? [])]);
    expect([...used].filter((s) => !known.has(s.trim().toLowerCase()))).toEqual([]);
  });

  it('이름이 가리키는 svg 파일과 브랜드 색이 다 있다', () => {
    expect(files.filter((f) => !svgs.includes(f))).toEqual([]);
    expect(files.filter((f) => !STACK_ICON_COLORS[f])).toEqual([]);
  });

  it('아무 이름도 안 가리키는 svg · 색이 없다', () => {
    expect(svgs.filter((f) => !files.includes(f) && !LINK_LOGOS.includes(f))).toEqual([]);
    expect(Object.keys(STACK_ICON_COLORS).filter((f) => !files.includes(f))).toEqual([]);
  });
});
