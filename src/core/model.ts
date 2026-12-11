/**
 * 원본 데이터의 상수·타입. 라이브러리를 import하지 않는다 — 화면 번들에도 들어가니까.
 * 파일·API 값의 모양 검사(zod)는 schema.ts.
 */

import type { MediaKind } from './media.ts';

/** 사이트 이름 — 탭 제목·머리글에 쓴다. 배포 경로는 vite.config.ts `base` */
export const SITE_NAME = 'Serendipity';
/** 배포 주소 (끝 / 없이) — 링크 미리보기(og:url · og:image)는 전체 주소여야 해서 */
export const SITE_URL = 'https://jsbeep.github.io';

/** 화면 언어. 첫 번째가 기본 언어 — 다른 언어 글이 없으면 이걸로 대신 보여 준다 */
export const LANGS = ['ko', 'en'] as const;
export type Lang = (typeof LANGS)[number];
export const DEFAULT_LANG: Lang = LANGS[0];

/**
 * 노드 id = 글 파일 이름 = 주소(<base>/<id>).
 * 이력서 PDF에 박히므로 한 번 정하면 바꾸지 않는다. 제목은 자유.
 */
export const ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
/** 주소에서 따로 쓰는 이름이라 노드 id로 못 쓴다 */
export const RESERVED_IDS: readonly string[] = [...LANGS, 'editor', 'assets'];
/** 기간은 달 단위 */
export const MONTH_PATTERN = /^\d{4}-(?:0[1-9]|1[0-2])$/;

/** 화면에 이 순서로 보인다 */
/** 버튼 순서. service = 실제로 쓰라고 배포한 곳(바로가기), demo = 보여 주기용 — 에디터에선 한 칸에서 골라 넣는다 */
export const LINK_KINDS = ['service', 'demo', 'repo', 'paper', 'slides', 'video', 'devlog'] as const;
export type LinkKind = (typeof LINK_KINDS)[number];
export type Links = Partial<Record<LinkKind, string>>;
/**
 * 주소 대신 미디어 파일 이름(content/media/<id>/)도 받는 링크 → 그 파일 종류.
 * 영상 파일은 버튼이 아니라 크게 보기 안 재생기로 보인다 (주소면 버튼)
 */
export const FILE_LINKS = { paper: 'pdf', slides: 'pdf', video: 'video' } as const satisfies Partial<Record<LinkKind, MediaKind>>;

// ── content/graph.json: 번역 안 하는 사실 (에디터가 씀) ──

export type Period = {
  from: string;
  /** 없으면 흐르는 중 */
  to?: string;
};

/**
 * project: 프로젝트 (기본값)
 * activity: 교내활동·세미나·워크숍 등. 색이 다르고, 크게 보기가 없어서 주소도 없다 (hover·미리보기까지만)
 * region: 학교·연구실처럼 다른 노드를 품는 곳. 지도에선 노드가 아니라 땅(고을)으로 그린다.
 *         구역에서 나가는 緣 = 품은 것 (선으로 안 그림). 미리보기까지만
 */
export const NODE_KINDS = ['project', 'activity', 'region'] as const;
export type NodeKind = (typeof NODE_KINDS)[number];

export type GraphNode = {
  id: string;
  /** 없으면 project */
  kind?: NodeKind;
  period: Period;
  /** 에디터에서 정한 줄 위치. 없으면 자동 배치 */
  lane?: number;
  /** 인원. 1 = 개인. 없으면 안 적은 것 (화면에 안 보임) */
  team?: number;
  /** 대표작 — 크게 그린다 */
  featured?: boolean;
  /** 미완 — 끝내지 못했지만 이후 프로젝트에 영향을 준 것. 흐리게 그리고 미리보기까지만 */
  unfinished?: boolean;
  /** 내가 맡은 부분에서 쓴 핵심 기술 4–5개, 중요한 순서로 (팀 전체 기술이 아님) */
  stack?: string[];
  links?: Links;
  /** 대표 미디어 — content/media/<id>/의 그림·영상 파일 이름. 지도 미리보기 카드 맨 위에 뜬다 */
  cover?: string;
};

/** 크게 보기(와 주소)가 있는 노드: 끝낸 프로젝트만. 활동·구역·미완은 미리보기까지 */
export const hasFullView = (n: { kind?: NodeKind; unfinished?: boolean }): boolean =>
  (n.kind ?? 'project') === 'project' && !n.unfinished;

/** 본문이 화면에 보이는 노드: 끝낸 프로젝트 + 활동 (12-05). 활동은 주소 없는 모달에서, 본문이 있으면 한 단계 넓게 */
export const showsBody = (n: { kind?: NodeKind; unfinished?: boolean }): boolean =>
  hasFullView(n) || (n.kind === 'activity' && !n.unfinished);

/**
 * flow: 이어받음 (기본값). 하류가 상류에서 무언가를 가져왔다
 * spawn: 파생. 하류는 상류를 위해 만든 것 — 상류가 흐르는 중에 갈라져 나온다.
 *        하류 쪽에서 상류로 돌아오는 flow가 있으면 병합(샛강): 갈라졌다가 다시 합쳐진다.
 *        그래서 순환 검사는 flow끼리, spawn끼리 따로 한다
 */
export const EDGE_KINDS = ['flow', 'spawn'] as const;
export type EdgeKind = (typeof EDGE_KINDS)[number];

export type GraphEdge = {
  from: string;
  to: string;
  /** 없으면 flow */
  kind?: EdgeKind;
};
export type Graph = {
  /**
   * 첫 화면 '주력 기술' 카드 — 이 순서대로 (에디터에서 고름). 노드 stack에 적은 이름과 같게 (대소문자 무시).
   * 없으면 많이 쓴 순 상위 몇 개를 자동으로
   */
  stacks?: string[];
  nodes: GraphNode[];
  edges: GraphEdge[];
};

// ── content/text/<lang>/<id>.md: 번역하는 글 ──

export type NodeText = {
  title: string;
  /** 무엇인가 — 한 줄 */
  summary: string;
  /** 어떤 자리에서 — 수업·캡스톤·연구실 등. 활동이면 기관 */
  context: string;
  /** 내가 맡은 것 — 팀 프로젝트일 때 한 줄 */
  role: string;
  /** 緣 메모 — 상류 id → 그 상류에서 가져온 것 */
  took: Record<string, string>;
  /** frontmatter 아래 마크다운 */
  body: string;
};

export type Texts = Record<Lang, Record<string, NodeText>>;
/** 원본 전체. 에디터가 들고 있는 것도, 빌더가 받는 것도 이것 */
export type ContentModel = { graph: Graph; texts: Texts };

/** at: 'graph.json' · 'node:<id>' · 'edge:<from>→<to>' · 'text/<lang>' · 'text/<lang>/<id>.md' */
export type Issue = { level: 'error' | 'warn'; at: string; msg: string };

export const emptyGraph = (): Graph => ({ nodes: [], edges: [] });
export const emptyTexts = (): Texts =>
  Object.fromEntries(LANGS.map((lang) => [lang, {}])) as Texts;
