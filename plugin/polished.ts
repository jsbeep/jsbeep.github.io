import { mkdir, readFile, writeFile } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { dirname, join } from 'node:path';
import type { Plugin } from 'vite';
import { POLISHED_API } from '../src/core/content-api.ts';

/**
 * 임시 (12-05): 에디터 '손 다 봄' 목록을 파일에 — docs/polished.json (docs/는 git에 안 올라감).
 * localStorage는 주소(localhost · jsbin · IP)마다 따로라 바꿔 들어가면 비어 보여서.
 * 다 다듬으면 이 파일 · usePolished · POLISHED_API째 지운다
 */
export function polishedPlugin(): Plugin {
  return {
    name: 'editor-polished',
    apply: 'serve',
    configureServer(server) {
      const file = join(server.config.root, 'docs', 'polished.json');
      server.middlewares.use(POLISHED_API, (req, res) => void handle(file, req, res));
    },
  };
}

const read = async (file: string): Promise<string[]> => {
  try {
    const raw: unknown = JSON.parse(await readFile(file, 'utf8'));
    return Array.isArray(raw) ? raw.filter((v): v is string => typeof v === 'string') : [];
  } catch {
    return [];
  }
};

async function handle(file: string, req: IncomingMessage, res: ServerResponse) {
  const send = (status: number, body: unknown) => {
    res.statusCode = status;
    res.setHeader('content-type', 'application/json; charset=utf-8');
    res.end(JSON.stringify(body));
  };
  const site = req.headers['sec-fetch-site'];
  if (site && site !== 'same-origin' && site !== 'none') return send(403, { message: '같은 출처에서만' });
  try {
    if (req.method === 'GET') return send(200, await read(file));
    if (req.method !== 'PUT') return send(405, { message: 'GET·PUT만' });
    let body = '';
    for await (const chunk of req) {
      body += chunk;
      if (body.length > 256 * 1024) return send(413, { message: '너무 큼' });
    }
    const raw: unknown = JSON.parse(body);
    if (!Array.isArray(raw) || !raw.every((v) => typeof v === 'string')) return send(400, { message: 'id 목록이어야 함' });
    const ids = [...new Set(raw as string[])].sort();
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, `${JSON.stringify(ids, null, 2)}\n`);
    send(200, ids);
  } catch (e) {
    send(400, { message: e instanceof Error ? e.message : String(e) });
  }
}
