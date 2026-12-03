import { MONTH_PATTERN, type GraphNode, type Period } from '../core/model';
import { monthIndex } from '../core/month';

/** 에디터 캔버스 치수. 가로 = 시간 (시작 달로 고정), 세로 = 줄 */
export const MONTH_W = 44;
export const ROW_H = 72;
export const NODE_MIN_W = 150;

export type Axis = {
  x(month: string): number;
  /** 기간만큼 길게, 짧아도 최소 폭 */
  width(period: Period): number;
  years: number[];
  nowX: number;
  /** 줄 배정 때 노드 하나가 차지한다고 볼 최소 달 수 */
  minSpan: number;
};

export function makeAxis(nodes: readonly GraphNode[], now: string): Axis {
  const valid = (m: string | undefined): m is string => !!m && MONTH_PATTERN.test(m);
  const nowIndex = monthIndex(now);
  const first = Math.min(nowIndex, ...nodes.map((n) => n.period.from).filter(valid).map(monthIndex));
  const origin = first - (first % 12); // 가장 이른 해의 1월
  const index = (m: string) => (valid(m) ? monthIndex(m) : origin); // 형식이 틀린 달은 맨 앞에

  const firstYear = origin / 12;
  const lastYear = Math.floor(nowIndex / 12) + 1;
  return {
    x: (m) => (index(m) - origin) * MONTH_W,
    width: (p) => {
      const end = valid(p.to) ? monthIndex(p.to) : nowIndex;
      return Math.max(NODE_MIN_W, (end - index(p.from) + 1) * MONTH_W);
    },
    years: Array.from({ length: lastYear - firstYear + 1 }, (_, i) => firstYear + i),
    nowX: (nowIndex - origin) * MONTH_W,
    minSpan: Math.ceil(NODE_MIN_W / MONTH_W),
  };
}
