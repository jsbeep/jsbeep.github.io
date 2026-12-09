/** content/media/ 읽기 · 올리기 · 보내기 (Node). 이름·종류·크기 규칙은 core/media.ts */

import { spawn } from 'node:child_process';
import { createReadStream, createWriteStream, type Dirent } from 'node:fs';
import { copyFile, mkdir, mkdtemp, readFile, readdir, rename, rm, rmdir, stat, unlink } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import {
  MEDIA_LIMITS,
  MEDIA_NAME_PATTERN,
  MEDIA_TYPES,
  RAW_VIDEO_LIMIT,
  SHARP_VIDEO_MAX_SIDE,
  VIDEO_MAX_SIDE,
  imageSize,
  videoSize,
  matchesExt,
  mediaExt,
  type MediaExt,
  type MediaIndex,
  type MediaInfo,
} from '../src/core/media.ts';
import { build } from '../src/core/build.ts';
import { ID_PATTERN, type Issue } from '../src/core/model.ts';
import { readContent } from './store.ts';

export const MEDIA_DIR = 'media';

/** 상태 코드가 붙은 오류 — API가 그대로 돌려준다 */
export class MediaError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export async function readMedia(dir: string): Promise<{ media: MediaIndex; problems: Issue[] }> {
  const root = path.join(dir, MEDIA_DIR);
  const media: MediaIndex = {};
  const problems: Issue[] = [];
  for (const folder of await listDir(root)) {
    const id = folder.name;
    if (!folder.isDirectory() || id.startsWith('.')) continue;
    if (!ID_PATTERN.test(id)) {
      problems.push({ level: 'warn', at: `media/${id}`, msg: '폴더 이름이 노드 id 형식이 아니라 건너뜀' });
      continue;
    }
    const files: Record<string, MediaInfo> = {};
    for (const entry of await listDir(path.join(root, id))) {
      const { name } = entry;
      // 숨김 파일 = 올리는 중(.part) 등
      if (!entry.isFile() || name.startsWith('.')) continue;
      const at = `media/${id}/${name}`;
      if (!MEDIA_NAME_PATTERN.test(name)) {
        problems.push({ level: 'warn', at, msg: '파일 이름은 소문자·숫자·하이픈 + webp·png·jpg·gif·pdf·mp4 — 건너뜀' });
        continue;
      }
      const file = path.join(root, id, name);
      const st = await stat(file);
      const kind = MEDIA_TYPES[mediaExt(name)!].kind;
      const info: MediaInfo = { bytes: st.size, mtime: Math.round(st.mtimeMs) };
      if (kind === 'image') Object.assign(info, imageSize(await readFile(file)));
      if (kind === 'video') Object.assign(info, videoSize(await readFile(file)));
      if (st.size > MEDIA_LIMITS[kind]) problems.push({ level: 'warn', at, msg: `너무 큼 (${mb(st.size)}, 최대 ${mb(MEDIA_LIMITS[kind])})` });
      files[name] = info;
    }
    if (Object.keys(files).length) media[id] = files;
  }
  return { media, problems };
}

/**
 * 받은 파일을 content/media/<id>/<name>에. 돌려주는 것 = 실제로 저장한 이름.
 * 새로 올리기는 같은 이름이 있으면 -2, -3… (내용까지 같으면 그 이름 그대로). 교체는 있는 파일만.
 * 영상은 ffmpeg로 줄여서 mp4로 (원본 형식은 mov·webm 등 ffmpeg가 읽는 것이면 됨)
 */
