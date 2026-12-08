import type { Lang } from '../core/model';

/** 화면 어휘. 화면 말을 바꿀 땐 여기만 */
const ko = {
  upstream: '흘러든 것',
  downstream: '흘러간 것',
  ongoing: '현재',
  expand: '크게 보기',
  close: '닫기',
  links: { service: '바로가기', demo: '데모', repo: 'GitHub', paper: '논문', slides: '발표 자료', video: '영상', devlog: '작업기' },
  team: (n: number) => (n === 1 ? '개인' : `${n}인 팀`),
  /** 노드 종류 (미리보기·크게보기 맨 위, 범례) */
  kinds: { featured: '대표', project: '프로젝트', activity: '활동', unfinished: '미완', region: '구역' },
  mapTitle: '지도',
  mapHint: '가로는 시간 (일이 몰린 때는 넓게) · 칩은 기간 · 선은 이어받은 것',
  mapLabel: '프로젝트 지도 — 가로는 시간(일이 몰린 때는 넓게), 칩은 기간, 선은 이어받은 것',
  /** 폰 지도 (세로 git graph) */
  mapHintPhone: '위가 최근 · 왼쪽 점을 누르면 흘러든 것',
  mapLabelPhone: '프로젝트 지도 — 위가 최근, 선은 이어받은 것',
  /** 폰 지도: 왼쪽 점(거터)을 누르면 그 줄 아래에 흘러든 것 */
  trace: {
    open: (title: string) => `${title} — 흘러든 것 펼치기`,
    /** 흘러든 것이 없는 줄 — 누르면 계보만 */
    focus: (title: string) => `${title} — 이어진 것 보기`,
  },
  now: '지금',
  earlier: '이전으로',
  later: '최근으로',
  /** 지도 오른쪽 보기 패널 (겸 범례) */
  filter: {
    title: '보기',
    project: '프로젝트',
    activity: '활동',
    stack: '처음 쓴 기술',
    /** 위쪽 자에 꽂힌 그때의 큰 사건 (AI·우주·과학·제품) */
    world: '세상 일',
    flow: '이어받음',
    spawn: '파생',
    /** 칩이 이름보다 짧은 기간일 때 칩 안의 옅은 막대 */
    period: '실제 기간',
    /** 오른쪽 끝이 열린 칩 */
    ongoing: '현재',
    /** 접힌 보기 패널의 점 (읽어 주는 말) */
    someOff: '꺼 둔 것 있음',
  },
  /** 미리보기 아래 안내 */
  clickToOpen: '눌러서 크게 보기',
  /** 첫 화면 주력 기술 (대표 아래) */
  stacks: { title: '주력 기술', used: (n: number) => `${n}건`, recent: '최근', others: '그 밖에' },
  toMap: '지도 보기',
  featuredLabel: '대표',
  resume: '이력서 PDF',
  blog: '블로그',
  /** 바로가기 링크 (화면엔 아이콘만, 읽어 주는 말) */
  newTab: '새 탭에서 열림',
  /** 이메일 버튼 → 복사 + 토스트 */
  copyEmail: '이메일 주소 복사',
  copied: '이메일 주소를 복사했어요',
  copyFailed: '복사하지 못했어요 — 직접 선택해서 복사해 주세요',
  fallback: '',
  otherLang: 'EN',
  empty: '아직 노드가 없어요',
};
export type Words = typeof ko;

const en: Words = {
  upstream: 'Came from',
  downstream: 'Led to',
  ongoing: 'Present',
  expand: 'Expand',
  close: 'Close',
  links: { service: 'Live', demo: 'Demo', repo: 'GitHub', paper: 'Paper', slides: 'Slides', video: 'Video', devlog: 'Dev Log' },
  team: (n: number) => (n === 1 ? 'Solo' : `Team of ${n}`),
  kinds: { featured: 'Featured', project: 'Project', activity: 'Activity', unfinished: 'Unfinished', region: 'Place' },
  mapTitle: 'Map',
  mapHint: 'Time runs left to right (busy months get more room) · chips span the duration · lines show what carried over',
  mapLabel: 'Project map — time runs left to right (busy months get more room), chips span the duration, lines show what carried over',
  mapHintPhone: 'Newest on top · tap a dot on the left to see what it came from',
  mapLabelPhone: 'Project map — newest on top, lines show what carried over',
  trace: {
    open: (title: string) => `${title} — show what it came from`,
    focus: (title: string) => `${title} — show what it connects to`,
  },
  now: 'now',
  earlier: 'Earlier',
  later: 'Later',
  filter: {
    title: 'Show',
    project: 'Projects',
    activity: 'Activities',
    stack: 'First-used tech',
    world: 'World events',
    flow: 'Carried over',
    spawn: 'Spun off',
    period: 'Actual duration',
    ongoing: 'Present',
    someOff: 'Some hidden',
  },
  clickToOpen: 'Click to open',
  stacks: { title: 'Main stack', used: (n: number) => `used in ${n}`, recent: 'Latest:', others: 'Also' },
  toMap: 'See the map',
  featuredLabel: 'Featured',
  resume: 'Resume (PDF)',
  blog: 'Blog',
  newTab: 'opens in a new tab',
  copyEmail: 'Copy email address',
  copied: 'Email address copied',
  copyFailed: "Couldn't copy — please select it manually",
  fallback: 'Not translated yet — showing the Korean original.',
  otherLang: '한',
  empty: 'No nodes yet',
};

export const WORDS: Record<Lang, Words> = { ko, en };
