import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type FocusEvent, type KeyboardEvent, type MouseEvent } from 'react';
import { layoutMap, type PlacedEdge } from '../../core/layout';
import type { Lang } from '../../core/model';
import { currentMonth } from '../../core/month';
import type { Site } from '../../core/site';
import { firstStacks } from '../../core/stacks';
import type { Words } from '../words';
import { EdgeTip } from './EdgeTip';
import { HoverPreview } from './HoverPreview';
import { ALL_ON, MapFilter, applyFilter, type MapFilterState } from './MapFilter';
import { CHIP, NodeChip, chipKind, chipLabel, chipLabelIn, chipWidth } from './NodeChip';
import { STACK, STACK_ROW_BELOW, STACK_ROW_Y, StackRow, stackRowWidth } from './StackChip';
import { textWidth } from './text';
import { EDGE_HINT_ATTR, edgeZoneWidth, useEdgeScroll, useSize, type EdgeZone } from './useEdgeScroll';
import { MapScrollbar } from './MapScrollbar';
import { useGrabScroll } from './useGrabScroll';

/**
 * 지도. 평면 위에 두께 있는 칩(노드)이 놓인 2.5D. 배치는 core/layout.ts가 하고 여기선 그리기만 한다.
 * 부모(지도 카드) 안을 꽉 채우는 가로 스크롤 영역이고, 보기 패널은 그 위 오른쪽에 떠 있다.
 * 옮기기: 마우스로 잡아 끌기(useGrabScroll) · 양끝에 두기(useEdgeScroll) · 아래 막대(MapScrollbar, 브라우저 막대 대신) · 휠·터치.
 * 세로로 넘치지 않게 그려서, 지도 위에서 휠을 굴려도 페이지가 위아래로 움직인다.
 *
 * 노드 = 기간만큼 늘어난 칩 (NodeChip). 그 노드에서 처음 쓴 기술은 칩 아래 작은 칩 (StackChip).
 * 緣 = 칩 밑으로 지나가는 선. 이어받음은 실선, 파생은 점선, 멀리 가는 갈래는 옅게.
 *       선에 올리면 그 緣만 진하게 + 메모(가져온 것) 말풍선 (EdgeTip). 선보다 넓은 투명 선이 마우스를 받는다.
 *
 * 노드를 보는 두 단계:
 *   hover   → 미리보기 (HoverPreview, 마우스를 따라다니는 카드) + 앞뒤 계보 칩이 살짝 떠오르고(lift) 그 緣이 진하게.
 *             나머지는 안 흐려진다 — 칩을 오갈 때마다 지도 전체가 깜빡여서 (12-04)
 *   클릭    → 크게보기 (App → LargeView 모달)
 * 구역 = 땅(배경) + 이름표(손잡이). Figma 프레임처럼 반응을 둘로 나눈다:
 *   땅 안 (칩 위여도)  → 그 땅 테두리만 옅게 + 이름 진하게 (겹치면 안쪽 땅). 흐리게·미리보기·클릭 없음
 *   이름표             → 미리보기 + 품은 것만 진하게 + 진한 테두리, 누르면 구역 크게보기
 *   이름표는 땅에서 지금 보이는 부분의 가운데에 붙어 다닌다 (넓은 땅도 이름이 화면 안에)
 * 모달로 연 노드(selected)는 지도 뒤에서도 보이게 가로 스크롤을 그쪽으로 옮겨 둔다.
 */

/** 줄 간격 — 기술 칩을 그릴 땐 칩 아래 한 줄만큼 더. 줄끼리 세로로 너무 붙어서 48·60 → 60·76 (12-04 다듬기) */
const ROW_H = { plain: 60, withStacks: 76 };
/** 오른쪽 위 보기 패널이 가리는 폭 — 고른 칩을 이 왼쪽 가운데로 데려온다 */
const FILTER_W = 220;
/** 지도 양끝 여백. 오른쪽 = 보기 패널 자리 + '지금' 뒤로 숨 쉴 자리 (끝까지 가도 안 답답하게) */
const MARGIN = { left: 56, right: FILTER_W + 180 };
/**
 * 양끝에서 이 범위 안에 마우스를 두면 그쪽으로 흐른다 (PC 마우스만 — 터치는 밀어서).
 * 지도 폭의 15%, 단 96~240px (사용자 값 — 지도 옆 바깥도 흐르게 된 뒤 30%·380 → 20%·280 → 15%·240으로 줄임): 1440px 화면 ≈ 205px, 1600px부터 240px, 좁은 창은 96px까지만 준다.
 * 지도 옆 바깥(페이지 여백)도 지도 높이 안이면 끝에 있는 셈 — 가장 빠르게 (useEdgeScroll)
 */
