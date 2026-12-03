import { describe, expect, it } from 'vitest';
import { emptyTexts, type ContentModel } from '../core/model';
import { addNode, connect, removeNode, setTook } from './ops';

const empty = (): ContentModel => ({ graph: { nodes: [], edges: [] }, texts: emptyTexts() });

describe('에디터 변경', () => {
  it('노드를 더하면 ko 글 뼈대가 생기고, 지워도 글은 남는다', () => {
    let m = addNode(empty(), 'a', '2026-01');
    expect(m.texts.ko.a.body).toContain('因');
    m = removeNode(connect(addNode(m, 'b', '2026-02'), 'a', 'b'), 'a');
    expect(m.graph.nodes.map((n) => n.id)).toEqual(['b']);
    expect(m.graph.edges).toEqual([]);
    expect(m.texts.ko.a).toBeDefined();
    expect(addNode(m, 'a', '2026-05').texts.ko.a).toBe(m.texts.ko.a);
  });

  it('순환·중복 緣은 안 이어진다', () => {
    const m = connect(addNode(addNode(empty(), 'a', '2026-01'), 'b', '2026-02'), 'a', 'b');
    expect(connect(m, 'b', 'a')).toBe(m);
    expect(connect(m, 'a', 'b')).toBe(m);
  });

  it('緣 메모는 하류 글에, 그 언어 글이 없으면 새로 만든다', () => {
    const m = setTook(empty(), 'en', 'b', 'a', 'columns');
    expect(m.texts.en.b).toEqual({ title: '', summary: '', context: '', role: '', took: { a: 'columns' }, body: '' });
  });
});
