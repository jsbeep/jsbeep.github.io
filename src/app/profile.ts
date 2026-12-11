import type { Lang } from '../core/model';

/**
 * 머리글에 쓰는 사람 정보 — **임시 값** (12-04, 이력서.html 머리말에서 옮김).
 * 사이트 이름(SITE_NAME)이 정해질 때까지 좌상단에는 사이트 이름 대신 사람 이름을 둔다.
 */
export const PROFILE = {
  name: { ko: '장승빈', en: 'Jang SeungBin' } satisfies Record<Lang, string>, // TODO: 영문 표기
  headline: {
    ko: '데이터의 구조와 흐름을 타입으로 설계하는 TypeScript 프론트엔드 개발자입니다.',
    en: 'Designing resilient data structures and UI flows in TypeScript.',
  } satisfies Record<Lang, string>,
  /** 배포 경로(base) 기준. public/resume.pdf에 파일을 두면 열린다 — TODO: 아직 파일 없음 */
  resume: 'resume.pdf',
  github: 'https://github.com/jsbeep',
  blog: 'https://jsbeep.github.io/Dumpster/',
  email: 'jsb031597@gmail.com',
};