const EDGE_ZONE: EdgeZone = { ratio: 0.15, min: 96, max: 240 };
/** 바래는 띠 폭 — 범위가 넓어도 지도를 너무 가리지 않게 이 이상은 안 넓힌다 */
const EDGE_FADE = 150;
/** 위쪽 자(연도·달 눈금) */
const RULER_Y = 40;
/** 첫 줄 위 최소 여백 (자 + 구역 땅 위쪽 패딩·이름) · 마지막 줄 아래 최소 여백 */
const TOP_MIN = RULER_Y + 84;
const BOTTOM_MIN = 76;
/** 구역 땅이 품은 줄 위아래로 나가는 폭 — 안쪽 구역은 작게, 한 겹 바깥마다 더 */
const LAND_PAD = { top: 36, topStep: 26, bottom: { plain: 28, withStacks: 40 }, bottomStep: 18 };
/**
 * 흐리게: 대표작 계보 밖 칩 · 緣 (처음 화면부터 늘 같다). 올리거나 고르면 그 계보만 진하게 되돌리고 나머지는 그대로.
 * ~~올렸을 때 계보 밖을 0.2로 더 흐리기~~는 칩을 오갈 때마다 지도 전체가 깜빡여서 뺐다 (12-04, 대신 계보 칩이 떠오른다)
 */
const DIM = 0.45;
const EDGE_OFF = 0.35;
/** 구역 땅·이름표: 올린(고른) 구역이 아니면 이만큼 */
const LAND_DIM = 0.5;
/**
 * 구역 이름표(알약): 글자 크기 · 좌우 여백 · 높이 · 땅 위쪽 끝에서 가운데까지 · 땅 끝에서 비울 폭.
 * inset = 보이는 부분을 셀 때 지도 양끝에서 빼는 폭 (왼쪽 = 가장자리 화살표, 오른쪽 = 보기 패널)
 */
const LAND_TAG = { font: 11, padX: 9, height: 18, cy: 12, margin: 12, inset: { left: 56, right: FILTER_W } };

type Props = {
  site: Site;
  lang: Lang;
  words: Words;
  /** 모달로 연 노드 */
  selected?: string;
  onSelect(id: string): void;
};

