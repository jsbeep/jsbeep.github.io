import type { MediaIndex } from './media.ts';
import type { ContentModel, Issue } from './model.ts';

/** 개발 서버 전용 API — 에디터(브라우저)와 플러그인(Node)이 같이 보는 계약 */
export const CONTENT_API = '/__content';

/**
 * 미디어 (개발 서버 전용). `${MEDIA_API}/<id>/<파일>`
 *   GET   파일 (개발 중 화면·에디터가 보는 주소. 배포 빌드에선 <base>assets/media/<id>/<파일>)
 *   POST  새로 올리기 — 같은 이름이 있으면 -2를 붙인다 (내용까지 같으면 그 파일을 그대로 씀)
 *   PUT   있는 파일 교체 (확장자가 같아야)
 *   DELETE 지우기 — 디스크의 content/가 쓰는 파일(본문·링크·대표)이면 409. 되돌릴 수 없다
 * 본문은 파일 그대로. 영상은 서버가 ffmpeg로 줄여서 mp4로 저장한다
 */
export const MEDIA_API = '/__media';

/** POST·PUT 응답 */
export type MediaSaveResult = { name: string; media: MediaIndex };

/** DELETE 응답 */
export type MediaDeleteResult = { media: MediaIndex };

/** GET */
export type LoadResult = {
  model: ContentModel;
  /** 파일을 읽다 생긴 문제 (build() 검사와 별개) */
  problems: Issue[];
  /** content/ 내용 지문 — 저장할 때 '그새 바깥에서 바뀌었나' 확인 */
  version: string;
  /** graph.json을 못 읽었으면 false → 저장 막음 (빈 그래프로 덮어쓰기 방지) */
  readable: boolean;
  /** content/media/ 목록 (지문엔 안 들어간다 — 미디어는 따로 올리고 모델과 안 부딪힘) */
  media: MediaIndex;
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

/** 임시: 에디터 '손 다 봄' id 목록 (docs/polished.json). GET 목록 · PUT 목록 통째로 */
export const POLISHED_API = '/__polished';
