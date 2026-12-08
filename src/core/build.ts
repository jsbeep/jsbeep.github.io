import { Marked, type Token } from 'marked';
import { findCycle, flowEdges, neighbors, spawnEdges } from './dag.ts';
import { cleanLinks, cleanStack } from './graph-file.ts';
import { depthOf } from './depth.ts';
import { fileRefName, isFileRef, mediaKind, posterName, type MediaIndex, type MediaInfo, type MediaKind } from './media.ts';
import {
  DEFAULT_LANG,
  FILE_LINKS,
  ID_PATTERN,
  showsBody,
  LANGS,
  LINK_KINDS,
  MONTH_PATTERN,
  RESERVED_IDS,
  type ContentModel,
  type GraphEdge,
  type GraphNode,
  type Issue,
  type Lang,
  type LinkKind,
  type Links,
  type NodeText,
} from './model.ts';
import { compareText } from './month.ts';
import type { Site, SiteNode, SiteText } from './site.ts';

type Report = (at: string, msg: string) => void;

/** content/media/ 목록 + 파일 → 화면 주소 (개발 서버와 배포 빌드가 다르다) */
export type MediaContext = {
  index: MediaIndex;
  url(id: string, name: string): string;
};
const NO_MEDIA: MediaContext = { index: {}, url: (id, name) => `${id}/${name}` };

export type BuildResult = {
  site: Site;
  issues: Issue[];
  /** 화면이 쓰는 미디어 `<id>/<파일>` — 배포 빌드는 이것만 복사한다 */
  media: string[];
};

/**
 * 원본 → 화면용 데이터 + 문제 목록.
 * 오류가 있어도 만들 수 있는 만큼 만든다 (개발 중엔 화면이 떠 있어야 하니까).
 * 배포 빌드에서 오류를 막는 건 플러그인 몫.
 */
