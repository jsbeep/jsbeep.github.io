import { useEffect, useLayoutEffect, useMemo, useRef, useState, type FocusEvent, type KeyboardEvent, type MouseEvent } from 'react';
import { layoutMap, type PlacedEdge, type PlacedRegion } from '../../core/layout';
import type { Lang } from '../../core/model';
import { currentMonth } from '../../core/month';
import type { Site } from '../../core/site';
import { firstStacks } from '../../core/stacks';
import type { Words } from '../words';
import { EdgeTip } from './EdgeTip';
import { HoverPreview } from './HoverPreview';
import { SMALL_VIEW_DELAY_MS, SmallView } from './SmallView';
import { ALL_ON, MapFilter, applyFilter, type MapFilterState } from './MapFilter';
import { CHIP, NodeChip, chipKind, chipLabel, chipMinWidth, chipWidth } from './NodeChip';
import { STACK_ROW_BELOW, StackRow, stackRowWidth } from './StackChip';
import { textWidth } from './text';
import { EDGE_HINT_ATTR, edgeZoneWidth, useEdgeScroll, useSize, type EdgeZone } from './useEdgeScroll';

/**
 * 지도. 평면 위에 두께 있는 칩(노드)이 놓인 2.5D. 배치는 core/layout.ts가 하고 여기선 그리기만 한다.
 * 부모(지도 카드) 안을 꽉 채우는 가로 스크롤 영역이고, 보기 패널은 그 위 오른쪽에 떠 있다.
 * 세로로 넘치지 않게 그려서, 지도 위에서 휠을 굴려도 페이지가 위아래로 움직인다.
 *
 * 노드 = 기간만큼 늘어난 칩 (NodeChip). 그 노드에서 처음 쓴 기술은 칩 아래 작은 칩 (StackChip).
 * 緣 = 칩 밑으로 지나가는 선. 이어받음은 실선, 파생은 점선, 멀리 가는 갈래는 옅게.
 *       선에 올리면 그 緣만 진하게 + 메모(가져온 것) 말풍선 (EdgeTip). 선보다 넓은 투명 선이 마우스를 받는다.
 *
 * 노드를 보는 세 단계:
 *   hover        → 미리보기 (HoverPreview, 마우스를 따라다님) + 앞뒤 계보만 진하게 + 칩이 차오르기 시작
 *   hover 유지   → 다 차면(SMALL_VIEW_DELAY_MS) 그 자리에 작게보기 (SmallView)
 *   클릭         → 크게보기 (App → LargeView 모달)
 * 모달로 연 노드(selected)는 지도 뒤에서도 보이게 가로 스크롤을 그쪽으로 옮겨 둔다.
 */

/** 줄 간격 — 기술 칩을 그릴 땐 칩 아래 한 줄만큼 더 */
const ROW_H = { plain: 48, withStacks: 60 };
/** 오른쪽 위 보기 패널이 가리는 폭 — 고른 칩을 이 왼쪽 가운데로 데려온다 */
const FILTER_W = 220;
/** 지도 양끝 여백. 오른쪽 = 보기 패널 자리 + '지금' 뒤로 숨 쉴 자리 (끝까지 가도 안 답답하게) */
const MARGIN = { left: 56, right: FILTER_W + 180 };
/**
 * 양끝에서 이 범위 안에 마우스를 두면 그쪽으로 흐른다 (PC 마우스만 — 터치는 밀어서).
 * 지도 폭의 30%, 단 96~380px (사용자가 20%·320에서 올림): 1024px 화면 ≈ 288px, 1280px부터는 380px에서 멈추고, 좁은 창은 96px까지만 준다
 */
