import type { Layout } from './layout.ts';
import { LANGS, MONTH_PATTERN, type Lang } from './model.ts';

/**
 * 세상 일 — 지도 위쪽 자에 꽂는 핀 (AI·우주·과학·제품의 큰 사건). 내 작업이 아니라 그때의 배경.
 * 데이터 = content/world.json (사람이 고른 것. 후보·고르기는 docs/ 연표 CSV)
 */
export type WorldText = { field: string; title: string; why: string; note?: string };
export type WorldEvent = {
  id: string;
  /** YYYY-MM */
  month: string;
  /** 큰 사건 = 긴 핀 */
  big?: boolean;
  text: Record<Lang, WorldText>;
};
export type WorldFile = { events: WorldEvent[] };

/** 핀 하나 = 가까이 몰린 사건들 (보통 하나) */
export type WorldPin = { key: string; x: number; big: boolean; events: WorldEvent[] };

/** 이 폭(px)보다 가까운 핀은 하나로 묶는다 — 빈 달은 6px라 내 노드가 없는 해엔 사건이 붙어 버린다 */
export const PIN_MERGE = 12;

/** 파일 검사 — 깨진 줄은 빼고 이유를 돌려준다 (지도는 그래도 뜬다) */
export function readWorld(raw: unknown): { events: WorldEvent[]; problems: string[] } {
  const problems: string[] = [];
  const list = (raw as WorldFile | undefined)?.events;
  if (!Array.isArray(list)) return { events: [], problems: ['world.json: events 배열이 없음'] };
  const events = list.filter((e, i) => {
    const bad =
      typeof e?.id !== 'string'
        ? 'id'
        : typeof e.month !== 'string' || !MONTH_PATTERN.test(e.month)
          ? 'month'
          : LANGS.find((l) => typeof e.text?.[l]?.title !== 'string' || typeof e.text[l].why !== 'string');
    if (bad) problems.push(`world.json [${i}] ${e?.id ?? ''}: ${bad}`);
    return !bad;
  });
  return { events, problems };
}

/**
 * 사건 → 핀. x = 그 달 칸의 가운데 (지도 축과 같은 달 폭). 축 밖의 사건은 뺀다.
 * 가까운 것끼리 묶은 핀의 x는 묶인 것들의 가운데, 하나라도 크면 긴 핀
 */
export function placeWorld(events: readonly WorldEvent[], layout: Pick<Layout, 'months' | 'years' | 'width'>): WorldPin[] {
  const first = (layout.years[0]?.year ?? 0) * 12;
  const placed = events
    .flatMap((e) => {
      const [y, m] = e.month.split('-').map(Number);
      const i = y * 12 + (m - 1) - first;
      if (i < 0 || i >= layout.months.length) return [];
      const left = layout.months[i];
      const right = layout.months[i + 1] ?? layout.width;
      return [{ e, x: (left + right) / 2 }];
    })
    .sort((a, b) => a.x - b.x || (a.e.id < b.e.id ? -1 : 1));

  const groups: { xs: number[]; events: WorldEvent[] }[] = [];
  for (const { e, x } of placed) {
    const last = groups.at(-1);
    if (last && x - last.xs.at(-1)! < PIN_MERGE) {
      last.xs.push(x);
      last.events.push(e);
    } else groups.push({ xs: [x], events: [e] });
  }
  return groups.map((g) => ({
    key: g.events.map((e) => e.id).join('+'),
    x: (g.xs[0] + g.xs.at(-1)!) / 2,
    big: g.events.some((e) => e.big),
    events: g.events,
  }));
}
