import { compareText } from './month.ts';
import { LINK_KINDS, emptyGraph, type Graph, type Links } from './model.ts';
import { graphShape } from './schema.ts';

/** graph.json → 그래프. 모양이 틀리면 빈 그래프 + problems (형식 검사는 build()에서) */
export function parseGraph(raw: string): { graph: Graph; problems: string[] } {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch (e) {
    return { graph: emptyGraph(), problems: [`JSON 문법 오류: ${(e as Error).message}`] };
  }
  const result = graphShape.safeParse(data);
  if (!result.success) {
    return {
      graph: emptyGraph(),
      problems: result.error.issues.map((i) => `${i.path.join('.') || '(전체)'}: ${i.message}`),
    };
  }
  return { graph: result.data, problems: [] };
}

/** diff 읽기 좋게: 주력 기술(있으면) 맨 위, 노드는 id 순, 緣은 하류(to) 순. 빈 값·기본값(project, flow, false)은 뺀다 */
export function serializeGraph(graph: Graph): string {
  const nodes = [...graph.nodes]
    .sort((a, b) => compareText(a.id, b.id))
    .map((n) => ({
      id: n.id,
      kind: n.kind === 'project' ? undefined : n.kind,
      unfinished: n.unfinished || undefined,
      period: n.period.to ? { from: n.period.from, to: n.period.to } : { from: n.period.from },
      lane: n.lane,
      team: n.team,
      featured: n.featured || undefined,
      stack: cleanStack(n.stack),
      links: cleanLinks(n.links),
      cover: n.cover?.trim() || undefined,
    }));
  const edges = [...graph.edges]
    .sort((a, b) => compareText(a.to, b.to) || compareText(a.from, b.from))
    .map((e) => ({ from: e.from, to: e.to, kind: e.kind === 'flow' ? undefined : e.kind }));
  return `${JSON.stringify({ stacks: cleanStack(graph.stacks), nodes, edges }, null, 2)}\n`;
}

/** 앞뒤 공백을 자르고 빈 항목을 뺀 기술 목록. 하나도 없으면 undefined */
export function cleanStack(stack: readonly string[] | undefined): string[] | undefined {
  const out = (stack ?? []).map((s) => s.trim()).filter(Boolean);
  return out.length ? out : undefined;
}

/** 빈 링크를 뺀 링크. 하나도 없으면 undefined */
export function cleanLinks(links: Links | undefined): Links | undefined {
  const out: Links = {};
  for (const kind of LINK_KINDS) {
    const url = links?.[kind]?.trim();
    if (url) out[kind] = url;
  }
  return Object.keys(out).length ? out : undefined;
}