export function RiverMap({ site, lang, words, selected, onSelect }: Props) {
  const now = currentMonth();
  const [filter, setFilter] = useState<MapFilterState>(ALL_ON);
  const shown = useMemo(() => applyFilter(site, filter), [site, filter]);
  const byId = useMemo(() => new Map(shown.nodes.map((n) => [n.id, n])), [shown]);
  /** 흐르는 중 (끝 달이 없음) — 칩 오른쪽 끝을 열어 둔다 */
  const ongoing = (id: string) => byId.get(id)?.period.to === undefined;
  const labels = useMemo(() => new Map(shown.nodes.map((n) => [n.id, chipLabel(n.text[lang].title)])), [shown, lang]);
  /** 노드마다 처음 쓴 기술 — 지금 보이는 노드 기준 (활동을 꺼도 프로젝트끼리 다시 센다) */
  const stacks = useMemo(() => (filter.stack ? firstStacks(shown.nodes) : new Map<string, string[]>()), [shown, filter.stack]);
  const layout = useMemo(
    () =>
      layoutMap(shown, {
        now,
        extent: (id) => Math.max(chipWidth(labels.get(id) ?? id, 0, ongoing(id)), stackRowWidth(stacks.get(id) ?? [])) + 4,
      }),
    [shown, labels, stacks, now],
  );
  /** 그리는 칩: 이름(기간이 넉넉하면 더 길게)과 폭 — 칩과 緣 마스크가 같이 쓴다 */
  const drawn = useMemo(
    () =>
      new Map(
        layout.nodes.map((p) => {
          const label = chipLabelIn(byId.get(p.id)?.text[lang].title ?? p.id, p.xEnd - p.x);
          return [p.id, { label, width: chipWidth(label, p.xEnd - p.x, ongoing(p.id)) }];
        }),
      ),
    [layout, byId, lang],
  );
  const counts = useMemo(
    () => ({
      project: site.nodes.filter((n) => n.kind === 'project').length,
      activity: site.nodes.filter((n) => n.kind === 'activity').length,
      stack: [...firstStacks(shown.nodes).values()].flat().length,
    }),
    [site, shown],
  );

  const scroller = useRef<HTMLDivElement>(null);
  const chipMaskId = useId();
  const view = useSize(scroller);
  const edge = useEdgeScroll(scroller, { zone: EDGE_ZONE });
  /** 잡아 끄는 중 — 칩이 마우스 밑을 지나갈 뿐이니 미리보기를 안 띄운다 */
  const grab = useGrabScroll(scroller);
  const fade = Math.min(EDGE_FADE, edgeZoneWidth(view.width, EDGE_ZONE));
  /** 한 화면만큼(의 6할) 그쪽으로 — 가장자리 표시를 누르거나 키보드로 */
  const page = (dir: -1 | 1) => scroller.current?.scrollBy({ left: dir * scroller.current.clientWidth * 0.6, behavior: 'smooth' });

  const rowH = filter.stack ? ROW_H.withStacks : ROW_H.plain;
  const padBottom = filter.stack ? LAND_PAD.bottom.withStacks : LAND_PAD.bottom.plain;
  const natural = TOP_MIN + (layout.laneBottom - layout.laneTop) * rowH + BOTTOM_MIN;
  /** 화면이 더 높으면 줄들을 세로 가운데로 */
  const top = TOP_MIN + Math.max(0, (view.height - natural) / 2);
  const X = (x: number) => MARGIN.left + x;
  const Y = (lane: number) => top + (lane - layout.laneTop) * rowH;
  const width = MARGIN.left + layout.width + MARGIN.right;
  const height = Math.max(view.height, natural);
  const maxDepth = Math.max(0, ...layout.regions.map((r) => r.depth));

  /**
   * 가로 위치는 비율로 기억해 둔다 — 보기를 바꿔 지도 폭이 달라져도 보던 때 근처에 머물게.
   * 처음엔 1 = 오른쪽 끝(최근)
   */
  const ratio = useRef(1);
  useLayoutEffect(() => {
    const el = scroller.current;
    if (el) el.scrollLeft = ratio.current * (el.scrollWidth - el.clientWidth);
  }, [width]);

  /** 모달로 연 노드가 안 보이면 그 칩을 (보기 패널 왼쪽) 가운데로 — 공유 링크로 들어와도 모달 뒤 지도에 그 칩이 있게 */
  useLayoutEffect(() => {
    const el = scroller.current;
    const p = selected ? (layout.nodes.find((n) => n.id === selected) ?? layout.regions.find((r) => r.id === selected)) : undefined;
    if (!el || !p) return;
    const left = X(p.x);
    const right = 'lane' in p ? left + (drawn.get(p.id)?.width ?? 0) : X(p.xEnd);
    const room = el.clientWidth - FILTER_W;
    if (left >= el.scrollLeft + 24 && right <= el.scrollLeft + room) return;
    el.scrollLeft = (left + right) / 2 - room / 2;
    // 고른 노드가 바뀔 때만 — 보기를 바꿀 땐 위 비율로 머문다
  }, [selected, width]);

  // ── hover: 칩·구역 이름표·緣은 바로. 땅은 마우스가 든 곳만 센다 ──
  /** 올린 노드와 올린 자리 (미리보기는 거기서부터 마우스를 따라간다) */
  const [hover, setHover] = useState<{ id: string; x: number; y: number } | null>(null);
  const canHover = useMemo(() => window.matchMedia('(hover: hover)').matches, []);
  /** 키보드(Tab)로 온 포커스 — 그때만 미리보기를 칩 자리에 바로 띄우고 고리를 두른다. :focus-visible은 Firefox가 SVG에 안 맞춰서 직접 센다 */
  const [focused, setFocused] = useState<string | null>(null);
  const tabbed = useRef(false);
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      tabbed.current = e.key === 'Tab';
    };
    const onPointer = () => {
      tabbed.current = false;
    };
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('pointerdown', onPointer, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('pointerdown', onPointer, true);
    };
  }, []);
  const endHover = () => setHover(null);
  /** 올린 緣(key = 'from→to')과 올린 자리 — 메모 말풍선은 거기서부터 마우스를 따라간다 */
  const [edgeHover, setEdgeHover] = useState<{ key: string; x: number; y: number } | null>(null);
  const edgeByKey = useMemo(() => new Map(shown.edges.map((e) => [`${e.from}→${e.to}`, e])), [shown]);
  /** 가장자리 스크롤로 지도가 흐르는 중 — 칩·선이 마우스 밑을 지나갈 뿐이니 아무것도 안 띄운다 */
  const flowing = (edge.moving === -1 && edge.canLeft) || (edge.moving === 1 && edge.canRight);

  const onScroll = () => {
    const el = scroller.current;
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    ratio.current = max > 0 ? el.scrollLeft / max : 1;
    // 지도가 밀리면 칩이 마우스 밑에서 빠져나가니까 올리기는 처음부터. 든 땅은 마우스 자리에서 다시 센다
    if (hover) endHover();
    if (edgeHover) setEdgeHover(null);
    if (pointer.current) enterLand(landAt(pointer.current.x, pointer.current.y));
    placeTags();
  };

  // ── 구역 땅 · 이름표 ──
  const lands: LandBox[] = layout.regions.map((r) => {
    const k = maxDepth - r.depth;
    const pad = { top: LAND_PAD.top + k * LAND_PAD.topStep, bottom: padBottom + k * LAND_PAD.bottomStep };
    return {
      id: r.id,
      title: byId.get(r.id)?.text[lang].title ?? r.id,
      x: X(r.x) - 10,
      y: Y(r.laneTop) - pad.top,
      w: X(r.xEnd) - X(r.x) + 20,
      h: Y(r.laneBottom) - Y(r.laneTop) + pad.top + pad.bottom,
      inner: r.depth >= 2,
    };
  });
  /** 마우스가 든 땅 (겹치면 위에 그려진 안쪽). 칩·緣 위여도 땅 안이면 든 것 — 그래서 칩 사이를 지나도 안 깜빡인다 */
  const [inLand, setInLand] = useState<string | null>(null);
  const inLandNow = useRef<string | null>(null);
  const enterLand = (id: string | null) => {
    if (id === inLandNow.current) return;
    inLandNow.current = id;
    setInLand(id);
  };
  /** 마우스 화면 좌표 (지도 위에 있을 때만) */
  const pointer = useRef<{ x: number; y: number } | null>(null);
  const svg = useRef<SVGSVGElement>(null);
  const landAt = (cx: number, cy: number) => {
    const b = svg.current?.getBoundingClientRect();
    if (!b) return null;
    const [px, py] = [cx - b.left, cy - b.top];
    return lands.findLast((l) => px >= l.x && px <= l.x + l.w && py >= l.y && py <= l.y + l.h)?.id ?? null;
  };
  /**
   * 이름표를 땅에서 지금 보이는 부분의 가운데로 (땅 양끝 안에서). 스크롤마다 다시 그리지 않고 DOM 위치만 옮긴다.
   * 땅이 다 보이면 그냥 땅 가운데
   */
  const tags = useRef<SVGGElement>(null);
  const placeTags = () => {
    const el = scroller.current;
    if (!el || !tags.current) return;
    const lo = el.scrollLeft + LAND_TAG.inset.left;
    const hi = el.scrollLeft + el.clientWidth - LAND_TAG.inset.right;
    for (const g of tags.current.children) {
      const { x, w, tw } = (g as SVGGElement).dataset;
      const [left, right, half] = [Number(x), Number(x) + Number(w), Number(tw) / 2 + LAND_TAG.margin];
      const mid = (Math.max(left, lo) + Math.min(right, hi)) / 2;
      const cx = right - left < half * 2 ? (left + right) / 2 : Math.min(right - half, Math.max(left + half, mid));
      g.setAttribute('transform', `translate(${cx},0)`);
    }
  };
  useLayoutEffect(placeTags);

  const lit = hover?.id ?? selected ?? null;
  /** 아무것도 안 골랐을 때 진하게 남길 것: 대표작들의 계보 */
  const featured = useMemo(() => {
    const ids = shown.nodes.filter((n) => n.featured).map((n) => n.id);
    return ids.length ? new Set(ids.flatMap((id) => [...lineage(shown, id)])) : null;
  }, [shown]);
  /** 올린 緣 (노드를 올리고 있으면 그쪽이 먼저) */
  const litEdge = !hover && edgeHover ? edgeByKey.get(edgeHover.key) : undefined;
  /** 지금 보는 것: 올린 緣의 두 끝, 올리거나 고른 노드의 계보 전체 (구역이면 품은 것 전부). 없으면 null */
  const focus = useMemo(
    () => (litEdge ? new Set([litEdge.from, litEdge.to]) : lit && byId.has(lit) ? lineage(shown, lit) : null),
    [shown, byId, lit, litEdge],
  );
  /** 흐린 칩: 대표작 계보 밖이고 지금 보는 것도 아닌 것 */
  const dim = (id: string) => featured !== null && !featured.has(id) && !focus?.has(id);
  /** 떠오르는 칩: 지금 보는 계보 (올린·고른 칩 자신은 빼고 — 그건 눌리거나 고리를 두른다) */
  const lifted = (id: string) => !!focus?.has(id) && id !== lit;
  /** 구역 땅·이름표: 그 구역을 올리거나 골랐을 때만 진하게 */
  const landFaded = (id: string) => !focus?.has(id);
  /** 緣 진하기: 올린 緣 · 지금 보는 계보 안 → 진하게. 그 밖은 처음 상태 그대로 (대표작 계보 밖은 흐리게) */
  const edgeState = (key: string, e: PlacedEdge): 'idle' | 'on' | 'off' => {
    if (litEdge) return edgeHover?.key === key ? 'on' : featuredEdge(e);
    if (focus?.has(e.from) && focus.has(e.to)) return 'on';
    return featuredEdge(e);
  };
  const featuredEdge = (e: PlacedEdge) => (featured && (!featured.has(e.from) || !featured.has(e.to)) ? 'off' : 'idle');

  /** 누를 수 있는 것 (칩 · 구역 이름표) */
  const pressable = (id: string) => ({
    role: 'button',
    tabIndex: 0,
    'aria-label': byId.get(id)?.text[lang].title ?? id,
    onClick: () => {
      endHover();
      onSelect(id);
    },
    onKeyDown: (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        endHover();
        onSelect(id);
      }
    },
    onMouseEnter: (e: MouseEvent) => {
      if (canHover && !flowing && !grab.current) setHover({ id, x: e.clientX, y: e.clientY });
    },
    onMouseLeave: endHover,
    // Tab으로 왔을 때만 바로 띄운다 (마우스로 눌러 생긴 포커스·모달 닫고 돌아온 포커스는 아님)
    onFocus: (e: FocusEvent<Element>) => {
      if (!tabbed.current) return;
      const r = e.currentTarget.getBoundingClientRect();
      setFocused(id);
      setHover({ id, x: r.left + 8, y: r.top + CHIP.height });
    },
    onBlur: () => {
      setFocused(null);
      endHover();
    },
  });

  const previewNode = hover ? byId.get(hover.id) : undefined;

  return (
    <>
      <div ref={scroller} onScroll={onScroll} className="map-scroll absolute inset-0 overflow-x-auto overflow-y-auto overscroll-x-contain">
        <svg
          ref={svg}
          width={width}
          height={height}
          className="block select-none"
          aria-label={words.mapLabel}
          onPointerMove={(e) => {
            if (e.pointerType !== 'mouse') return;
            pointer.current = { x: e.clientX, y: e.clientY };
            enterLand(landAt(e.clientX, e.clientY));
          }}
          onPointerLeave={() => {
            pointer.current = null;
            enterLand(null);
          }}
        >
          <TimeRuler layout={layout} X={X} height={height} now={words.now} />

          {/* 구역 = 땅. 바깥부터 그려서 안쪽(한 톤 진한 땅)이 위에 */}
          {lands.map((l) => (
            <Land key={l.id} land={l} on={lit === l.id} near={inLand === l.id} faded={landFaded(l.id)} />
          ))}

          {/*
            緣 — 칩 밑으로 지나가게 칩보다 먼저. 칩(과 처음 쓴 기술 줄) 자리는 마스크로 지운다:
            흐린 칩은 반투명이라 그냥 두면 밑으로 지나가는 선이 글자 위로 비친다. 불투명한 칩은 원래 가리므로 모습이 같다
          */}
          <mask id={chipMaskId} maskUnits="userSpaceOnUse" x={0} y={0} width={width} height={height}>
            <rect width={width} height={height} fill="white" />
            {layout.nodes.map((p) => {
              const w = drawn.get(p.id)!.width;
              const found = stacks.get(p.id);
              return (
                <g key={p.id} transform={`translate(${X(p.x)},${Y(p.lane)})`} fill="black">
                  <rect x={0} y={-CHIP.height / 2} width={w} height={CHIP.height + CHIP.depth} rx={CHIP.radius} />
                  {found && <rect x={0} y={STACK_ROW_Y - STACK.height / 2} width={stackRowWidth(found)} height={STACK.height} rx={STACK.radius} />}
                </g>
              );
            })}
          </mask>
          <g mask={`url(#${chipMaskId})`}>
            {layout.edges.map((e) => {
              const key = `${e.from}→${e.to}`;
              return (
                <EdgeLine
                  key={key}
                  edge={e}
                  X={X}
                  Y={Y}
                  rowH={rowH}
                  state={edgeState(key, e)}
                  offOpacity={EDGE_OFF}
                  onEnter={(m) => {
                    if (canHover && !flowing && !grab.current) setEdgeHover({ key, x: m.clientX, y: m.clientY });
                  }}
                  onLeave={() => setEdgeHover((cur) => (cur?.key === key ? null : cur))}
                />
              );
            })}
          </g>

          {/* 노드 = 기간만큼 늘어난 칩 + 처음 쓴 기술 */}
          {layout.nodes.map((p) => {
            const n = byId.get(p.id)!;
            const { label, width: chipW } = drawn.get(p.id)!;
            const found = stacks.get(p.id);
            return (
              <g
                key={p.id}
                transform={`translate(${X(p.x)},${Y(p.lane)})`}
                className="group cursor-pointer outline-none transition-opacity duration-200"
                opacity={dim(p.id) ? DIM : 1}
                {...pressable(p.id)}
              >
                <NodeChip
                  kind={chipKind(n)}
                  label={label}
                  width={chipW}
                  period={p.xEnd - p.x}
                  open={ongoing(p.id)}
                  ring={selected === p.id || focused === p.id}
                  lift={lifted(p.id)}
                  below={found && { width: stackRowWidth(found), height: STACK_ROW_BELOW }}
                />
                {found && <StackRow names={found} label={words.filter.stack} />}
              </g>
            );
          })}

          {/* 구역 이름표 — 칩보다 위에 (칩 마우스 범위가 이름표 아래쪽을 덮지 않게). 자리는 placeTags가 */}
          <g ref={tags}>
            {lands.map((l) => (
              <LandTag key={l.id} land={l} on={lit === l.id} near={inLand === l.id} faded={landFaded(l.id)} pressable={pressable(l.id)} />
            ))}
          </g>
        </svg>
      </div>

      {previewNode && hover && <HoverPreview node={previewNode} lang={lang} words={words} x={hover.x} y={hover.y} />}
      {litEdge && edgeHover && (
        <EdgeTip
          edge={litEdge}
          from={byId.get(litEdge.from)}
          to={byId.get(litEdge.to)}
          lang={lang}
          words={words}
          x={edgeHover.x}
          y={edgeHover.y}
        />
      )}

      <EdgeHint side="left" width={fade} show={edge.canLeft} active={edge.moving === -1} label={words.earlier} onPress={() => page(-1)} />
      <EdgeHint side="right" width={fade} show={edge.canRight} active={edge.moving === 1} label={words.later} onPress={() => page(1)} />
      <MapScrollbar scroller={scroller} />
      <MapFilter value={filter} onChange={setFilter} counts={counts} words={words} />
    </>
  );
}

