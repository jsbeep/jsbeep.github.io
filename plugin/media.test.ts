import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { MEDIA_LIMITS } from '../src/core/media.ts';
import { emptyTexts } from '../src/core/model.ts';
import { MediaError, copyMedia, deleteMedia, readMedia, saveMedia } from './media.ts';
import { writeContent } from './store.ts';

let dir: string;
beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), 'media-'));
});
afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

/** 7×5 WebP (무손실) */
const WEBP = Buffer.from('UklGRh4AAABXRUJQVlA4TBEAAAAvBgABAAdQhSJXof+BiOh/AAA=', 'base64');
const PDF = Buffer.from('%PDF-1.4\n%임시\n');
const body = (b: Buffer) => Readable.from([b]);
const save = (id: string, name: string, b: Buffer, replace = false) => saveMedia(dir, id, name, body(b), { replace });
const rejection = async (p: Promise<unknown>) => {
  const e = await p.then(
    () => undefined,
    (err: unknown) => err,
  );
  expect(e).toBeInstanceOf(MediaError);
  return e as MediaError;
};

describe('content/media/', () => {
  it('올리고 다시 읽으면 크기·그림 가로세로까지', async () => {
    expect(await save('a', 'arch.webp', WEBP)).toBe('arch.webp');
    expect(await save('a', 'slides.pdf', PDF)).toBe('slides.pdf');
    const { media, problems } = await readMedia(dir);
    expect(problems).toEqual([]);
    expect(media.a['arch.webp']).toMatchObject({ bytes: WEBP.length, width: 7, height: 5 });
    expect(media.a['slides.pdf']).toMatchObject({ bytes: PDF.length });
    expect(media.a['slides.pdf'].width).toBeUndefined();
  });

  it('같은 이름: 내용도 같으면 그 파일, 다르면 -2. 교체는 있는 파일만', async () => {
    await save('a', 'slides.pdf', PDF);
    expect(await save('a', 'slides.pdf', PDF)).toBe('slides.pdf');
    const other = Buffer.from('%PDF-1.7\n다른 것\n');
    expect(await save('a', 'slides.pdf', other)).toBe('slides-2.pdf');
    expect(await save('a', 'slides.pdf', other, true)).toBe('slides.pdf');
    expect(await readFile(path.join(dir, 'media/a/slides.pdf'))).toEqual(other);
    expect((await rejection(save('a', 'none.pdf', PDF, true))).status).toBe(404);
  });

  it('이름·id 규칙, 내용이 확장자와 다름, 크기 상한은 거부 — 아무것도 안 남김', async () => {
    expect((await rejection(save('a', '../x.pdf', PDF))).status).toBe(400);
    expect((await rejection(save('A', 'x.pdf', PDF))).status).toBe(400);
    expect((await rejection(save('a', 'x.exe', PDF))).status).toBe(400);
    expect((await rejection(save('a', 'x.webp', PDF))).message).toMatch(/\.webp 파일이 아님/);
    const big = Buffer.alloc(MEDIA_LIMITS.image + 1);
    expect((await rejection(save('a', 'big.webp', big))).status).toBe(413);
    expect((await rejection(saveMedia(dir, 'a', 'x.pdf', body(PDF), { declaredBytes: MEDIA_LIMITS.pdf + 1 }))).status).toBe(413);
    expect((await readMedia(dir)).media).toEqual({});
  });

  it('숨김 파일(올리는 중)은 안 보이고, 규칙 밖 이름·폴더는 경고하고 건너뜀', async () => {
    await mkdir(path.join(dir, 'media/a'), { recursive: true });
    await mkdir(path.join(dir, 'media/Bad'), { recursive: true });
    await writeFile(path.join(dir, 'media/a/.x.webp.part'), WEBP);
    await writeFile(path.join(dir, 'media/a/Image 1.PNG'), WEBP);
    const { media, problems } = await readMedia(dir);
    expect(media).toEqual({});
    expect(problems.map((p) => p.at).sort()).toEqual(['media/Bad', 'media/a/Image 1.PNG']);
  });

  it('지우기: 저장된 글이 쓰는 파일(대표·링크·본문)은 409, 아무것도 안 지움', async () => {
    const texts = emptyTexts();
    texts.ko.a = { title: 'A', summary: '', context: '', role: '', took: {}, body: '![구조](arch.webp)' };
    const node = { id: 'a', period: { from: '2026-01' }, cover: 'cover.webp', links: { slides: 'slides.pdf' } };
    await writeContent(dir, { graph: { nodes: [node], edges: [] }, texts });
    for (const name of ['arch.webp', 'cover.webp']) await save('a', name, WEBP);
    await save('a', 'slides.pdf', PDF);
    await save('a', 'spare.pdf', PDF);
    for (const name of ['arch.webp', 'cover.webp', 'slides.pdf']) {
      expect((await rejection(deleteMedia(dir, 'a', name))).status).toBe(409);
    }
    await deleteMedia(dir, 'a', 'spare.pdf');
    expect((await readdir(path.join(dir, 'media/a'))).sort()).toEqual(['arch.webp', 'cover.webp', 'slides.pdf']);
  });

  it('지우기: 그 파일만 지우고, 폴더가 비면 폴더도. 없는 파일 · 규칙 밖 이름은 거부', async () => {
    await save('a', 'arch.webp', WEBP);
    await save('a', 'slides.pdf', PDF);
    await deleteMedia(dir, 'a', 'slides.pdf');
    expect(await readdir(path.join(dir, 'media/a'))).toEqual(['arch.webp']);
    expect((await rejection(deleteMedia(dir, 'a', 'slides.pdf'))).status).toBe(404);
    expect((await rejection(deleteMedia(dir, 'a', '../x.pdf'))).status).toBe(400);
    await deleteMedia(dir, 'a', 'arch.webp');
    expect(await readdir(path.join(dir, 'media'))).toEqual([]);
  });

  it('배포 빌드는 쓰는 파일만 assets/media/로', async () => {
    await save('a', 'arch.webp', WEBP);
    await save('a', 'slides.pdf', PDF);
    const out = path.join(dir, 'dist');
    await copyMedia(dir, out, ['a/arch.webp']);
    expect(await readdir(path.join(out, 'assets/media/a'))).toEqual(['arch.webp']);
  });
});
