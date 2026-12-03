import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { emptyTexts, type ContentModel } from '../src/core/model.ts';
import { readContent, writeContent } from './store.ts';

let dir: string;
beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), 'content-'));
});
afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

const blank = { title: '', summary: '', context: '', role: '', took: {}, body: '' };
const sample = (): ContentModel => {
  const texts = emptyTexts();
  texts.ko.a = { ...blank, title: 'A', body: '본문' };
  texts.en.a = { ...blank }; // 빈 글 → 파일 안 만듦
  return { graph: { nodes: [{ id: 'a', period: { from: '2026-01' } }], edges: [] }, texts };
};

describe('content/ 읽기·쓰기', () => {
  it('쓰고 다시 읽으면 같은 모델, 빈 글은 파일 없음, 같은 내용은 안 씀', async () => {
    const first = await writeContent(dir, sample());
    expect(first.written.sort()).toEqual(['graph.json', 'text/ko/a.md']);
    const loaded = await readContent(dir);
    expect(loaded.model.texts.ko.a.title).toBe('A');
    expect(loaded.model.texts.en.a).toBeUndefined();
    expect((await writeContent(dir, loaded.model)).written).toEqual([]);
  });

  it('지문은 내용이 바뀔 때만 바뀐다', async () => {
    await writeContent(dir, sample());
    const v1 = (await readContent(dir)).version;
    expect((await readContent(dir)).version).toBe(v1);
    await writeFile(path.join(dir, 'text/ko/a.md'), '---\ntitle: B\n---\n');
    expect((await readContent(dir)).version).not.toBe(v1);
  });

  it('깨진 글 파일은 덮어쓰지 않는다', async () => {
    await mkdir(path.join(dir, 'text/ko'), { recursive: true });
    const broken = '---\ntitle: [깨짐\n---\n소중한 글';
    await writeFile(path.join(dir, 'text/ko/a.md'), broken);
    const result = await writeContent(dir, sample());
    expect(result.skipped).toEqual(['text/ko/a.md']);
    expect(await readFile(path.join(dir, 'text/ko/a.md'), 'utf8')).toBe(broken);
  });

  it('graph.json이 깨지면 readable=false', async () => {
    await writeFile(path.join(dir, 'graph.json'), '{ 깨짐');
    expect((await readContent(dir)).readable).toBe(false);
  });

  it('id가 경로를 벗어나는 글은 거부', async () => {
    const m = sample();
    m.texts.ko['../escape'] = { ...blank, title: 'x' };
    await expect(writeContent(dir, m)).rejects.toThrow();
  });
});