const EDGE_ZONE: EdgeZone = { ratio: 0.3, min: 96, max: 380 };
/** 바래는 띠 폭 — 범위가 넓어도 지도를 너무 가리지 않게 이 이상은 안 넓힌다 */
const EDGE_FADE = 150;
/** 위쪽 자(연도·달 눈금) */
const RULER_Y = 40;
/** 첫 줄 위 최소 여백 (자 + 구역 땅 위쪽 패딩·이름) · 마지막 줄 아래 최소 여백 */
const TOP_MIN = RULER_Y + 84;
const BOTTOM_MIN = 76;
/** 구역 땅이 품은 줄 위아래로 나가는 폭 — 안쪽 구역은 작게, 한 겹 바깥마다 더 */
const LAND_PAD = { top: 36, topStep: 26, bottom: { plain: 28, withStacks: 40 }, bottomStep: 18 };
/** 아무것도 안 올렸을 때 대표작 계보 밖 · 올렸을 때 계보 밖 */
const DIM = 0.2;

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
  const labels = useMemo(() => new Map(shown.nodes.map((n) => [n.id, chipLabel(n.text[lang].title)])), [shown, lang]);
  /** 노드마다 처음 쓴 기술 — 지금 보이는 노드 기준 (활동을 꺼도 프로젝트끼리 다시 센다) */
  const stacks = useMemo(() => (filter.stack ? firstStacks(shown.nodes) : new Map<string, string[]>()), [shown, filter.stack]);
  const layout = useMemo(
    () =>
      layoutMap(shown, {
        now,
        extent: (id) => Math.max(chipMinWidth(labels.get(id) ?? id), stackRowWidth(stacks.get(id) ?? [])) + 4,
      }),
    [shown, labels, stacks, now],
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
  const view = useSize(scroller);
  const edge = useEdgeScroll(scroller, { zone: EDGE_ZONE });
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
    const right = 'lane' in p ? left + chipWidth(labels.get(p.id) ?? p.id, p.xEnd - p.x) : X(p.xEnd);
    const room = el.clientWidth - FILTER_W;
    if (left >= el.scrollLeft + 24 && right <= el.scrollLeft + room) return;
    el.scrollLeft = (left + right) / 2 - room / 2;
    // 고른 노드가 바뀔 때만 — 보기를 바꿀 땐 위 비율로 머문다
  }, [selected, width]);

  // ── hover: 계보·미리보기는 바로, 작게보기는 SMALL_VIEW_DELAY_MS 뒤 그때 마우스 자리에 ──
  /** 올린 노드와 올린 자리 (미리보기는 거기서부터 마우스를 따라간다) */
  const [hover, setHover] = useState<{ id: string; x: number; y: number } | null>(null);
  /** 작게보기가 뜬 노드와 자리 */
  const [small, setSmall] = useState<{ id: string; x: number; y: number } | null>(null);
  const timer = useRef(0);
  const mouse = useRef({ x: 0, y: 0 });
  const canHover = useMemo(() => window.matchMedia('(hover: hover)').matches, []);
  /** 키보드(Tab)로 온 포커스 — 그때만 작게보기를 바로 띄우고 고리를 두른다. :focus-visible은 Firefox가 SVG에 안 맞춰서 직접 센다 */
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
  const endHover = () => {
    window.clearTimeout(timer.current);
    setHover(null);
    setSmall(null);
  };
  /** 올린 緣(key = 'from→to')과 올린 자리 — 메모 말풍선은 거기서부터 마우스를 따라간다 */
  const [edgeHover, setEdgeHover] = useState<{ key: string; x: number; y: number } | null>(null);
  const edgeByKey = useMemo(() => new Map(shown.edges.map((e) => [`${e.from}→${e.to}`, e])), [shown]);
  /** 가장자리 스크롤로 지도가 흐르는 중 — 칩·선이 마우스 밑을 지나갈 뿐이니 아무것도 안 띄운다 */
  const flowing = (edge.moving === -1 && edge.canLeft) || (edge.moving === 1 && edge.canRight);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const onScroll = () => {
    const el = scroller.current;
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    ratio.current = max > 0 ? el.scrollLeft / max : 1;
    // 지도가 밀리면 칩이 마우스 밑에서 빠져나가니까 올리기는 처음부터
    if (hover || small) endHover();
    if (edgeHover) setEdgeHover(null);
  };

  const lit = hover?.id ?? selected ?? null;
  /** 아무것도 안 골랐을 때 진하게 남길 것: 대표작들의 계보 */
  const featured = useMemo(() => {
    const ids = shown.nodes.filter((n) => n.featured).map((n) => n.id);
    return ids.length ? new Set(ids.flatMap((id) => [...lineage(shown, id)])) : null;
  }, [shown]);
  /** 올린 緣 (노드를 올리고 있으면 그쪽이 먼저) */
  const litEdge = !hover && edgeHover ? edgeByKey.get(edgeHover.key) : undefined;
  /** 진하게 남길 노드: 올린 緣의 두 끝, 올리거나 고른 노드의 계보 전체 (구역이면 품은 것 전부). 없으면 대표작 계보 */
  const related = useMemo(
    () => (litEdge ? new Set([litEdge.from, litEdge.to]) : lit && byId.has(lit) ? lineage(shown, lit) : featured),
    [shown, byId, lit, litEdge, featured],
  );
  const dim = (id: string) => related !== null && !related.has(id);
  /** 緣 진하기: 올린 緣 → 진하게. 계보 밖 → 흐리게. 노드를 올리거나 골라서 생긴 계보 안 → 진하게 */
  const edgeState = (key: string, e: PlacedEdge): 'idle' | 'on' | 'off' => {
    if (litEdge && edgeHover?.key === key) return 'on';
    if (related === null) return 'idle';
    if (!related.has(e.from) || !related.has(e.to)) return 'off';
    return lit ? 'on' : 'idle';
  };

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
      if (!canHover || flowing) return;
      mouse.current = { x: e.clientX, y: e.clientY };
      setHover({ id, ...mouse.current });
      setSmall(null);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setSmall({ id, ...mouse.current }), SMALL_VIEW_DELAY_MS);
    },
    onMouseMove: (e: MouseEvent) => {
      mouse.current = { x: e.clientX, y: e.clientY };
    },
    onMouseLeave: endHover,
    // Tab으로 왔을 때만 바로 띄운다 (마우스로 눌러 생긴 포커스·모달 닫고 돌아온 포커스는 아님)
    onFocus: (e: FocusEvent<Element>) => {
      if (!tabbed.current) return;
      const r = e.currentTarget.getBoundingClientRect();
      const at = { id, x: r.left + 8, y: r.top + CHIP.height };
      setFocused(id);
      setHover(at);
      setSmall(at);
    },
    onBlur: () => {
      setFocused(null);
      endHover();
    },
  });

  /** 작게보기가 뜨면 미리보기는 걷는다 */
  const previewNode = hover && !small ? byId.get(hover.id) : undefined;
  const smallNode = small ? byId.get(small.id) : undefined;

  return (
    <>
      <div ref={scroller} onScroll={onScroll} className="map-scroll absolute inset-0 overflow-x-auto overflow-y-auto overscroll-x-contain">
        <svg width={width} height={height} className="block select-none" aria-label={words.mapLabel}>
          <TimeRuler layout={layout} X={X} height={height} now={words.now} />

          {/* 구역 = 땅. 바깥부터 그려서 안쪽(한 톤 진한 땅)이 위에 */}
          {layout.regions.map((r) => {
            const k = maxDepth - r.depth;
            return (
              <Land
                key={r.id}
                region={r}
                title={byId.get(r.id)?.text[lang].title ?? r.id}
                pad={{ top: LAND_PAD.top + k * LAND_PAD.topStep, bottom: padBottom + k * LAND_PAD.bottomStep }}
                X={X}
                Y={Y}
                on={lit === r.id}
                faded={dim(r.id)}
                pressable={pressable(r.id)}
              />
            );
          })}

          {/* 緣 — 칩 밑으로 지나가게 칩보다 먼저 */}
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
                onEnter={(m) => {
                  if (canHover && !flowing) setEdgeHover({ key, x: m.clientX, y: m.clientY });
                }}
                onLeave={() => setEdgeHover((cur) => (cur?.key === key ? null : cur))}
              />
            );
          })}

          {/* 노드 = 기간만큼 늘어난 칩 + 처음 쓴 기술 */}
          {layout.nodes.map((p) => {
            const n = byId.get(p.id)!;
            const label = labels.get(p.id) ?? p.id;
            const found = stacks.get(p.id);
            const chipW = chipWidth(label, p.xEnd - p.x);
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
                  ring={selected === p.id || focused === p.id}
                  charging={hover?.id === p.id && focused !== p.id && SMALL_VIEW_DELAY_MS}
                  below={found && { width: stackRowWidth(found), height: STACK_ROW_BELOW }}
                />
                {found && <StackRow names={found} label={words.filter.stack} />}
              </g>
            );
          })}
        </svg>
      </div>

      {previewNode && hover && <HoverPreview node={previewNode} lang={lang} words={words} x={hover.x} y={hover.y} />}
      {smallNode && small && <SmallView node={smallNode} lang={lang} words={words} x={small.x} y={small.y} />}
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

