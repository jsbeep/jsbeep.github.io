import type { Period } from './model.ts';
import { compareText } from './month.ts';

type StackNode = { id: string; period: Period; stack: readonly string[] };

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