type EdgeHintProps = { side: 'left' | 'right'; width: number; show: boolean; active: boolean; label: string; onPress(): void };

/**
 * 가장자리 표시: 그쪽으로 더 있으면 지도가 바탕색으로 바래 들어가고 화살표가 뜬다.
 * 마우스를 끝에 두면 흐르고(useEdgeScroll), 화살표를 누르면 한 화면쯤 건너뛴다 (터치·키보드)
 */
function EdgeHint({ side, width, show, active, label, onPress }: EdgeHintProps) {
  const left = side === 'left';
  return (
    <div
      aria-hidden={!show}
      style={{ width }}
      className={`pointer-events-none absolute inset-y-0 z-[5] from-paper to-transparent transition-opacity duration-300 ${
        left ? 'left-0 bg-linear-to-r' : 'right-0 bg-linear-to-l'
      } ${show ? 'opacity-100' : 'opacity-0'}`}
    >
      <button
        {...{ [EDGE_HINT_ATTR]: '' }}
        type="button"
        aria-label={label}
        tabIndex={show ? 0 : -1}
        onClick={onPress}
        className={`absolute top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-full border bg-paper shadow-sm transition-colors ${
          left ? 'left-3' : 'right-3'
        } ${show ? 'pointer-events-auto' : 'pointer-events-none'} ${
          active ? 'border-ink text-ink' : 'border-line text-ink-soft hover:border-ink-faint hover:text-ink'
        }`}
      >
        <svg width={14} height={14} viewBox="0 0 14 14" aria-hidden>
          <path
            d={left ? 'M9 2 L4 7 L9 12' : 'M5 2 L10 7 L5 12'}
            fill="none"
            stroke="currentColor"
            strokeWidth={1.8}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>
    </div>
  );
}

