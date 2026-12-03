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

/** diff 읽기 좋게: 노드는 id 순, 緣은 하류(to) 순. 빈 값은 뺀다 */
export function serializeGraph(graph: Graph): string {
  const nodes = [...graph.nodes]
    .sort((a, b) => compareText(a.id, b.id))
    .map((n) => ({
      id: n.id,
      period: n.period.to ? { from: n.period.from, to: n.period.to } : { from: n.period.from },
      lane: n.lane,
      links: cleanLinks(n.links),
    }));
  const edges = [...graph.edges]
    .sort((a, b) => compareText(a.to, b.to) || compareText(a.from, b.from))
    .map((e) => ({ from: e.from, to: e.to }));
  return `${JSON.stringify({ nodes, edges }, null, 2)}\n`;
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
