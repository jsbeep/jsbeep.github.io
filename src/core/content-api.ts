import type { ContentModel, Issue } from './model.ts';

/** 개발 서버 전용 API — 에디터(브라우저)와 플러그인(Node)이 같이 보는 계약 */
export const CONTENT_API = '/__content';

/** GET */
export type LoadResult = {
  model: ContentModel;
  /** 파일을 읽다 생긴 문제 (build() 검사와 별개) */
  problems: Issue[];
  /** content/ 내용 지문 — 저장할 때 '그새 바깥에서 바뀌었나' 확인 */
  version: string;
  /** graph.json을 못 읽었으면 false → 저장 막음 (빈 그래프로 덮어쓰기 방지) */
  readable: boolean;
};

/** PUT 요청 */
export type SaveRequest = { base: string; model: ContentModel };

/** PUT 응답 */
export type SaveResult = {
  version: string;
  written: string[];
  /** 못 읽은(깨진) 파일이라 덮어쓰지 않은 것 */
  skipped: string[];
};

export type ApiError = { message: string };