export function build(model: ContentModel, media: MediaContext = NO_MEDIA): BuildResult {
  const issues: Issue[] = [];
  const error: Report = (at, msg) => issues.push({ level: 'error', at, msg });
  const warn: Report = (at, msg) => issues.push({ level: 'warn', at, msg });

  const nodes = checkNodes(model.graph.nodes, error);
  const edges = checkEdges(model.graph.edges, nodes, error, warn);
  const cycle = findCycle([...nodes.keys()], flowEdges(edges));
  if (cycle) error('graph.json', `緣이 돌고 돎: ${cycle.join(' → ')}`);
  const spawnCycle = findCycle([...nodes.keys()], spawnEdges(edges));
  if (spawnCycle) error('graph.json', `파생이 돌고 돎: ${spawnCycle.join(' ⇒ ')}`);

  const { up, down } = neighbors(edges);
  for (const n of nodes.values()) {
    if (n.kind === 'region' && !down.get(n.id)?.length) warn(`node:${n.id}`, '구역인데 품은 노드가 없음 (구역에서 나가는 緣 = 품은 것)');
  }
  checkTexts(model, nodes, up, warn);
  const pool = new Set([...nodes.values()].flatMap((n) => n.stack ?? []).map((s) => s.trim().toLowerCase()));
  const unused = (cleanStack(model.graph.stacks) ?? []).filter((s) => !pool.has(s.toLowerCase()));
  if (unused.length) warn('graph.json', `주력 기술인데 쓴 노드가 없음 (화면에 안 보임): ${unused.join(', ')}`);
  const used = checkMedia(model, nodes, media.index, error, warn);

  /** 미디어 파일 이름 → 주소. 없는 파일은 checkMedia가 이미 오류로 알렸다 */
  const file = (id: string, ref: string) => {
    const name = fileRefName(ref);
    const info = media.index[id]?.[name];
    return info && { info, url: media.url(id, name) };
  };
  const sizes = new Map<string, MediaInfo>();
  /** 본문에 `![](영상.mp4)`로 넣은 영상 주소 */
  const videos = new Set<string>();
  const markdown = createMarkdown(sizes, videos);
  const render = (id: string, body: string) => {
    const tokens = markdown.lexer(body);
    markdown.walkTokens(tokens, (t) => {
      if ((t.type !== 'image' && t.type !== 'link') || !isFileRef(t.href)) return;
      const found = file(id, t.href);
      if (!found) return;
      if (t.type === 'image') {
        sizes.set(found.url, found.info);
        if (mediaKind(t.href) === 'video') videos.add(found.url);
      }
      t.href = found.url;
    });
    return markdown.parser(tokens);
  };
  /** 링크의 파일 이름은 주소로. 영상 파일만 재생기 자리(video)로 빠진다 */
  const siteLinks = (n: GraphNode): { links: Links; video?: string } => {
    const links: Links = {};
    let video: string | undefined;
    for (const [kind, value] of Object.entries(cleanLinks(n.links) ?? {}) as [LinkKind, string][]) {
      if (isWebUrl(value)) links[kind] = value;
      else if (kind in FILE_LINKS && isFileRef(value)) {
        const found = file(n.id, value);
        if (found && kind === 'video') video = found.url;
        else if (found) links[kind] = found.url;
      }
    }
    return { links, video };
  };
  /** 대표 미디어 → 주소. 그림·영상만 (checkMedia가 종류를 본다) */
  const siteCover = (n: GraphNode): SiteNode['cover'] => {
    const name = n.cover?.trim();
    const kind = name && mediaKind(name);
    const found = name && isFileRef(name) ? file(n.id, name) : undefined;
    if (!name || !found || (kind !== 'image' && kind !== 'video')) return undefined;
    const poster = kind === 'video' ? file(n.id, posterName(fileRefName(name))) : undefined;
    return poster ? { url: found.url, kind, poster: poster.url } : { url: found.url, kind };
  };

  /** 이 언어로 보여 줄 글: 제목이 있으면 그 언어, 없으면 기본 언어로 대신 */
  const pick = (lang: Lang, id: string): { text?: NodeText; fallback: boolean } => {
    const own = model.texts[lang][id];
    if (own?.title.trim()) return { text: own, fallback: false };
    return { text: model.texts[DEFAULT_LANG][id], fallback: lang !== DEFAULT_LANG };
  };
  const siteText = (lang: Lang, id: string): SiteText => {
    const { text, fallback } = pick(lang, id);
    return {
      title: text?.title.trim() || id,
      summary: text?.summary.trim() ?? '',
      context: text?.context.trim() ?? '',
      role: text?.role.trim() ?? '',
      html: text?.body ? render(id, text.body) : '',
      fallback,
    };
  };

  const order = [...nodes.values()].sort(
    (a, b) => compareText(a.period.from, b.period.from) || compareText(a.id, b.id),
  );
  const rank = new Map(order.map((n, i) => [n.id, i]));
  const byRank = (ids: readonly string[]) => [...ids].sort((a, b) => rank.get(a)! - rank.get(b)!);
  const perLang = <T>(fn: (lang: Lang) => T) =>
    Object.fromEntries(LANGS.map((lang) => [lang, fn(lang)])) as Record<Lang, T>;

  const site: Site = {
    stacks: cleanStack(model.graph.stacks) ?? [],
    nodes: order.map((n) => ({
      id: n.id,
      kind: n.kind ?? 'project',
      period: n.period,
      lane: n.lane,
      team: n.team,
      featured: n.featured ?? false,
      depth: depthOf(model.texts[DEFAULT_LANG][n.id]?.body ?? ''),
      unfinished: n.unfinished ?? false,
      stack: cleanStack(n.stack) ?? [],
      ...siteLinks(n),
      cover: siteCover(n),
      upstream: byRank(up.get(n.id) ?? []),
      downstream: byRank(down.get(n.id) ?? []),
      text: perLang((lang) => siteText(lang, n.id)),
    })),
    edges: [...edges]
      .sort((a, b) => rank.get(a.to)! - rank.get(b.to)! || rank.get(a.from)! - rank.get(b.from)!)
      .map((e) => ({
        from: e.from,
        to: e.to,
        kind: e.kind ?? 'flow',
        took: perLang((lang) => pick(lang, e.to).text?.took[e.from]?.trim() ?? ''),
      })),
  };
  return { site, issues, media: [...used].sort() };
}

function checkNodes(list: readonly GraphNode[], error: Report): Map<string, GraphNode> {
  const nodes = new Map<string, GraphNode>();
  for (const n of list) {
    const at = `node:${n.id}`;
    if (!ID_PATTERN.test(n.id)) error(at, 'id는 소문자·숫자·하이픈만 (예: json-explorer)');
    else if (RESERVED_IDS.includes(n.id)) error(at, `"${n.id}"는 주소에서 따로 쓰는 이름이라 id로 못 씀`);
    if (nodes.has(n.id)) {
      error(at, 'id가 겹침 — 뒤에 나온 것은 뺌');
      continue;
    }

    const { from, to } = n.period;
    if (!MONTH_PATTERN.test(from)) error(at, `시작 "${from}" — YYYY-MM 형식이어야 함`);
    if (to !== undefined) {
      if (!MONTH_PATTERN.test(to)) error(at, `끝 "${to}" — YYYY-MM 형식이어야 함`);
      else if (to < from) error(at, '끝이 시작보다 이름');
    }
    if (n.team !== undefined && !(Number.isInteger(n.team) && n.team >= 1)) {
      error(at, `인원 "${n.team}" — 1 이상의 정수여야 함 (1 = 개인)`);
    }
    nodes.set(n.id, n);
  }
  return nodes;
}

