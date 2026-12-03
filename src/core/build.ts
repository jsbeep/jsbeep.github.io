import { Marked } from 'marked';
import { findCycle, flowEdges, neighbors, spawnEdges } from './dag.ts';
import { cleanLinks, cleanStack } from './graph-file.ts';
import {
  DEFAULT_LANG,
  ID_PATTERN,
  hasFullView,
  LANGS,
  LINK_KINDS,
  MONTH_PATTERN,
  RESERVED_IDS,
  type ContentModel,
  type GraphEdge,
  type GraphNode,
  type Issue,
  type Lang,
  type NodeText,
} from './model.ts';
import { compareText } from './month.ts';
import type { Site, SiteText } from './site.ts';

const markdown = new Marked({ gfm: true });

type Report = (at: string, msg: string) => void;

/**
 * 원본 → 화면용 데이터 + 문제 목록.
 * 오류가 있어도 만들 수 있는 만큼 만든다 (개발 중엔 화면이 떠 있어야 하니까).
 * 배포 빌드에서 오류를 막는 건 플러그인 몫.
 */
export function build(model: ContentModel): { site: Site; issues: Issue[] } {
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
      html: text?.body ? markdown.parse(text.body, { async: false }) : '',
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
    nodes: order.map((n) => ({
      id: n.id,
      kind: n.kind ?? 'project',
      period: n.period,
      lane: n.lane,
      team: n.team,
      featured: n.featured ?? false,
      unfinished: n.unfinished ?? false,
      stack: cleanStack(n.stack) ?? [],
      links: cleanLinks(n.links) ?? {},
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
  return { site, issues };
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
    for (const kind of LINK_KINDS) {
      const url = n.links?.[kind]?.trim();
      if (url && !isWebUrl(url)) error(at, `${kind} 링크가 http(s) 주소가 아님: ${url}`);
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
      if (!hasFullView(nodes.get(id)!) && text.body.trim()) {
        warn(at, '크게 보기가 없는 노드(활동·미완)라 본문이 화면에 안 보임');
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

const isWebUrl = (s: string) => /^https?:\/\//.test(s) && URL.canParse(s);