/** 위쪽 자: 해마다 옅은 띠 + 연도 + 달 눈금(달 폭이 다르니 눈금 간격이 곧 그때의 밀도) + 지금 */
function TimeRuler({ layout, X, height, now }: { layout: ReturnType<typeof layoutMap>; X(x: number): number; height: number; now: string }) {
  const ruler = RULER_Y;
  return (
    <g>
      {layout.years.map((y, i) => (
        <g key={y.year}>
          {i % 2 === 1 && <rect x={X(y.x)} y={0} width={y.width} height={height} className="fill-ink/[0.018]" />}
          <text x={X(y.x) + 8} y={ruler - 14} className="fill-ink-soft text-[12px] font-semibold tabular-nums">
            {y.year}
          </text>
        </g>
      ))}
      <line x1={X(0)} x2={X(layout.width)} y1={ruler} y2={ruler} className="stroke-line" />
      {layout.months.map((x, i) => (
        <line key={i} x1={X(x)} x2={X(x)} y1={ruler} y2={ruler + (i % 12 === 0 ? 8 : 3)} className="stroke-ink/20" />
      ))}
      <g transform={`translate(${X(layout.nowX)},${ruler})`}>
        <line y1={0} y2={height - ruler} className="stroke-ink/15" strokeDasharray="2 4" />
        <circle r={3.5} className="fill-ink" />
        <text x={-8} y={-12} textAnchor="end" className="fill-ink text-[11px] font-semibold">
          {now}
        </text>
      </g>
    </g>
  );
}

