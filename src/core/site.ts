import type { Depth } from './depth.ts';
import type { EdgeKind, Lang, Links, NodeKind, Period } from './model.ts';

/**
 * 화면이 받는 데이터 (빌더 결과). 화면은 이것만 안다 — md·graph.json 형식이 바뀌어도 여기만 지키면 됨.
 * 언어 대체(en 글 없으면 ko)는 빌더가 이미 해 둔다.
 */
export type Site = {
  /** 첫 화면 주력 기술 카드 — 고른 순서. 비었으면 화면이 많이 쓴 순으로 */
  stacks: string[];
  /** 시작 달 → id 순 */
  nodes: SiteNode[];
  edges: SiteEdge[];
};

export type SiteNode = {
  id: string;
  /** activity는 크게 보기·주소가 없다 */
  kind: NodeKind;
  period: Period;
  lane?: number;
  /** 1 = 개인. 없으면 안 보여 줌 */
  team?: number;
  featured: boolean;
  /** 글 깊이 — 기본 언어 본문으로 셈 (언어를 바꿔도 무게가 그대로). core/depth.ts */
  depth: Depth;
  /** 미완 — 크게 보기·주소가 없다 */
  unfinished: boolean;
  stack: string[];
  /** 주소만 (미디어 파일 이름은 빌드가 주소로 바꿔 둔다). 영상 파일은 여기 없고 video에 */
  links: Links;
  /** 크게 보기 안 재생기로 보일 영상 파일 주소 */
  video?: string;
  /** 대표 미디어 — 미리보기 카드 맨 위. 영상이면 정지 그림(poster)이 있을 수 있다 (media.ts posterName) */
  cover?: { url: string; kind: 'image' | 'video'; poster?: string };
  /** 因 — 흘러든 노드 id (시작 순) */
  upstream: string[];
  /** 果 — 흘러간 노드 id (시작 순) */
  downstream: string[];
  text: Record<Lang, SiteText>;
};

export type SiteText = {
  title: string;
  summary: string;
  context: string;
  role: string;
  /** 본문 마크다운을 빌드 때 HTML로 */
  html: string;
  /** 이 언어 글이 없어 기본 언어 글을 대신 보여 주는 중 */
  fallback: boolean;
};

export type SiteEdge = {
  from: string;
  to: string;
  /** flow = 이어받음, spawn = 파생 (하류는 상류를 위해 만든 것) */
  kind: EdgeKind;
  /** 緣 메모 — 하류가 상류에서 가져온 것 (파생이면 만든 까닭) */
  took: Record<Lang, string>;
};