function checkEdges(
  list: readonly GraphEdge[],
  nodes: ReadonlyMap<string, GraphNode>,
  error: Report,
  warn: Report,
): GraphEdge[] {
  const edges: GraphEdge[] = [];
  const seen = new Set<string>();
  for (const e of list) {
    const at = `edge:${e.from}→${e.to}`;
    const from = nodes.get(e.from);
    const to = nodes.get(e.to);
    if (!from || !to) {
      error(at, '없는 노드로 이어짐');
      continue;
    }
    if (e.from === e.to) {
      error(at, '자기 자신으로 이어짐');
      continue;
    }
    const key = `${e.from}\0${e.to}`;
    if (seen.has(key)) {
      warn(at, '같은 緣이 두 번 — 하나만 씀');
      continue;
    }
    seen.add(key);
    if (e.kind === 'spawn') {
      // 파생은 상류가 흐르는 동안 갈라져 나온다
      if (to.period.from < from.period.from) warn(at, '파생인데 상류보다 먼저 시작함');
      else if (from.period.to && to.period.from > from.period.to) warn(at, '파생인데 상류가 끝난 뒤에 시작함');
    } else if (to.period.to && from.period.from > to.period.to) {
      // 하류가 먼저 시작했어도 아직 흐르는 중이면 중간에 합류(병합)할 수 있다
      warn(at, '하류가 끝난 뒤에 상류가 시작함');
    }
    edges.push(e);
  }
  return edges;
}

function checkTexts(
  model: ContentModel,
  nodes: ReadonlyMap<string, GraphNode>,
  up: ReadonlyMap<string, string[]>,
  warn: Report,
) {
  const projects = [...nodes.values()].filter((n) => (n.kind ?? 'project') === 'project');
  const noTeam = projects.filter((n) => n.team === undefined).map((n) => n.id);
  if (noTeam.length) warn('graph.json', `인원 안 적음 (화면에 안 보임): ${noTeam.join(', ')}`);

  for (const lang of LANGS) {
    const texts = model.texts[lang];
    const untitled = [...nodes.keys()].filter((id) => !texts[id]?.title.trim());
    if (untitled.length) {
      warn(
        `text/${lang}`,
        lang === DEFAULT_LANG
          ? `제목 없음 (화면엔 id로 보임): ${untitled.join(', ')}`
          : `글 없음 (${DEFAULT_LANG}로 대신 보임): ${untitled.join(', ')}`,
      );
    }

    for (const [id, text] of Object.entries(texts)) {
      const at = `text/${lang}/${id}.md`;
      if (!nodes.has(id)) {
        warn(at, '그래프에 없는 노드의 글 (고아 글) — 노드를 지웠다면 파일도 지우기');
        continue;
      }
      if (!showsBody(nodes.get(id)!) && text.body.trim()) {
        warn(at, '본문이 안 보이는 노드(미완·구역)라 본문이 화면에 안 보임');
      }
      const upstream = up.get(id) ?? [];
      for (const [from, memo] of Object.entries(text.took)) {
        if (memo.trim() && !upstream.includes(from)) {
          warn(at, `took의 "${from}"은 상류가 아님 — 緣을 끊었다면 메모도 지우기`);
        }
      }
    }
  }
}

/**
 * 링크·본문이 가리키는 미디어 파일이 있나, 종류가 맞나 + 안 쓰는 파일.
 * 돌려주는 것 = 쓰는 파일 `<id>/<파일>`
 */