/** 구역 땅의 자리 (SVG 좌표) — 땅 · 이름표 · 마우스가 든 땅 찾기가 같이 쓴다 */
type LandBox = { id: string; title: string; x: number; y: number; w: number; h: number; inner: boolean };

type LandProps = {
  land: LandBox;
  /** 이름표를 올리거나 골랐다 — 진한 테두리 */
  on: boolean;
  /** 마우스가 이 땅 안에 있다 — 옅은 테두리 */
  near: boolean;
  faded: boolean;
};

/** 구역 땅: 평평한 옅은 면, 안쪽 구역은 한 톤 진하게. 배경일 뿐 누를 수 없다 (손잡이는 LandTag) */
function Land({ land: l, on, near, faded }: LandProps) {
  return (
    <rect
      x={l.x}
      y={l.y}
      width={l.w}
      height={l.h}
      rx={18}
      strokeWidth={1.25}
      opacity={faded ? LAND_DIM : 1}
      className={`transition-opacity duration-200 ${l.inner ? 'fill-surface-deep' : 'fill-surface'} ${
        on ? 'stroke-ink' : near ? 'stroke-ink/30' : 'stroke-none'
      }`}
    />
  );
}

/**
 * 구역 이름표(알약) — 구역의 손잡이. 올리면 미리보기 + 품은 것만 진하게, 누르면 구역 크게보기.
 * 가로 자리(transform)는 RiverMap placeTags가 정한다 (여기선 가운데 = 0). data-* = 그때 쓰는 땅 양끝·이름표 폭
 */
