import type { Site } from './site.ts';

/**
 * 계보 — id의 앞(상류 전부) · 뒤(하류 전부) + 자기. 구역이면 품은 것 전부.
 * 구역에서 나가는 緣(= 품은 것)은 구역이 아닌 노드의 계보에 안 넣는다 (대학 하나로 거의 다 이어져 버려서).
 * PC 지도(올리기 · 고르기)와 폰 지도(점 누르기)가 같이 쓴다
 */
export function lineage(site: Pick<Site, 'nodes' | 'edges'>, id: string): Set<string> {
  const node = site.nodes.find((n) => n.id === id);
  const regions = new Set(site.nodes.filter((n) => n.kind === 'region').map((n) => n.id));
  const edges = site.edges.filter((e) => (node?.kind === 'region' ? true : !regions.has(e.from)));
  const walk = (dir: 'up' | 'down', onlyFromRegion: boolean) => {
    const seen = new Set<string>();
    const stack = [id];
    while (stack.length) {
      const cur = stack.pop()!;
      for (const e of edges) {
        if (onlyFromRegion && !regions.has(e.from)) continue;
        const next = dir === 'down' ? (e.from === cur ? e.to : null) : e.to === cur ? e.from : null;
        if (next && !seen.has(next)) {
          seen.add(next);
          stack.push(next);
        }
      }
    }
    return seen;
  };
  if (node?.kind === 'region') return new Set([id, ...walk('down', true)]);
  return new Set([id, ...walk('up', false), ...walk('down', false)]);
}
