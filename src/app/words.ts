import type { Lang } from '../core/model';

/** 화면 어휘. 因·緣·果 같은 말을 바꿀 땐 여기만 */
const ko = {
  upstream: '因 · 흘러든 것',
  downstream: '果 · 흘러간 것',
  ongoing: '흐르는 중',
  expand: '크게 보기',
  shrink: '작게',
  close: '닫기',
  links: { demo: '데모', repo: '코드', paper: '논문', devlog: '작업기' },
  team: (n: number) => (n === 1 ? '개인' : `${n}인 팀`),
  unfinished: '미완',
  mapLabel: '프로젝트 지도 — 가로는 시간, 선은 緣',
  now: '지금',
  earlier: '이전으로',
  later: '최근으로',
  legend: {
    title: '지도표',
    featured: '대표작',
    project: '프로젝트',
    activity: '활동',
    unfinished: '미완',
    region: '구역',
    flow: '이어받음',
    spawn: '파생',
  },
  featuredLabel: '대표작',
  resume: '이력서 PDF',
  blog: '블로그',
  fallback: '',
  otherLang: 'EN',
  empty: '아직 노드가 없어요',
};
export type Words = typeof ko;

const en: Words = {
  upstream: '因 · Upstream',
  downstream: '果 · Downstream',
  ongoing: 'ongoing',
  expand: 'Expand',
  shrink: 'Shrink',
  close: 'Close',
  links: { demo: 'Demo', repo: 'Code', paper: 'Paper', devlog: 'Devlog' },
  team: (n: number) => (n === 1 ? 'Solo' : `Team of ${n}`),
  unfinished: 'Unfinished',
  mapLabel: 'Project map — time runs left to right, lines are 緣',
  now: 'now',
  earlier: 'Earlier',
  later: 'Later',
  legend: {
    title: 'Legend',
    featured: 'Featured',
    project: 'Project',
    activity: 'Activity',
    unfinished: 'Unfinished',
    region: 'Place',
    flow: 'Carried over',
    spawn: 'Spun off',
  },
  featuredLabel: 'Featured work',
  resume: 'Résumé (PDF)',
  blog: 'Blog',
  fallback: 'Not translated yet — showing the Korean original.',
  otherLang: '한',
  empty: 'No nodes yet',
};

export const WORDS: Record<Lang, Words> = { ko, en };