function LandTag({ land: l, on, near, faded, pressable }: LandProps & { pressable: object }) {
  const tw = textWidth(l.title, LAND_TAG.font) + LAND_TAG.padX * 2;
  const cy = l.y + LAND_TAG.cy;
  const h = LAND_TAG.height;
  return (
    <g data-x={l.x} data-w={l.w} data-tw={tw} opacity={faded ? LAND_DIM : 1} className="transition-opacity duration-200">
      <g {...pressable} className="cursor-pointer outline-none">
        <rect
          x={-tw / 2}
          y={cy - h / 2}
          width={tw}
          height={h}
          rx={h / 2}
          strokeWidth={1}
          className={`fill-paper ${on ? 'stroke-ink' : near ? 'stroke-ink-faint' : 'stroke-line'}`}
        />
        <text
          x={0}
          y={cy + 0.5}
          textAnchor="middle"
          dominantBaseline="central"
          fontSize={LAND_TAG.font}
          className={`font-semibold ${on || near ? 'fill-ink' : 'fill-ink-mute'}`}
        >
          {l.title}
        </text>
      </g>
    </g>
  );
}

type EdgeProps = {
  edge: PlacedEdge;
  X(x: number): number;
  Y(lane: number): number;
  rowH: number;
  state: 'idle' | 'on' | 'off';
  /** 'off'일 때 투명도 */
  offOpacity: number;
  onEnter(e: MouseEvent): void;
  onLeave(): void;
};

