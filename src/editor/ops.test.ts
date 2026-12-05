import { describe, expect, it } from 'vitest';
import { emptyTexts, type ContentModel } from '../core/model';
import { addNode, connect, moveLink, removeNode, setEdgeKind, setLink, setTook } from './ops';

const empty = (): ContentModel => ({ graph: { nodes: [], edges: [] }, texts: emptyTexts() });

describe('에디터 변경', () => {
  it('노드를 더하면 ko 글 뼈대가 생기고, 지워도 글은 남는다', () => {
    let m = addNode(empty(), 'a', '2026-01');
    expect(m.texts.ko.a.body).toContain('## 왜');
    m = removeNode(connect(addNode(m, 'b', '2026-02'), 'a', 'b'), 'a');
    expect(m.graph.nodes.map((n) => n.id)).toEqual(['b']);
    expect(m.graph.edges).toEqual([]);
    expect(m.texts.ko.a).toBeDefined();
    expect(addNode(m, 'a', '2026-05').texts.ko.a).toBe(m.texts.ko.a);
  });

  it('데모 ↔ 바로가기는 주소를 그대로 두고 종류만 옮긴다', () => {
    let m = setLink(addNode(empty(), 'a', '2026-01'), 'a', 'demo', 'https://x.y');
    m = moveLink(m, 'a', 'demo', 'service');
    expect(m.graph.nodes[0].links).toEqual({ service: 'https://x.y', demo: undefined });
    expect(JSON.parse(JSON.stringify(m.graph.nodes[0].links))).toEqual({ service: 'https://x.y' });
  });

  it('순환·중복 緣은 안 이어진다', () => {
    const m = connect(addNode(addNode(empty(), 'a', '2026-01'), 'b', '2026-02'), 'a', 'b');
    expect(connect(m, 'b', 'a')).toBe(m);
    expect(connect(m, 'a', 'b')).toBe(m);
  });

  it('파생으로 바꾸면 돌아오는 緣을 이을 수 있다. 되돌리면 순환이라 그대로', () => {
    let m = ['a', 'b', 'c'].reduce((acc, id, i) => addNode(acc, id, `2026-0${i + 1}`), empty());
    m = connect(connect(m, 'a', 'b'), 'b', 'c');
    expect(connect(m, 'c', 'a')).toBe(m);
    m = connect(setEdgeKind(m, 'a', 'b', 'spawn'), 'c', 'a');
    expect(m.graph.edges).toEqual([
      { from: 'a', to: 'b', kind: 'spawn' },
      { from: 'b', to: 'c' },
      { from: 'c', to: 'a' },
    ]);
    expect(setEdgeKind(m, 'a', 'b', 'flow')).toBe(m);
  });

  it('緣 메모는 하류 글에, 그 언어 글이 없으면 새로 만든다', () => {
    const m = setTook(empty(), 'en', 'b', 'a', 'columns');
    expect(m.texts.en.b).toEqual({ title: '', summary: '', context: '', role: '', took: { a: 'columns' }, body: '' });
  });
});
