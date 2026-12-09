import { layoutMap, type Layout } from '../../core/layout';
import type { Lang } from '../../core/model';
import type { Site } from '../../core/site';
import { firstStacks } from '../../core/stacks';
import { CHIP_SIZE, chipLabel, chipLabelIn, chipWeight, chipWidth } from './NodeChip';
import { stackRowWidth } from './StackChip';

/**
 * 지도 배치 + 그리는 칩 — 배포 지도(RiverMap)와 에디터 캔버스가 **같은 것**을 쓴다.
 * 에디터에서 끌어 정한 줄이 배포 화면에서도 그 자리이게 (12-04: 에디터 캔버스를 지도 배치로 갈아엎음).
 */

/** 줄 간격 — 기술 칩을 그릴 땐 칩 아래 한 줄만큼 더. 줄끼리 세로로 너무 붙어서 48·60 → 60·76 (12-04 다듬기) */
export const ROW_H = { plain: 60, withStacks: 76 };
/** 구역 땅이 품은 줄 위아래로 나가는 폭 — 안쪽 구역은 작게, 한 겹 바깥마다 더 */
export const LAND_PAD = { top: 36, topStep: 26, bottom: { plain: 28, withStacks: 40 }, bottomStep: 18 };

export type MapLayout = {
  layout: Layout;
  /** 노드마다 처음 쓴 기술 (칩 아래). 기술 칩을 끄면 빈 것 */
  stacks: Map<string, string[]>;
  /** 그리는 칩: 이름(기간이 넉넉하면 더 길게)과 폭 — 칩과 緣 마스크가 같이 쓴다 */
  drawn: Map<string, { label: string; width: number }>;
  rowH: number;
  padBottom: number;
};

export function mapLayout(shown: Pick<Site, 'nodes' | 'edges'>, lang: Lang, withStacks: boolean, now: string): MapLayout {
  const byId = new Map(shown.nodes.map((n) => [n.id, n]));
  /** 흐르는 중 (끝 달이 없음) — 칩 오른쪽 끝을 열어 둔다 */
  const ongoing = (id: string) => byId.get(id)?.period.to === undefined;
  const title = (id: string) => byId.get(id)?.text[lang].title ?? id;
  /** 무게별 글자 크기 (deep은 크게) — 칩 폭이 이걸로 정해진다 */
  const font = (id: string) => {
    const n = byId.get(id);
    return CHIP_SIZE[n ? chipWeight(n) : 'brief'].fontSize;
  };
  /** 지금 보이는 노드 기준 (활동을 꺼도 프로젝트끼리 다시 센다) */
  const stacks = withStacks ? firstStacks(shown.nodes) : new Map<string, string[]>();
  const layout = layoutMap(shown, {
    now,
    // 지금 해 다음 해까지 축을 그린다 (12-04: 2026 끝에서 끊겨 보여서 2027도)
    yearsAfter: 1,
    extent: (id) => Math.max(chipWidth(chipLabel(title(id)), 0, ongoing(id), font(id)), stackRowWidth(stacks.get(id) ?? [])) + 4,
  });
  const drawn = new Map(
    layout.nodes.map((p) => {
      const label = chipLabelIn(title(p.id), p.xEnd - p.x, font(p.id));
      return [p.id, { label, width: chipWidth(label, p.xEnd - p.x, ongoing(p.id), font(p.id)) }];
    }),
  );
  return {
    layout,
    stacks,
    drawn,
    rowH: withStacks ? ROW_H.withStacks : ROW_H.plain,
    padBottom: withStacks ? LAND_PAD.bottom.withStacks : LAND_PAD.bottom.plain,
  };
}

/** 구역 땅 상자 (그리는 좌표). X·Y = 지도 x · 줄 → 화면 좌표. 바깥 구역부터 */
export function landBoxes({ layout, padBottom }: MapLayout, X: (x: number) => number, Y: (lane: number) => number) {
  const maxDepth = Math.max(0, ...layout.regions.map((r) => r.depth));
  return layout.regions.map((r) => {
    const k = maxDepth - r.depth;
    const pad = { top: LAND_PAD.top + k * LAND_PAD.topStep, bottom: padBottom + k * LAND_PAD.bottomStep };
    return {
      id: r.id,
      x: X(r.x) - 10,
      y: Y(r.laneTop) - pad.top,
      w: X(r.xEnd) - X(r.x) + 20,
      h: Y(r.laneBottom) - Y(r.laneTop) + pad.top + pad.bottom,
      inner: r.depth >= 2,
    };
  });
}
