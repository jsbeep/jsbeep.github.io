import { describe, expect, it } from 'vitest';
import { build } from './build.ts';
import { emptyTexts, type ContentModel, type GraphEdge, type GraphNode, type NodeText } from './model.ts';

const node = (id: string, from = '2026-01', to?: string): GraphNode => ({ id, period: { from, to } });
const text = (title: string, more: Partial<NodeText> = {}): NodeText => ({
  title,
  summary: '',
  context: '',
  role: '',
  took: {},
  body: '',
  ...more,
});

function model(nodes: GraphNode[], edges: GraphEdge[] = []): ContentModel {
  const texts = emptyTexts();
  for (const n of nodes) texts.ko[n.id] = text(n.id.toUpperCase());
  return { graph: { nodes, edges }, texts };
}

const messages = (m: ContentModel, level: 'error' | 'warn') =>
  build(m)
    .issues.filter((i) => i.level === level)
    .map((i) => `${i.at} ${i.msg}`);

describe('build', () => {
  it('상류·하류를 시작 순으로 계산하고 본문은 HTML로', () => {
    const m = model([node('c', '2026-03'), node('a', '2026-01'), node('b', '2026-02')], [
      { from: 'b', to: 'c' },
      { from: 'a', to: 'c' },
    ]);
    m.texts.ko.c = text('C', { body: '## 因\n\n**굵게**', took: { a: '가져온 것' } });
    const { site, issues } = build(m);
    const c = site.nodes.find((n) => n.id === 'c')!;
    expect(site.nodes.map((n) => n.id)).toEqual(['a', 'b', 'c']);
    expect(c.upstream).toEqual(['a', 'b']);
    expect(c.text.ko.html).toContain('<strong>굵게</strong>');
    expect(site.edges.find((e) => e.from === 'a')!.took.ko).toBe('가져온 것');
    expect(issues.filter((i) => i.level === 'error')).toEqual([]);
  });

  it('형식 오류: id·예약어·달·URL·없는 노드·순환', () => {
    const m = model(
      [node('Bad_ID'), node('en'), node('a', '2026-13'), node('b'), node('c')],
      [
        { from: 'b', to: 'ghost' },
        { from: 'b', to: 'c' },
        { from: 'c', to: 'b' },
      ],
    );
    m.graph.nodes[3].links = { demo: 'github.com/x' };
    const errors = messages(m, 'error').join('\n');
    expect(errors).toMatch(/node:Bad_ID id는/);
    expect(errors).toMatch(/node:en .*주소/);
    expect(errors).toMatch(/node:a 시작/);
    expect(errors).toMatch(/node:b demo 링크/);
    expect(errors).toMatch(/edge:b→ghost 없는 노드/);
    expect(errors).toMatch(/돌고 돎: (b → c → b|c → b → c)/);
  });

  it('경고: 시간 역행·고아 글·끊긴 緣 메모', () => {
    const m = model([node('old', '2026-05'), node('new', '2026-01', '2026-03')], [{ from: 'old', to: 'new' }]);
    m.texts.ko.gone = text('사라진 노드');
    m.texts.ko.new = text('NEW', { took: { old: 'ok', cut: '끊긴 메모' } });
    const warns = messages(m, 'warn').join('\n');
    expect(warns).toMatch(/edge:old→new 하류가 끝난 뒤에 상류가 시작함/);
    expect(warns).toMatch(/text\/ko\/gone\.md .*고아/);
    expect(warns).toMatch(/text\/ko\/new\.md took의 "cut"/);
    expect(warns).not.toMatch(/took의 "old"/);
  });

  it('파생 → … → 돌아옴(병합)은 순환이 아니다. 파생끼리 돌면 오류', () => {
    const m = model(
      [node('goal', '2026-06', '2026-09'), node('tool', '2026-07', '2026-07'), node('builder', '2026-07', '2026-08')],
      [
        { from: 'goal', to: 'tool', kind: 'spawn' },
        { from: 'tool', to: 'builder' },
        { from: 'builder', to: 'goal' },
      ],
    );
    const { site } = build(m);
    expect(messages(m, 'error')).toEqual([]);
    expect(messages(m, 'warn').filter((w) => w.startsWith('edge:'))).toEqual([]); // 흐르는 중인 goal로 합류
    expect(site.edges.map((e) => `${e.from}→${e.to}:${e.kind}`).sort()).toEqual(
      ['builder→goal:flow', 'goal→tool:spawn', 'tool→builder:flow'],
    );
    expect(site.nodes.find((n) => n.id === 'tool')!.upstream).toEqual(['goal']);

    m.graph.edges.push({ from: 'tool', to: 'goal', kind: 'spawn' });
    expect(messages(m, 'error').join('\n')).toMatch(/파생이 돌고 돎/);
  });

  it('파생이 상류 기간 밖에서 시작하면 경고', () => {
    const m = model([node('goal', '2026-03', '2026-04'), node('early', '2026-01'), node('late', '2026-06')], [
      { from: 'goal', to: 'early', kind: 'spawn' },
      { from: 'goal', to: 'late', kind: 'spawn' },
    ]);
    const warns = messages(m, 'warn').join('\n');
    expect(warns).toMatch(/edge:goal→early 파생인데 상류보다 먼저/);
    expect(warns).toMatch(/edge:goal→late 파생인데 상류가 끝난 뒤에/);
  });

  it('인원·종류: 형식 오류, 안 적은 프로젝트는 한 줄 경고, 활동의 안 보이는 글은 경고', () => {
    const m = model([node('solo'), node('crowd'), node('bad'), node('lab'), node('todo')]);
    const set = (id: string, patch: Partial<GraphNode>) => Object.assign(m.graph.nodes.find((n) => n.id === id)!, patch);
    set('solo', { team: 1, stack: [' React ', ''] });
    set('crowd', { team: 4, featured: true });
    set('bad', { team: 1.5 });
    set('lab', { kind: 'activity' });
    set('todo', { unfinished: true });
    m.texts.ko.lab = text('연구실', { context: 'AMI Lab.', body: '안 보이는 글' });

    const { site } = build(m);
    const get = (id: string) => site.nodes.find((n) => n.id === id)!;
    expect(get('solo')).toMatchObject({ kind: 'project', team: 1, featured: false, stack: ['React'] });
    expect(get('crowd')).toMatchObject({ team: 4, featured: true, stack: [] });
    expect(get('lab').kind).toBe('activity');
    expect(get('todo').unfinished).toBe(true);
    expect(get('solo').unfinished).toBe(false);
    expect(get('lab').text.ko.context).toBe('AMI Lab.');

    expect(messages(m, 'error').join('\n')).toMatch(/node:bad 인원 "1.5"/);
    const warns = messages(m, 'warn');
    expect(warns).toContain('graph.json 인원 안 적음 (화면에 안 보임): todo');
    expect(warns.join('\n')).toMatch(/text\/ko\/lab\.md 크게 보기가 없는 노드/);
  });

  it('en 제목이 없으면 ko로 대신 + 한 줄로 묶어 경고', () => {
    const m = model([node('a'), node('b')]);
    m.texts.en.a = text('A in English');
    m.texts.en.b = text('', { took: { x: 'memo only' } }); // 제목 없으면 번역 안 된 걸로
    const { site } = build(m);
    expect(site.nodes[0].text.en).toMatchObject({ title: 'A in English', fallback: false });
    expect(site.nodes[1].text.en).toMatchObject({ title: 'B', fallback: true });
    expect(messages(m, 'warn').filter((w) => w.startsWith('text/en '))).toEqual([
      'text/en 글 없음 (ko로 대신 보임): b',
    ]);
  });
});