export async function saveMedia(
  dir: string,
  id: string,
  name: string,
  body: Readable,
  { replace = false, declaredBytes, sharp = false }: { replace?: boolean; declaredBytes?: number; sharp?: boolean } = {},
): Promise<string> {
  const ext = checkTarget(id, name);
  const kind = MEDIA_TYPES[ext].kind;
  const limit = kind === 'video' ? RAW_VIDEO_LIMIT : MEDIA_LIMITS[kind];
  if (declaredBytes && declaredBytes > limit) throw new MediaError(413, `너무 큼 (${mb(declaredBytes)}, 최대 ${mb(limit)})`);

  const folder = path.join(dir, MEDIA_DIR, id);
  const tmp = await mkdtemp(path.join(tmpdir(), 'media-'));
  try {
    let file = path.join(tmp, 'in');
    await receive(body, file, limit);
    if (kind === 'video') {
      const out = path.join(tmp, 'out.mp4');
      await compressVideo(file, out, sharp);
      file = out;
    }
    const size = (await stat(file)).size;
    if (size > MEDIA_LIMITS[kind]) {
      throw new MediaError(413, `${kind === 'video' ? '줄여도 ' : ''}너무 큼 (${mb(size)}, 최대 ${mb(MEDIA_LIMITS[kind])})`);
    }
    const bytes = kind === 'video' ? await readHead(file, 16) : await readFile(file);
    if (!matchesExt(bytes, ext)) throw new MediaError(400, `내용이 .${ext} 파일이 아님`);
    if (kind === 'image' && !imageSize(bytes)) throw new MediaError(400, '그림 크기를 못 읽음 — 깨진 파일?');

    await mkdir(folder, { recursive: true });
    const target = replace ? await existing(folder, name) : await freeName(folder, name, kind === 'video' ? undefined : bytes);
    if (target.same) return target.name;
    // 같은 폴더의 숨김 파일로 쓴 뒤 이름만 바꾼다 → 화면이 반쯤 쓴 파일을 읽지 않는다
    const part = path.join(folder, `.${target.name}.part`);
    await copyFile(file, part);
    await rename(part, path.join(folder, target.name));
    return target.name;
  } finally {
    await rm(tmp, { recursive: true, force: true });
  }
}

/**
 * content/media/<id>/<name> 지우기 — 안 쓰는 파일만.
 * 에디터는 지금(저장 전) 글로 '안 씀'을 보고, 여기선 디스크에 저장된 글(본문·링크·대표)로 한 번 더 본다 → 둘 다 안 써야 지워진다.
 * 폴더가 비면 폴더도 (빈 폴더가 '그래프에 없는 노드의 폴더' 경고로 남지 않게)
 */
export async function deleteMedia(dir: string, id: string, name: string) {
  checkTarget(id, name);
  const { model } = await readContent(dir);
  const { media } = await readMedia(dir);
  if (build(model, { index: media, url: () => '' }).media.includes(`${id}/${name}`)) {
    throw new MediaError(409, `저장된 글이 아직 ${name}을 써요 — 글에서 빼고 저장한 뒤 지우기`);
  }
  const folder = path.join(dir, MEDIA_DIR, id);
  try {
    await unlink(path.join(folder, name));
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') throw new MediaError(404, `없는 파일: ${name}`);
    throw e;
  }
  await rmdir(folder).catch(() => {}); // 안 비었으면 그대로
}

/** 개발 서버에서 파일 보내기. 영상 넘기기(seek)용 Range 요청까지 */
export async function serveMedia(dir: string, id: string, name: string, req: IncomingMessage, res: ServerResponse) {
  let ext: MediaExt;
  let size: number;
  const file = path.join(dir, MEDIA_DIR, id, name);
  try {
    ext = checkTarget(id, name);
    size = (await stat(file)).size;
  } catch {
    res.statusCode = 404;
    return res.end();
  }
  res.setHeader('content-type', MEDIA_TYPES[ext].mime);
  res.setHeader('cache-control', 'no-cache');
  res.setHeader('accept-ranges', 'bytes');

  let start = 0;
  let end = size - 1;
  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '');
  if (range && (range[1] || range[2])) {
    if (range[1]) {
      start = Number(range[1]);
      if (range[2]) end = Math.min(Number(range[2]), end);
    } else {
      start = Math.max(0, size - Number(range[2]));
    }
    if (start > end) {
      res.statusCode = 416;
      res.setHeader('content-range', `bytes */${size}`);
      return res.end();
    }
    res.statusCode = 206;
    res.setHeader('content-range', `bytes ${start}-${end}/${size}`);
  }
  res.setHeader('content-length', Math.max(0, end - start + 1));
  if (req.method === 'HEAD' || size === 0) return res.end();
  createReadStream(file, { start, end }).pipe(res);
}

/** 배포 빌드: 화면이 쓰는 파일만 outDir/assets/media/로 */
export async function copyMedia(dir: string, outDir: string, used: readonly string[]) {
  for (const rel of used) {
    const to = path.join(outDir, 'assets', MEDIA_DIR, rel);
    await mkdir(path.dirname(to), { recursive: true });
    await copyFile(path.join(dir, MEDIA_DIR, rel), to);
  }
}

