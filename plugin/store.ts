/** content/ 폴더 읽기·쓰기 (Node). 형식 변환은 core가, 여기는 파일만 */

import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { LoadResult, SaveResult } from '../src/core/content-api.ts';
import { parseGraph, serializeGraph } from '../src/core/graph-file.ts';
import { ID_PATTERN, LANGS, emptyGraph, emptyTexts, type ContentModel, type Issue } from '../src/core/model.ts';
import { modelShape } from '../src/core/schema.ts';
import { isBlank, parseText, serializeText } from '../src/core/text.ts';

export const GRAPH_FILE = 'graph.json';
const textPath = (lang: string, id: string) => path.posix.join('text', lang, `${id}.md`);

/** content/ 글·그래프 (미디어 목록은 media.ts readMedia) */
export async function readContent(dir: string): Promise<Omit<LoadResult, 'media'>> {
  const files = new Map<string, string>();
  const problems: Issue[] = [];
  const texts = emptyTexts();

  let graph = emptyGraph();
  let readable = true;
  const graphRaw = await readOptional(path.join(dir, GRAPH_FILE));
  if (graphRaw === undefined) {
    problems.push({ level: 'warn', at: GRAPH_FILE, msg: '파일 없음 — 빈 그래프로 시작' });
  } else {
    files.set(GRAPH_FILE, graphRaw);
    const parsed = parseGraph(graphRaw);
    graph = parsed.graph;
    if (parsed.problems.length) {
      readable = false;
      problems.push(...parsed.problems.map((msg) => ({ level: 'error' as const, at: GRAPH_FILE, msg })));
    }
  }

  for (const lang of LANGS) {
    for (const name of await listOptional(path.join(dir, 'text', lang))) {
      if (!name.endsWith('.md')) continue;
      const id = name.slice(0, -'.md'.length);
      const rel = textPath(lang, id);
      if (!ID_PATTERN.test(id)) {
        problems.push({ level: 'warn', at: rel, msg: '파일 이름이 id 형식이 아니라 건너뜀' });
        continue;
      }
      const raw = await readFile(path.join(dir, rel), 'utf8');
      files.set(rel, raw);
      const parsed = parseText(raw);
      texts[lang][id] = parsed.text;
      problems.push(...parsed.problems.map((msg) => ({ level: 'error' as const, at: rel, msg })));
    }
  }

  return { model: { graph, texts }, problems, version: fingerprint(files), readable };
}

/**
 * 에디터가 보낸 모델을 파일로. 지키는 것:
 * - 내용이 같은 파일은 안 건드림
 * - 빈 글은 파일을 만들지 않음
 * - 못 읽은(깨진) 글 파일은 덮어쓰지 않음 → skipped
 * - 아무것도 지우지 않음 (노드를 지워도 글 파일은 남는다)
 */
export async function writeContent(dir: string, input: unknown): Promise<Omit<SaveResult, 'version'>> {
  const model = modelShape.parse(input) as ContentModel;
  const written: string[] = [];
  const skipped: string[] = [];

  const put = async (rel: string, content: string, before: string | undefined) => {
    if (before === content) return;
    const file = path.join(dir, rel);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, content);
    written.push(rel);
  };

  await put(GRAPH_FILE, serializeGraph(model.graph), await readOptional(path.join(dir, GRAPH_FILE)));

  for (const lang of LANGS) {
    for (const [id, text] of Object.entries(model.texts[lang])) {
      const rel = textPath(lang, id);
      const before = await readOptional(path.join(dir, rel));
      if (before === undefined && isBlank(text)) continue;
      if (before !== undefined && parseText(before).problems.length) {
        skipped.push(rel);
        continue;
      }
      await put(rel, serializeText(text), before);
    }
  }
  return { written, skipped };
}

function fingerprint(files: ReadonlyMap<string, string>): string {
  const hash = createHash('sha1');
  for (const rel of [...files.keys()].sort()) hash.update(`${rel}\0${files.get(rel)}\0`);
  return hash.digest('hex').slice(0, 12);
}

async function readOptional(file: string): Promise<string | undefined> {
  try {
    return await readFile(file, 'utf8');
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
    throw e;
  }
}

async function listOptional(dir: string): Promise<string[]> {
  try {
    return await readdir(dir);
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw e;
  }
}
