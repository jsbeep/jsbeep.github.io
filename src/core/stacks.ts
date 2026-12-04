import type { Period } from './model.ts';
import { compareText } from './month.ts';

type StackNode = { id: string; period: Period; stack: readonly string[] };

/** 흐르는 중이면 끝이 '지금' — 어떤 달보다 늦다 */
const ONGOING = '9999-99';
const endOf = (p: Period) => p.to ?? ONGOING;
/** 최근 것 먼저: 끝난 달(흐르는 중이 맨 앞) → 시작 달이 늦은 것 */
const byRecent = (a: Period, b: Period) => compareText(endOf(b), endOf(a)) || compareText(b.from, a.from);

export type StackUse = {
  /** 가장 최근 노드에 적힌 표기 */
  name: string;
  /** 쓴 노드 id — 최근 것부터 */
  nodes: string[];
  /** 처음 쓴 달 ~ 마지막으로 쓴 달. 지금도 쓰는 중(흐르는 노드)이면 to 없음 */
  period: Period;
};

/**
 * 기술마다 쓴 곳 — **많이 쓴 순**, 같으면 최근에 쓴 것 먼저, 그다음 이름 순.
 * 이름은 대소문자만 무시하고 합친다 (React Native ≠ React — 적은 그대로 센다).
 */
export function stackUsage(nodes: readonly StackNode[]): StackUse[] {
  const uses = new Map<string, { name: string; list: StackNode[] }>();
  for (const n of [...nodes].sort((a, b) => byRecent(a.period, b.period))) {
    for (const raw of new Set(n.stack.map((s) => s.trim()))) {
      if (!raw) continue;
      const key = raw.toLowerCase();
      const use = uses.get(key) ?? { name: raw, list: [] };
      if (!use.list.includes(n)) use.list.push(n);
      uses.set(key, use);
    }
  }
  const out = [...uses.values()].map(({ name, list }) => {
    const from = list.map((n) => n.period.from).reduce((a, b) => (a < b ? a : b));
    const last = endOf(list[0].period);
    return { name, nodes: list.map((n) => n.id), period: last === ONGOING ? { from } : { from, to: last } };
  });
  return out.sort(
    (a, b) =>
      b.nodes.length - a.nodes.length ||
      compareText(b.period.to ?? ONGOING, a.period.to ?? ONGOING) ||
      compareText(a.name.toLowerCase(), b.name.toLowerCase()),
  );
}

/**
 * 노드마다 **처음 나온 기술** — 시작 달 순으로 훑으며 앞에서 안 쓴 것만 남긴다 (대소문자 무시).
 * 지도에서 그 노드 옆에 '주운 아이템'처럼 붙인다. 처음 나온 게 없는 노드는 결과에 없다.
 * 같은 달이면 들어온 순서대로 (Site.nodes는 시작 달 → id 순).
 */
export function firstStacks(nodes: readonly StackNode[]): Map<string, string[]> {
  const seen = new Set<string>();
  const out = new Map<string, string[]>();
  const ordered = nodes.map((n, i) => ({ n, i })).sort((a, b) => compareText(a.n.period.from, b.n.period.from) || a.i - b.i);
  for (const { n } of ordered) {
    const fresh = n.stack.filter((name) => {
      const key = name.trim().toLowerCase();
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    if (fresh.length) out.set(n.id, fresh);
  }
  return out;
}

/**
 * 첫 화면 주력 기술: 고른 것(picked)이 있으면 **그 순서대로** 카드, 나머지는 많이 쓴 순.
 * 고른 이름 중 쓴 곳이 없는 것은 뺀다 (빌더가 경고). 고른 게 없으면 많이 쓴 순 앞에서 auto개.
 */
export function splitMainStacks(uses: readonly StackUse[], picked: readonly string[], auto: number): { top: StackUse[]; rest: StackUse[] } {
  if (!picked.length) return { top: uses.slice(0, auto), rest: uses.slice(auto) };
  const byKey = new Map(uses.map((u) => [u.name.toLowerCase(), u]));
  const top = [...new Set(picked.map((p) => p.trim().toLowerCase()))].flatMap((k) => byKey.get(k) ?? []);
  return { top, rest: uses.filter((u) => !top.includes(u)) };
}