type LandProps = {
  region: PlacedRegion;
  title: string;
  pad: { top: number; bottom: number };
  X(x: number): number;
  Y(lane: number): number;
  on: boolean;
  faded: boolean;
  pressable: object;
};

/** 구역 땅: 평평한 옅은 면. 안쪽 구역은 한 톤 진하게. 이름(누르면 구역 모달)은 왼쪽 위 */
function Land({ region: r, title, pad, X, Y, on, faded, pressable }: LandProps) {
  const x = X(r.x) - 10;
  const y = Y(r.laneTop) - pad.top;
  const w = X(r.xEnd) - X(r.x) + 20;
  const h = Y(r.laneBottom) - Y(r.laneTop) + pad.top + pad.bottom;
  const inner = r.depth >= 2;
  return (
    <g className="transition-opacity duration-200" opacity={faded ? 0.5 : 1}>
      <rect
        x={x}
        y={y}
        width={w}
        height={h}
        rx={18}
        className={`${inner ? 'fill-surface-deep' : 'fill-surface'} ${on ? 'stroke-ink' : 'stroke-none'}`}
        strokeWidth={1.25}
      />
      <g {...pressable} className="cursor-pointer outline-none">
        {/* 이름 글자만으론 마우스 범위가 너무 좁아서 둘레로 넉넉히 */}
        <rect x={x + 6} y={y + 3} width={textWidth(title, 11) + 16} height={20} rx={10} fill="transparent" />
        <text x={x + 14} y={y + 17} className={`text-[11px] font-semibold ${on ? 'fill-ink' : 'fill-ink-faint hover:fill-ink-soft'}`}>
          {title}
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
  onEnter(e: MouseEvent): void;
  onLeave(): void;
};

/** 緣에 마우스가 닿는 굵기 (보이는 선은 1.25px) */
const EDGE_HIT = 12;

/**
 * 緣 한 가닥. 같은 줄은 곧게, 사이에 남이 있으면 넘어가는 호, 갈래·병합은 곡선, 파생은 점선.
 * 위에 같은 모양의 투명한 굵은 선을 겹쳐 마우스를 받는다 (칩보다 먼저 그려서 칩 위에선 칩이 이긴다)
 */
function EdgeLine({ edge: e, X, Y, rowH, state, onEnter, onLeave }: EdgeProps) {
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
        opacity={state === 'off' ? 0.15 : 1}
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
