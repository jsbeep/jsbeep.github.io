/**
 * Vite 플러그인 — content/ ⇄ 앱 연결
 * 1. `virtual:site`: content/를 읽어 build() 결과(Site)를 모듈로. 파일이 바뀌면 HMR
 * 2. 개발 서버 전용 API (CONTENT_API): 에디터가 content/를 읽고 씀
 * 3. 배포 빌드: 오류가 있으면 멈춤 + 주소마다 index.html 사본 (GitHub Pages엔 SPA 되돌림이 없어서)
 */

import { readFile, mkdir, writeFile } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';
import type { Logger, Plugin } from 'vite';
import { toAddress } from '../src/core/address.ts';
import { build } from '../src/core/build.ts';
import { CONTENT_API, type ApiError, type SaveRequest } from '../src/core/content-api.ts';
import { DEFAULT_LANG, LANGS, SITE_NAME, hasFullView, type Issue, type Lang } from '../src/core/model.ts';
import type { Site } from '../src/core/site.ts';
import { readContent, writeContent } from './store.ts';

const VIRTUAL_ID = 'virtual:site';
const RESOLVED_ID = `\0${VIRTUAL_ID}`;

export function contentPlugin(): Plugin {
  let dir = '';
  let isBuild = false;
  let logger: Logger;
  let lastSite: Site | undefined;

  return {
    name: 'site-content',

    configResolved(config) {
      dir = path.join(config.root, 'content');
      isBuild = config.command === 'build';
      logger = config.logger;
    },

    resolveId(id) {
      if (id === VIRTUAL_ID) return RESOLVED_ID;
    },

    async load(id) {
      if (id !== RESOLVED_ID) return;
      const loaded = await readContent(dir);
      const { site, issues } = build(loaded.model);
      const all = [...loaded.problems, ...issues];
      if (all.length) logger.warn(formatIssues(all), { timestamp: true });
      if (isBuild && all.some((i) => i.level === 'error')) {
        this.error('content/에 오류가 있어 빌드를 멈춤 (위 목록 참고)');
      }
      lastSite = site;
      return `export default ${JSON.stringify(site)};`;
    },

    // content/ 파일이 바뀌면 가상 모듈만 갈아 끼움 (화면 쪽 site.ts가 받아서 새로 그림)
    hotUpdate({ file }) {
      if (this.environment.name !== 'client' || !isInside(dir, file)) return;
      const mod = this.environment.moduleGraph.getModuleById(RESOLVED_ID);
      return mod ? [mod] : [];
    },

    configureServer(server) {
      server.middlewares.use(CONTENT_API, (req, res) => void handleApi(dir, req, res));
    },

    // 지도(ko) index.html의 제목도 SITE_NAME에서
    transformIndexHtml: (html) => withHead(html, DEFAULT_LANG, SITE_NAME),

    async writeBundle(output) {
      if (output.dir && lastSite) await writeShells(output.dir, lastSite);
    },
  };
}

async function handleApi(dir: string, req: IncomingMessage, res: ServerResponse) {
  const send = (status: number, body: unknown) => {
    res.statusCode = status;
    res.setHeader('content-type', 'application/json; charset=utf-8');
    res.end(JSON.stringify(body));
  };
  const fail = (status: number, message: string) => send(status, { message } satisfies ApiError);

  // 다른 사이트가 브라우저를 빌려 content/를 못 쓰게
  const site = req.headers['sec-fetch-site'];
  if (site && site !== 'same-origin' && site !== 'none') return fail(403, '같은 출처에서만 쓸 수 있음');

  try {
    if (req.method === 'GET') return send(200, await readContent(dir));
    if (req.method !== 'PUT') return fail(405, 'GET·PUT만');

    const { base, model } = JSON.parse(await readBody(req)) as Partial<SaveRequest>;
    const current = await readContent(dir);
    if (!current.readable) return fail(409, 'graph.json을 못 읽어요 — 파일을 직접 고친 뒤 다시 불러오기');
    if (base !== current.version) return fail(409, '편집하는 동안 content/가 바깥에서 바뀌었어요 — 다시 불러오기');

    const result = await writeContent(dir, model);
    const after = await readContent(dir);
    send(200, { ...result, version: after.version });
  } catch (e) {
    fail(400, e instanceof Error ? e.message : String(e));
  }
}

function readBody(req: IncomingMessage, limit = 5 * 1024 * 1024): Promise<string> {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size > limit) reject(new Error('요청이 너무 큼'));
      else chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

/** <base>en/, <base><id>/, <base>en/<id>/ — 이력서 링크로 바로 들어와도 열리게. 활동·미완은 크게 보기가 없어 주소도 없다 */
async function writeShells(outDir: string, site: Site) {
  const index = await readFile(path.join(outDir, 'index.html'), 'utf8');
  const put = async (address: string, lang: Lang, title: string) => {
    if (!address) return; // 지도(ko)는 원래 index.html
    const file = path.join(outDir, address, 'index.html');
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, withHead(index, lang, title));
  };
  for (const lang of LANGS) {
    await put(toAddress(lang, null), lang, SITE_NAME);
    for (const node of site.nodes) {
      if (!hasFullView(node)) continue;
      await put(toAddress(lang, node.id), lang, `${node.text[lang].title} · ${SITE_NAME}`);
    }
  }
}

const withHead = (html: string, lang: Lang, title: string) =>
  html
    .replace(/<html lang="[^"]*">/, `<html lang="${lang}">`)
    .replace(/<title>[^<]*<\/title>/, `<title>${escapeHtml(title)}</title>`);

const escapeHtml = (s: string) =>
  s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

function isInside(dir: string, file: string) {
  const rel = path.relative(dir, file);
  return !!rel && !rel.startsWith('..') && !path.isAbsolute(rel);
}

function formatIssues(issues: Issue[]): string {
  const errors = issues.filter((i) => i.level === 'error').length;
  const lines = issues.map((i) => `  ${i.level === 'error' ? '✖' : '⚠'} ${i.at}  ${i.msg}`);
  return [`[content] 오류 ${errors} · 경고 ${issues.length - errors}`, ...lines].join('\n');
}
