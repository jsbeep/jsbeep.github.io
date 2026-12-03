/** 緣 그래프 계산. 因/果는 저장하지 않고 엣지 방향으로 여기서 구한다 */

type Edge = { from: string; to: string };

/** 노드마다 상류(흘러든 곳 = 因)와 하류(흘러간 곳 = 果) */
export function neighbors(edges: readonly Edge[]) {
  const up = new Map<string, string[]>();
  const down = new Map<string, string[]>();
  for (const { from, to } of edges) {
    up.set(to, [...(up.get(to) ?? []), from]);
    down.set(from, [...(down.get(from) ?? []), to]);
  }
  return { up, down };
}

/** start에서 하류로 따라가면 goal에 닿는가 */
export function reaches(edges: readonly Edge[], start: string, goal: string): boolean {
  const { down } = neighbors(edges);
  const seen = new Set<string>();
  const stack = [start];
  while (stack.length) {
    const id = stack.pop()!;
    if (id === goal) return true;
    if (seen.has(id)) continue;
    seen.add(id);
    stack.push(...(down.get(id) ?? []));
  }
  return false;
}

/** from → to를 이어도 되는가: 자기 자신 · 이미 있음 · 순환이면 안 됨 */
export function canConnect(edges: readonly Edge[], from: string, to: string): boolean {
  if (from === to) return false;
  if (edges.some((e) => e.from === from && e.to === to)) return false;
  return !reaches(edges, to, from);
}

/** 순환 하나를 [a, b, …, a]로. 없으면 null */
export function findCycle(ids: readonly string[], edges: readonly Edge[]): string[] | null {
  const { down } = neighbors(edges);
  const state = new Map<string, 'visiting' | 'done'>();
  const path: string[] = [];

  const visit = (id: string): string[] | null => {
    state.set(id, 'visiting');
    path.push(id);
    for (const next of down.get(id) ?? []) {
      const s = state.get(next);
      if (s === 'visiting') return [...path.slice(path.indexOf(next)), next];
      if (!s) {
        const found = visit(next);
        if (found) return found;
      }
    }
    path.pop();
    state.set(id, 'done');
    return null;
  };

  for (const id of ids) {
    if (state.has(id)) continue;
    const found = visit(id);
    if (found) return found;
  }
  return null;
}