/** id·이름이 규칙에 맞나 → 확장자. 경로를 벗어나는 값은 여기서 막힌다 */
function checkTarget(id: string, name: string): MediaExt {
  if (!ID_PATTERN.test(id)) throw new MediaError(400, `노드 id 형식이 아님: ${id}`);
  if (!MEDIA_NAME_PATTERN.test(name)) throw new MediaError(400, `파일 이름은 소문자·숫자·하이픈 + 확장자: ${name}`);
  return mediaExt(name)!;
}

async function receive(body: Readable, file: string, limit: number) {
  await pipeline(
    body,
    async function* (source: AsyncIterable<Buffer>) {
      let size = 0;
      for await (const chunk of source) {
        size += chunk.length;
        if (size > limit) throw new MediaError(413, `너무 큼 (최대 ${mb(limit)})`);
        yield chunk;
      }
    },
    createWriteStream(file),
  );
}

type Target = { name: string; same?: boolean };

async function existing(folder: string, name: string): Promise<Target> {
  if (!(await isFile(path.join(folder, name)))) throw new MediaError(404, `교체할 파일이 없음: ${name}`);
  return { name };
}

async function freeName(folder: string, name: string, bytes: Buffer | undefined): Promise<Target> {
  const dot = name.lastIndexOf('.');
  for (let n = 1; ; n++) {
    const candidate = n === 1 ? name : `${name.slice(0, dot)}-${n}${name.slice(dot)}`;
    const file = path.join(folder, candidate);
    if (!(await isFile(file))) return { name: candidate };
    if (bytes && (await readFile(file)).equals(bytes)) return { name: candidate, same: true };
  }
}

let videoQueue: Promise<unknown> = Promise.resolve();

/**
 * 영상 줄이기: 긴 변 VIDEO_MAX_SIDE(가로면 720p) · H.264 · 앞에 색인(faststart — 다 받기 전에 재생).
 * sharp = 화면 녹화용: 긴 변 SHARP_VIDEO_MAX_SIDE(1080p면 그대로) · slow · stillimage · CRF 26 → 글자가 읽힌다, 용량 2~3배.
 * 720p로 줄이면 CRF를 낮춰도 작은 글자가 뭉개져서 해상도를 지키는 쪽 (design.md 12-10)
 * Pi에서 개발 서버와 같이 돌아서 nice로 낮추고, 여러 개 올려도 하나씩
 */
function compressVideo(input: string, output: string, sharp = false): Promise<void> {
  const s = sharp ? SHARP_VIDEO_MAX_SIDE : VIDEO_MAX_SIDE;
  const scale = `scale=w='if(gte(iw,ih),trunc(min(${s},iw)/2)*2,-2)':h='if(gte(iw,ih),-2,trunc(min(${s},ih)/2)*2)'`;
  const args = ['-n', '10', 'ffmpeg', '-hide_banner', '-loglevel', 'error', '-y', '-i', input, '-vf', scale];
  args.push('-c:v', 'libx264', ...(sharp ? ['-preset', 'slow', '-tune', 'stillimage', '-crf', '26'] : ['-preset', 'veryfast', '-crf', '28']));
  args.push('-pix_fmt', 'yuv420p');
  args.push('-c:a', 'aac', '-b:a', '96k', '-movflags', '+faststart', output);
  const run = () =>
    new Promise<void>((resolve, reject) => {
      const child = spawn('nice', args, { stdio: ['ignore', 'ignore', 'pipe'], timeout: 15 * 60_000 });
      let log = '';
      child.stderr.on('data', (d: Buffer) => (log = (log + d.toString()).slice(-2000)));
      child.on('error', (e) => reject(new MediaError(500, `ffmpeg를 못 띄움: ${e.message}`)));
      child.on('close', (code) => {
        if (code === 0) resolve();
        else reject(new MediaError(400, `영상을 못 줄임 (ffmpeg ${code}): ${log.trim().split('\n').pop() ?? ''}`));
      });
    });
  const next = videoQueue.then(run, run);
  videoQueue = next.catch(() => {});
  return next;
}

async function readHead(file: string, n: number): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of createReadStream(file, { start: 0, end: n - 1 })) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks);
}

async function isFile(file: string): Promise<boolean> {
  try {
    return (await stat(file)).isFile();
  } catch {
    return false;
  }
}

async function listDir(dir: string): Promise<Dirent[]> {
  try {
    return await readdir(dir, { withFileTypes: true });
  } catch (e) {
    const code = (e as NodeJS.ErrnoException).code;
    if (code === 'ENOENT' || code === 'ENOTDIR') return [];
    throw e;
  }
}

const mb = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(1)}MB`;
