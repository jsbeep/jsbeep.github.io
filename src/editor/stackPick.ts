import type { Period } from '../core/model';
import { stackUsage } from '../core/stacks';

/**
 * 노드 기술 칩 입력 (12-05) — 쉼표 글자 칸이 오타 나기 쉬워서, 이미 쓴 이름·아이콘 있는 이름에서 골라 넣는다.
 * 대소문자만 다르게 치면 있던 표기로 맞춘다 ("react" → React). 정말 새 기술이면 친 그대로.
 */

export type PoolItem = { name: string; /** 쓴 노드 수 (아이콘만 있고 안 쓴 이름은 0) */ count: number };

const key = (s: string) => s.trim().toLowerCase();
/** 비교용 — 공백·점·하이픈·괄호를 빼서 "nodejs"로도 Node.js를 찾게 */
const loose = (s: string) => key(s).replace(/[\s.\-_()/]/g, '');

/** 고를 수 있는 이름 — 노드에 쓴 것(많이 쓴 순) 다음 아이콘만 있는 것(이름 순) */
export function stackPool(nodes: readonly { id: string; period: Period; stack?: readonly string[] }[], known: readonly string[]): PoolItem[] {
  const used = stackUsage(nodes.map((n) => ({ ...n, stack: n.stack ?? [] })));
  const seen = new Set(used.map((u) => key(u.name)));
  const rest = known.filter((k) => !seen.has(key(k))).sort((a, b) => a.localeCompare(b));
  return [...used.map((u) => ({ name: u.name, count: u.nodes.length })), ...rest.map((name) => ({ name, count: 0 }))];
}

/** 있던 표기로 (대소문자만 다르면). 없으면 친 그대로 (앞뒤 공백만 뺌) */
export function canonicalStack(pool: readonly PoolItem[], raw: string): string {
  return pool.find((p) => key(p.name) === key(raw))?.name ?? raw.trim();
}

/**
 * 후보 — 이미 넣은 건 뺀다. 빈 칸이면 많이 쓴 것부터.
 * 친 게 있으면 똑같은 것 → 앞이 맞는 것 → 단어 앞이 맞는 것 → 어디든 들어 있는 것, 같으면 많이 쓴 순.
 */
export function suggestStacks(pool: readonly PoolItem[], query: string, taken: readonly string[], limit = 8): PoolItem[] {
  const takenKeys = new Set(taken.map(key));
  const free = pool.filter((p) => !takenKeys.has(key(p.name)));
  const q = loose(query);
  if (!q) return free.filter((p) => p.count > 0).slice(0, limit);
  const rank = (p: PoolItem) => {
    const name = loose(p.name);
    if (name === q) return 0;
    if (name.startsWith(q)) return 1;
    if (key(p.name).split(/[\s.\-_()/]+/).some((w) => w.startsWith(key(query)))) return 2;
    return name.includes(q) ? 3 : -1;
  };
  return free
    .map((p) => ({ p, r: rank(p) }))
    .filter(({ r }) => r >= 0)
    .sort((a, b) => a.r - b.r || b.p.count - a.p.count)
    .slice(0, limit)
    .map(({ p }) => p);
}

/** 끝에 더한다 — 이미 있으면(대소문자 무시) 그대로 */
export function addStack(list: readonly string[], name: string): string[] {
  const n = name.trim();
  return !n || list.some((s) => key(s) === key(n)) ? [...list] : [...list, n];
}

/** i번째를 바꾼다. 비우면 지우고, 다른 칩과 같아지면 그 칩만 남긴다 */
export function replaceStack(list: readonly string[], i: number, name: string): string[] {
  const n = name.trim();
  if (!n || list.some((s, j) => j !== i && key(s) === key(n))) return list.filter((_, j) => j !== i);
  return list.map((s, j) => (j === i ? n : s));
}

/** from 칩을 to 자리로 */
export function moveStack(list: readonly string[], from: number, to: number): string[] {
  const out = [...list];
  const [it] = out.splice(from, 1);
  out.splice(to, 0, it);
  return out;
}
