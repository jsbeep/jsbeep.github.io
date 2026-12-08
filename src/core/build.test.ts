import { describe, expect, it } from 'vitest';
import { build, type MediaContext } from './build.ts';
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
  it('주력 기술: 고른 순서를 그대로 넘기고, 쓴 노드가 없는 이름은 경고', () => {
    const m = model([{ ...node('a'), stack: ['React', 'Go'] }]);
    m.graph.stacks = [' Go ', 'react', 'Rust', ''];
    expect(build(m).site.stacks).toEqual(['Go', 'react', 'Rust']);
    expect(messages(m, 'warn')).toContain('graph.json 주력 기술인데 쓴 노드가 없음 (화면에 안 보임): Rust');
  });

  it('상류·하류를 시작 순으로 계산하고 본문은 HTML로', () => {
    const m = model([node('c', '2026-03'), node('a', '2026-01'), node('b', '2026-02')], [
      { from: 'b', to: 'c' },
      { from: 'a', to: 'c' },
    ]);
    m.texts.ko.c = text('C', { body: '## 왜\n\n**굵게**', took: { a: '가져온 것' } });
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

  it('인원·종류: 형식 오류, 안 적은 프로젝트는 한 줄 경고, 미완의 안 보이는 글은 경고 (활동 글은 보임)', () => {
    const m = model([node('solo'), node('crowd'), node('bad'), node('lab'), node('todo')]);
    const set = (id: string, patch: Partial<GraphNode>) => Object.assign(m.graph.nodes.find((n) => n.id === id)!, patch);
    set('solo', { team: 1, stack: [' React ', ''] });
    set('crowd', { team: 4, featured: true });
    set('bad', { team: 1.5 });
    set('lab', { kind: 'activity' });
    set('todo', { unfinished: true });
    m.texts.ko.lab = text('연구실', { context: 'AMI Lab.', body: '보이는 글' });
    m.texts.ko.todo = text('할 것', { body: '안 보이는 글' });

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
    expect(warns.join('\n')).toMatch(/text\/ko\/todo\.md 본문이 안 보이는 노드/);
    expect(warns.join('\n')).not.toMatch(/text\/ko\/lab\.md/);
  });

  it('글 깊이는 기본 언어(ko) 본문으로 — en 글이 짧아도 무게는 같다', () => {
    const m = model([node('deep'), node('stub')]);
    m.texts.ko.deep.body = '가'.repeat(600);
    m.texts.en.deep = text('Deep', { body: 'short' });
    const depth = Object.fromEntries(build(m).site.nodes.map((n) => [n.id, n.depth]));
    expect(depth).toEqual({ deep: 'deep', stub: 'stub' });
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

describe('build — 미디어', () => {
  const media: MediaContext = {
    index: {
      a: {
        'arch.webp': { bytes: 1, mtime: 1, width: 1600, height: 900 },
        'slides.pdf': { bytes: 1, mtime: 1 },
        'demo.mp4': { bytes: 1, mtime: 1 },
        'spare.webp': { bytes: 1, mtime: 1, width: 1, height: 1 },
      },
      ghost: { 'x.webp': { bytes: 1, mtime: 1 } },
    },
    url: (id, name) => `/m/${id}/${name}`,
  };
  const issuesOf = (m: ContentModel, level: 'error' | 'warn') =>
    build(m, media)
      .issues.filter((i) => i.level === level)
      .map((i) => `${i.at} ${i.msg}`);

  it('본문 그림·파일 링크와 링크 칸의 파일 이름을 주소로 — 영상 파일은 재생기 자리로', () => {
    const m = model([node('a')]);
    m.graph.nodes[0].links = { repo: 'https://github.com/x', slides: 'slides.pdf', video: 'demo.mp4' };
    m.texts.ko.a = text('A', { body: '![아키텍처](./arch.webp "구조")\n\n[발표](slides.pdf) · [밖](https://x.y)' });
    const { site, issues, media: used } = build(m, media);
    const a = site.nodes[0];
    expect(a.links).toEqual({ repo: 'https://github.com/x', slides: '/m/a/slides.pdf' });
    expect(a.video).toBe('/m/a/demo.mp4');
    expect(a.text.ko.html).toContain(
      '<img src="/m/a/arch.webp" alt="아키텍처" title="구조" width="1600" height="900" loading="lazy" decoding="async">',
    );
    expect(a.text.ko.html).toContain('<a href="/m/a/slides.pdf">발표</a>');
    expect(a.text.ko.html).toContain('<a href="https://x.y">밖</a>');
    expect(used).toEqual(['a/arch.webp', 'a/demo.mp4', 'a/slides.pdf']);
    expect(issues.filter((i) => i.level === 'error')).toEqual([]);
    expect(issues.map((i) => `${i.at} ${i.msg}`)).toContain('media/a 안 쓰는 파일 (배포에 안 들어감): spare.webp');
  });

  it('그림만 있는 문단에서 한 줄에 띄어 쓴 그림은 같은 높이로 나란히 — 줄을 바꾸면 전처럼', () => {
    const m = model([node('a')]);
    m.texts.ko.a = text('A', { body: '![가](arch.webp) ![나](spare.webp)\n\n![가](arch.webp)\n![나](spare.webp)\n\n글 ![가](arch.webp) ![나](spare.webp)' });
    const html = build(m, media).site.nodes[0].text.ko.html;
    expect(html.match(/<p class="img-row">/g)).toHaveLength(1);
    expect(html).toContain('width="1600" height="900" style="--ratio:1.7778"');
    expect(html).toContain('width="1" height="1" style="--ratio:1"');
    expect(html.match(/--ratio/g)).toHaveLength(2);
  });

  it('본문 영상(![](a.mp4))은 소리 없이 되풀이하는 video — 그림과 같이 나란히도', () => {
    const m = model([node('a')]);
    const sized = { ...media, index: { ...media.index, a: { ...media.index.a, 'demo.mp4': { bytes: 1, mtime: 1, width: 624, height: 1280 } } } };
    m.texts.ko.a = text('A', { body: '![게임](demo.mp4)\n\n![게임](demo.mp4) ![구조](arch.webp)' });
    const { site, issues } = build(m, sized);
    const html = site.nodes[0].text.ko.html;
    expect(html).toContain('<video src="/m/a/demo.mp4" aria-label="게임" width="624" height="1280" autoplay muted loop playsinline preload="metadata"></video>');
    expect(html).toContain('<p class="img-row"><video src="/m/a/demo.mp4" aria-label="게임" width="624" height="1280" style="--ratio:0.4875"');
    expect(html).not.toContain('<img src="/m/a/demo.mp4"');
    expect(issues.filter((i) => i.level === 'error')).toEqual([]);
  });

  it('없는 파일 · 종류가 틀린 파일은 오류, 설명 없는 그림 · 노드 없는 폴더는 경고', () => {
    const m = model([node('a')]);
    m.graph.nodes[0].links = { slides: 'arch.webp', video: 'nope.mp4', demo: 'demo.mp4' };
    m.texts.ko.a = text('A', { body: '![](slides.pdf)\n![](arch.webp)\n[x](gone.pdf)' });
    const errors = issuesOf(m, 'error').join('\n');
    expect(errors).toMatch(/node:a arch\.webp — PDF 파일이어야 함/);
    expect(errors).toMatch(/node:a 미디어 파일 없음: media\/a\/nope\.mp4/);
    expect(errors).toMatch(/node:a demo 링크가 http\(s\) 주소가 아님: demo\.mp4/);
    expect(errors).toMatch(/text\/ko\/a\.md slides\.pdf — 그림 파일이어야 함/);
    expect(errors).toMatch(/text\/ko\/a\.md 미디어 파일 없음: media\/a\/gone\.pdf/);
    const warns = issuesOf(m, 'warn').join('\n');
    expect(warns).toMatch(/text\/ko\/a\.md 그림·영상 설명\(alt\)이 비어 있음: arch\.webp/);
    expect(warns).toMatch(/media\/ghost 그래프에 없는 노드의 미디어 폴더/);
  });

  it('대표 영상의 정지 그림 — <이름>-poster.webp가 있으면 주소로 넘기고 쓰는 파일로 센다', () => {
    const files = { bytes: 1, mtime: 1 };
    const media: MediaContext = {
      index: { a: { 'clip.mp4': files, 'clip-poster.webp': { ...files, width: 1, height: 1 }, 'demo.mp4': files } },
      url: (id, name) => `/m/${id}/${name}`,
    };
    const issuesOf = (m: ContentModel, level: 'error' | 'warn') =>
      build(m, media).issues.filter((i) => i.level === level).map((i) => `${i.at} ${i.msg}`);
    const m = model([node('a')]);
    m.graph.nodes[0].cover = 'clip.mp4';
    const { site, issues } = build(m, media);
    expect(site.nodes[0].cover).toEqual({ url: '/m/a/clip.mp4', kind: 'video', poster: '/m/a/clip-poster.webp' });
    expect(issues.map((i) => i.msg).join('\n')).not.toMatch(/clip-poster\.webp/);
    // 대표가 아니면 정지 그림도 안 쓰는 파일
    m.graph.nodes[0].cover = 'demo.mp4';
    expect(build(m, media).site.nodes[0].cover).toEqual({ url: '/m/a/demo.mp4', kind: 'video' });
    expect(issuesOf(m, 'warn').join('\n')).toMatch(/안 쓰는 파일.*clip-poster\.webp/);
  });

  it('대표 미디어 — 그림·영상은 주소로 (쓰는 파일로 셈), PDF·주소·없는 파일은 오류', () => {
    const m = model([node('a')]);
    m.graph.nodes[0].cover = 'spare.webp';
    const { site, issues } = build(m, media);
    expect(site.nodes[0].cover).toEqual({ url: '/m/a/spare.webp', kind: 'image' });
    expect(issues.map((i) => i.msg).join('\n')).not.toMatch(/spare\.webp/);
    m.graph.nodes[0].cover = 'demo.mp4';
    expect(build(m, media).site.nodes[0].cover).toEqual({ url: '/m/a/demo.mp4', kind: 'video' });
    for (const bad of ['slides.pdf', 'https://x.y/a.webp']) {
      m.graph.nodes[0].cover = bad;
      expect(issuesOf(m, 'error')).toEqual([`node:a 대표 미디어는 이 노드의 그림·영상 파일 이름이어야 함: ${bad}`]);
      expect(build(m, media).site.nodes[0].cover).toBeUndefined();
    }
    m.graph.nodes[0].cover = 'gone.webp';
    expect(issuesOf(m, 'error')).toEqual(['node:a 미디어 파일 없음: media/a/gone.webp']);
  });

  it('미디어 목록 없이 부르면 (테스트·옛 호출) 파일 이름 링크는 없는 파일', () => {
    const m = model([node('a')]);
    m.graph.nodes[0].links = { slides: 'slides.pdf' };
    expect(messages(m, 'error')).toEqual(['node:a 미디어 파일 없음: media/a/slides.pdf']);
  });
});