/** 緣에 마우스가 닿는 굵기 (보이는 선은 1.25px) */
const EDGE_HIT = 12;

/**
 * 緣 한 가닥. 같은 줄은 곧게, 사이에 남이 있으면 넘어가는 호, 갈래·병합은 곡선, 파생은 점선.
 * 위에 같은 모양의 투명한 굵은 선을 겹쳐 마우스를 받는다 (칩보다 먼저 그려서 칩 위에선 칩이 이긴다)
 */
function EdgeLine({ edge: e, X, Y, rowH, state, offOpacity, onEnter, onLeave }: EdgeProps) {
  const [x1, y1, x2, y2] = [X(e.x1), Y(e.lane1), X(e.x2), Y(e.lane2)];
  const far = e.shape === 'branch' && x2 - x1 > 240;
  const d =
    e.shape === 'continue'
      ? `M${x1},${y1} H${x2}`
      : e.shape === 'hop'
        ? `M${x1},${y1} C${x1 + 40},${y1 - rowH * 0.7} ${x2 - 40},${y2 - rowH * 0.7} ${x2},${y2}`
        : `M${x1},${y1} C${(x1 + x2) / 2},${y1} ${(x1 + x2) / 2},${y2} ${x2},${y2}`;
  const cls = state === 'on' ? 'stroke-ink' : far ? 'stroke-ink/20' : 'stroke-ink/40';
  return (
    <g>
      <path
        d={d}
        fill="none"
        strokeWidth={state === 'on' ? 1.75 : 1.25}
        strokeLinecap="round"
        strokeDasharray={e.kind === 'spawn' ? '4 3' : undefined}
        className={`pointer-events-none transition-opacity duration-200 ${cls}`}
        opacity={state === 'off' ? offOpacity : 1}
      />
      <path d={d} fill="none" stroke="transparent" strokeWidth={EDGE_HIT} pointerEvents="stroke" onMouseEnter={onEnter} onMouseLeave={onLeave} />
    </g>
  );
}

/** id의 앞(상류 전부) · 뒤(하류 전부). 구역이면 품은 것 전부 */
function lineage(site: Site, id: string): Set<string> {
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
