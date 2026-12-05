/** 에디터의 모든 변경은 여기 순수 함수로 — 컴포넌트는 부르기만 한다 */

import { canConnect, canSetKind } from '../core/dag';
import {
  DEFAULT_LANG,
  type ContentModel,
  type EdgeKind,
  type GraphNode,
  type Lang,
  type LinkKind,
  type NodeText,
  type Period,
} from '../core/model';
import { BODY_TEMPLATE, blankText } from '../core/text';

export type Update = (fn: (m: ContentModel) => ContentModel) => void;

const mapNode = (m: ContentModel, id: string, fn: (n: GraphNode) => GraphNode): ContentModel => ({
  ...m,
  graph: { ...m.graph, nodes: m.graph.nodes.map((n) => (n.id === id ? fn(n) : n)) },
});

export function addNode(m: ContentModel, id: string, from: string): ContentModel {
  // 예전에 지운 노드의 글이 남아 있으면 그걸 다시 쓴다
  const text = m.texts[DEFAULT_LANG][id] ?? { ...blankText(), title: id, body: BODY_TEMPLATE[DEFAULT_LANG] };
  return {
    graph: { ...m.graph, nodes: [...m.graph.nodes, { id, period: { from } }] },
    texts: { ...m.texts, [DEFAULT_LANG]: { ...m.texts[DEFAULT_LANG], [id]: text } },
  };
}

/** 노드와 이어진 緣을 뺀다. 글은 남김 → 파일도 안 지워지고 빌더가 '고아 글'로 알려 줌 */
export function removeNode(m: ContentModel, id: string): ContentModel {
  return {
    ...m,
    graph: {
      ...m.graph,
      nodes: m.graph.nodes.filter((n) => n.id !== id),
      edges: m.graph.edges.filter((e) => e.from !== id && e.to !== id),
    },
  };
}

/** 자기 자신 · 중복 · 순환이면 그대로 */
export function connect(m: ContentModel, from: string, to: string): ContentModel {
  if (!canConnect(m.graph.edges, from, to)) return m;
  return { ...m, graph: { ...m.graph, edges: [...m.graph.edges, { from, to }] } };
}

/** 이어받음 ↔ 파생. 그 종류끼리 순환이 생기면 그대로 */
export function setEdgeKind(m: ContentModel, from: string, to: string, kind: EdgeKind): ContentModel {
  if (!canSetKind(m.graph.edges, from, to, kind)) return m;
  return {
    ...m,
    graph: {
      ...m.graph,
      edges: m.graph.edges.map((e) => (e.from === from && e.to === to ? { from, to, kind: kind === 'flow' ? undefined : kind } : e)),
    },
  };
}

/** 緣 메모(took)는 글에 남긴다 — 빌더가 경고로 알려 줌 */
export function disconnect(m: ContentModel, from: string, to: string): ContentModel {
  return {
    ...m,
    graph: { ...m.graph, edges: m.graph.edges.filter((e) => !(e.from === from && e.to === to)) },
  };
}

/** 줄 고정 (배포 지도에서도 그 줄). undefined = 풀기 → 자동 배치 */
export const setLane = (m: ContentModel, id: string, lane: number | undefined) => mapNode(m, id, (n) => ({ ...n, lane }));

/** 종류·인원·대표·기술 등 graph.json 칸. undefined로 주면 그 칸을 비운다 */
export const patchNode = (m: ContentModel, id: string, patch: Partial<Omit<GraphNode, 'id'>>) =>
  mapNode(m, id, (n) => ({ ...n, ...patch }));

/** 첫 화면 주력 기술 (순서 그대로). 비우면 자동(많이 쓴 순) */
export const setMainStacks = (m: ContentModel, stacks: string[]): ContentModel => ({
  ...m,
  graph: { ...m.graph, stacks: stacks.length ? stacks : undefined },
});

export const patchPeriod = (m: ContentModel, id: string, patch: Partial<Period>) =>
  mapNode(m, id, (n) => ({ ...n, period: { ...n.period, ...patch } }));

export const setLink = (m: ContentModel, id: string, kind: LinkKind, url: string) =>
  mapNode(m, id, (n) => ({ ...n, links: { ...n.links, [kind]: url || undefined } }));

/** 링크 종류만 바꾼다 (데모 ↔ 바로가기). 주소는 그대로 */
export const moveLink = (m: ContentModel, id: string, from: LinkKind, to: LinkKind) =>
  mapNode(m, id, (n) => ({ ...n, links: { ...n.links, [from]: undefined, [to]: n.links?.[from] } }));

export function patchText(m: ContentModel, lang: Lang, id: string, patch: Partial<NodeText>): ContentModel {
  const current = m.texts[lang][id] ?? blankText();
  return { ...m, texts: { ...m.texts, [lang]: { ...m.texts[lang], [id]: { ...current, ...patch } } } };
}

/** 緣 메모는 하류(to) 글의 took에 */
export const setTook = (m: ContentModel, lang: Lang, to: string, from: string, memo: string) =>
  patchText(m, lang, to, { took: { ...m.texts[lang][to]?.took, [from]: memo } });