function checkMedia(
  model: ContentModel,
  nodes: ReadonlyMap<string, GraphNode>,
  index: MediaIndex,
  error: Report,
  warn: Report,
): Set<string> {
  const used = new Set<string>();
  const use = (id: string, ref: string, at: string, want?: MediaKind) => {
    const name = fileRefName(ref);
    if (!index[id]?.[name]) return error(at, `미디어 파일 없음: media/${id}/${name}`);
    if (want && mediaKind(name) !== want) return error(at, `${name} — ${KIND_WORDS[want]} 파일이어야 함`);
    used.add(`${id}/${name}`);
  };

  for (const n of nodes.values()) {
    for (const kind of LINK_KINDS) {
      const value = n.links?.[kind]?.trim();
      if (!value || isWebUrl(value)) continue;
      const want = kind in FILE_LINKS ? FILE_LINKS[kind as keyof typeof FILE_LINKS] : undefined;
      if (want && isFileRef(value)) use(n.id, value, `node:${n.id}`, want);
      else error(`node:${n.id}`, `${kind} 링크가 http(s) 주소${want ? '도, 미디어 파일 이름도' : '가'} 아님: ${value}`);
    }
    const cover = n.cover?.trim();
    if (cover) {
      const kind = mediaKind(cover);
      if (!isFileRef(cover) || (kind !== 'image' && kind !== 'video'))
        error(`node:${n.id}`, `대표 미디어는 이 노드의 그림·영상 파일 이름이어야 함: ${cover}`);
      else {
        use(n.id, cover, `node:${n.id}`);
        // 대표 영상의 정지 그림은 있으면 같이 쓴다 (없어도 괜찮다)
        if (kind === 'video' && index[n.id]?.[posterName(fileRefName(cover))]) used.add(`${n.id}/${posterName(fileRefName(cover))}`);
      }
    }
  }

  const lexer = new Marked({ gfm: true });
  for (const lang of LANGS) {
    for (const [id, text] of Object.entries(model.texts[lang])) {
      if (!nodes.has(id) || !text.body) continue;
      const at = `text/${lang}/${id}.md`;
      lexer.walkTokens(lexer.lexer(text.body), (t) => {
        if ((t.type !== 'image' && t.type !== 'link') || !isFileRef(t.href)) return;
        if (t.type === 'link') return use(id, t.href, at);
        use(id, t.href, at, mediaKind(t.href) === 'video' ? 'video' : 'image');
        if (!t.text.trim()) warn(at, `그림·영상 설명(alt)이 비어 있음: ${fileRefName(t.href)}`);
      });
    }
  }

  for (const [id, files] of Object.entries(index)) {
    if (!nodes.has(id)) {
      warn(`media/${id}`, '그래프에 없는 노드의 미디어 폴더');
      continue;
    }
    const unused = Object.keys(files).filter((name) => !used.has(`${id}/${name}`));
    if (unused.length) warn(`media/${id}`, `안 쓰는 파일 (배포에 안 들어감): ${unused.join(', ')}`);
  }
  return used;
}

const KIND_WORDS: Record<MediaKind, string> = { image: '그림', pdf: 'PDF', video: '영상(mp4)' };

/**
 * 본문 마크다운. 그림은 크기를 미리 적고(늦게 떠도 안 덜컥거림) 보일 때만 받는다.
 * 그림만 있는 문단에서 그림을 한 줄에 띄어 쓰면(`![](a) ![](b)`) 같은 높이로 나란히 — 줄을 바꾸면 전처럼 위아래로
 */
function createMarkdown(sizes: ReadonlyMap<string, MediaInfo>, videos: ReadonlySet<string>) {
  /** 나란히 문단 안 — 그림마다 가로세로 비를 적어 둔다 (CSS가 그 비로 너비를 나눠 높이가 같아짐) */
  let inRow = false;
  return new Marked({
    gfm: true,
    renderer: {
      paragraph({ tokens }) {
        const blank = (t: Token) => t.type === 'text' && !t.raw.trim() && !t.raw.includes('\n');
        const row = tokens.filter((t) => !blank(t));
        if (row.length < 2 || !row.every((t) => t.type === 'image')) return false;
        inRow = true;
        const html = this.parser.parseInline(tokens);
        inRow = false;
        return `<p class="img-row">${html}</p>\n`;
      },
      image({ href, title, text, tokens }) {
        const alt = tokens ? this.parser.parseInline(tokens, this.parser.textRenderer) : text;
        const info = sizes.get(href);
        const size = info?.width && info.height ? ` width="${info.width}" height="${info.height}"` : '';
        const ratio = inRow && info?.width && info.height ? ` style="--ratio:${+(info.width / info.height).toFixed(4)}"` : '';
        const tip = title ? ` title="${escapeAttr(title)}"` : '';
        // 영상 = 움짤처럼 소리 없이 저절로 되풀이 (폰 화면 녹화 등). 설명은 aria-label로
        if (videos.has(href))
          return `<video src="${escapeAttr(safeUri(href))}" aria-label="${escapeAttr(alt)}"${tip}${size}${ratio} autoplay muted loop playsinline preload="metadata"></video>`;
        return `<img src="${escapeAttr(safeUri(href))}" alt="${escapeAttr(alt)}"${tip}${size}${ratio} loading="lazy" decoding="async">`;
      },
    },
  });
}

/** marked 기본과 같게: 공백·한글은 %로, 이미 %인 건 그대로. 깨진 문자열은 손대지 않는다 */
const safeUri = (s: string) => {
  try {
    return encodeURI(s).replace(/%25/g, '%');
  } catch {
    return s;
  }
};

const escapeAttr = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

const isWebUrl = (s: string) => /^https?:\/\//.test(s) && URL.canParse(s);
