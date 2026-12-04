import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { layoutMap, type PlacedEdge, type PlacedNode, type PlacedRegion } from '../core/layout';
import type { Lang } from '../core/model';
import { currentMonth, formatPeriod } from '../core/month';
import type { Site, SiteNode } from '../core/site';
import { EDGE_HINT_ATTR, useEdgeScroll, useSize } from './useEdgeScroll';
import type { Words } from './words';

/**
 * 지도. 위에서 살짝 내려다본 평면 지도 + 두께 있는 타일·땅 (2.5D).
 * 배치는 core/layout.ts가 하고 여기선 그리기만 한다.
 * 화면 전체가 가로 스크롤 영역이다. 머리글·지도표는 그 위에 떠 있고(fixed),
 * 높이가 남으면 줄들을 세로 가운데에 둔다. 양 끝에 마우스를 두면 그쪽으로 흐른다 (useEdgeScroll).
 *
 * 선의 위계: 노드마다 기간만큼 줄기(물길)가 있고 굵기 = 영향(하류로 닿는 노드 수).
 *           같은 줄로 이어가는 緣은 줄기와 같은 굵기로 이어 한 줄기처럼, 갈래·병합은 가는 곡선, 파생은 점선.
 * 고르거나 올리면 그 노드의 因·果 계보 전체만 진하게 남긴다.
 */

const ROW_H = 46;
const MARGIN = { left: 56, right: 200 };
/** 위쪽 자(연도·달 눈금) — 지도 영역 맨 위 (머리글은 지도 밖 위쪽 띠) */
const RULER_Y = 44;
/** 첫 줄 위로 최소 여백 (자 + 구역 땅 위쪽 패딩·이름) · 마지막 줄 아래 최소 여백 (땅 아래 패딩 + 지도표) */
const TOP_MIN = RULER_Y + 84;
const BOTTOM_MIN = 120;
/** 이름표 최대 폭 (한글 글자 수 기준). 넘으면 … — 전체 제목은 hover에서 */
const LABEL_MAX = 15;
/** 타일 두께 · 땅 두께 */
const TILE_DEPTH = 4;
const LAND_DEPTH = 9;

type TileKind = 'featured' | 'project' | 'activity' | 'unfinished';
const tileKind = (n: SiteNode): TileKind =>
  n.unfinished ? 'unfinished' : n.kind === 'activity' ? 'activity' : n.featured ? 'featured' : 'project';
const TILE_SIZE: Record<TileKind, number> = { featured: 22, project: 16, activity: 13, unfinished: 15 };
const LABEL: Record<TileKind, { size: number; cls: string }> = {
  featured: { size: 14, cls: 'fill-seal-deep font-semibold' },
  project: { size: 13, cls: 'fill-ink' },
  activity: { size: 12, cls: 'fill-moss' },
  unfinished: { size: 12, cls: 'fill-ink-faint' },
};

type Props = {
  site: Site;
  lang: Lang;
  words: Words;
  selected?: string;
  /** 지도 밖(대표작 카드)에서 올린 노드 — 지도 hover처럼 그 계보를 밝힌다 */
  focus?: string | null;
  onSelect(id: string): void;
};

export function RiverMap({ site, lang, words, selected, focus, onSelect }: Props) {
  const now = currentMonth();
  const byId = useMemo(() => new Map(site.nodes.map((n) => [n.id, n])), [site]);
  const labels = useMemo(() => new Map(site.nodes.map((n) => [n.id, clip(n.text[lang].title)])), [site, lang]);
  const layout = useMemo(
    () =>
      layoutMap(site, {
        now,
        extent: (id) => {
          const n = byId.get(id)!;
          const kind = tileKind(n);
          return TILE_SIZE[kind] / 2 + 7 + textWidth(labels.get(id) ?? id, LABEL[kind].size) + 8;
        },
      }),
    [site, byId, labels, now],
  );

  const scroller = useRef<HTMLDivElement>(null);
  const view = useSize(scroller);
  const edge = useEdgeScroll(scroller);
  /** 한 화면만큼(의 6할) 그쪽으로 — 가장자리 표시를 누르거나 키보드로 */
  const page = (dir: -1 | 1) => scroller.current?.scrollBy({ left: dir * scroller.current.clientWidth * 0.6, behavior: 'smooth' });

  const content = (layout.laneBottom - layout.laneTop) * ROW_H + LAND_DEPTH;
  const natural = TOP_MIN + content + BOTTOM_MIN;
  /** 화면이 더 높으면 줄들을 세로 가운데로 */
  const top = TOP_MIN + Math.max(0, (view.height - natural) / 2);
  const X = (x: number) => MARGIN.left + x;
  const Y = (lane: number) => top + (lane - layout.laneTop) * ROW_H;
  const width = MARGIN.left + layout.width + MARGIN.right;
  const height = Math.max(view.height, natural);
  const at = useMemo(() => new Map(layout.nodes.map((p) => [p.id, p])), [layout]);
  const maxDepth = Math.max(0, ...layout.regions.map((r) => r.depth));

  const [hover, setHover] = useState<string | null>(null);
  const canHover = useMemo(() => window.matchMedia('(hover: hover)').matches, []);
  // 최근 것부터 보이게 오른쪽 끝에서 시작
  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollLeft = el.scrollWidth;
  }, []);

  const lit = hover ?? focus ?? selected ?? null;
  /** 아무것도 안 골랐을 때 진하게 남길 것: 대표작들의 因·果 계보 */
  const featured = useMemo(() => {
    const ids = site.nodes.filter((n) => n.featured).map((n) => n.id);
    return ids.length ? new Set(ids.flatMap((id) => [...lineage(site, id)])) : null;
  }, [site]);
  /** 진하게 남길 노드: 고른 노드의 因·果 계보 전체 (구역이면 품은 것 전부). 안 골랐으면 대표작 계보 */
  const related = useMemo(() => (lit ? lineage(site, lit) : featured), [site, lit, featured]);
  const dim = (id: string) => related !== null && !related.has(id);

  const pressable = (id: string) => ({
    role: 'button',
    tabIndex: 0,
    'aria-label': byId.get(id)?.text[lang].title ?? id,
    onClick: () => onSelect(id),
    onKeyDown: (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onSelect(id);
      }
    },
    onMouseEnter: () => canHover && setHover(id),
    onMouseLeave: () => setHover(null),
    onFocus: () => setHover(id),
    onBlur: () => setHover(null),
  });

  const shown = hover ? byId.get(hover) : undefined;
  const shownAt = hover ? at.get(hover) : undefined;

  return (
    <>
      <div ref={scroller} className="map-scroll absolute inset-0 overflow-auto">
        <div className="relative" style={{ width, height }}>
          <svg width={width} height={height} className="block select-none" aria-label={words.mapLabel}>
            <TimeRuler layout={layout} X={X} height={height} now={words.now} />

            {/* 구역 = 두께 있는 땅. 바깥부터 그려서 안쪽(한 층 높은 땅)이 위에 */}
            {layout.regions.map((r) => (
              <Land
                key={r.id}
                region={r}
                title={byId.get(r.id)?.text[lang].title ?? r.id}
                pad={22 + (maxDepth - r.depth) * 24}
                X={X}
                Y={Y}
                on={lit === r.id || selected === r.id}
                faded={related !== null && !related.has(r.id)}
                pressable={pressable(r.id)}
              />
            ))}

            {/* 줄기: 노드마다 기간만큼. 굵기 = 영향 */}
            {layout.nodes.map((p) => {
              const kind = tileKind(byId.get(p.id)!);
              return (
                <line
                  key={p.id}
                  x1={X(p.x)}
                  x2={X(p.xEnd)}
                  y1={Y(p.lane)}
                  y2={Y(p.lane)}
                  strokeWidth={kind === 'unfinished' ? 2.5 : riverWidth(p)}
                  strokeLinecap="round"
                  strokeDasharray={kind === 'unfinished' ? '0.5 6' : undefined}
                  className={`transition-opacity duration-200 ${kind === 'activity' ? 'stroke-water-moss' : kind === 'unfinished' ? 'stroke-ink/30' : 'stroke-water'}`}
                  opacity={dim(p.id) ? 0.2 : 1}
                />
              );
            })}

            {/* 緣 */}
            {layout.edges.map((e) => (
              <EdgeLine
                key={`${e.from}→${e.to}`}
                edge={e}
                width={Math.min(riverWidth(at.get(e.from)!), riverWidth(at.get(e.to)!))}
                X={X}
                Y={Y}
                state={related === null ? 'idle' : !(related.has(e.from) && related.has(e.to)) ? 'off' : lit ? 'on' : 'idle'}
              />
            ))}

            {/* 정거장 = 타일 + 이름표 */}
            {layout.nodes.map((p) => {
              const n = byId.get(p.id)!;
              const kind = tileKind(n);
              const on = lit === p.id || selected === p.id;
              return (
                <g
                  key={p.id}
                  transform={`translate(${X(p.x)},${Y(p.lane)})`}
                  className="group cursor-pointer outline-none transition-opacity duration-200"
                  opacity={dim(p.id) ? 0.2 : 1}
                  {...pressable(p.id)}
                >
                  <Tile kind={kind} />
                  {/* 이름표는 줄기 위에 (줄기가 글자 사이로 비치지 않게) */}
                  <text
                    x={TILE_SIZE[kind] / 2 + 5}
                    y={-7}
                    fontSize={LABEL[kind].size}
                    strokeWidth={4}
                    strokeOpacity={0.6}
                    strokeLinejoin="round"
                    paintOrder="stroke"
                    className={`stroke-paper font-serif ${on ? 'fill-seal' : LABEL[kind].cls}`}
                  >
                    {labels.get(p.id)}
                  </text>
                </g>
              );
            })}

            {/* 고른 정거장에 붓 동그라미 */}
            {selected && at.get(selected) && byId.get(selected) && (
              <BrushRing
                key={selected}
                x={X(at.get(selected)!.x)}
                y={Y(at.get(selected)!.lane) + TILE_DEPTH / 2}
                size={TILE_SIZE[tileKind(byId.get(selected)!)]}
              />
            )}
          </svg>

          {/* hover 팝업 (마우스 기기·키보드 포커스) */}
          {shown && shownAt && (
            <div
              role="tooltip"
              className="pointer-events-none absolute z-10 w-72 border border-ink/15 bg-paper p-3 text-sm shadow-sm"
              style={{ left: X(shownAt.x) + 12, top: Y(shownAt.lane) + 18 }}
            >
              <p className="font-serif">{shown.text[lang].title}</p>
              <p className="mt-0.5 text-xs text-ink-faint">
                {[formatPeriod(shown.period, words.ongoing), shown.text[lang].context, shown.unfinished && words.unfinished]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
              {shown.text[lang].summary && <p className="mt-2 text-ink-soft">{shown.text[lang].summary}</p>}
            </div>
          )}
        </div>
      </div>

      <EdgeHint side="left" show={edge.canLeft} active={edge.moving === -1} label={words.earlier} onPress={() => page(-1)} />
      <EdgeHint side="right" show={edge.canRight} active={edge.moving === 1} label={words.later} onPress={() => page(1)} />
      <Legend words={words} />
    </>
  );
}

type EdgeHintProps = { side: 'left' | 'right'; show: boolean; active: boolean; label: string; onPress(): void };

/**
 * 가장자리 표시: 그쪽으로 더 있으면 지도가 종이 속으로 바래 들어가고 화살표가 뜬다.
 * 마우스를 끝에 두면 흐르고(useEdgeScroll), 화살표를 누르면 한 화면쯤 건너뛴다 (터치·키보드)
 */
function EdgeHint({ side, show, active, label, onPress }: EdgeHintProps) {
  const left = side === 'left';
  return (
    <div
      aria-hidden={!show}
      className={`pointer-events-none absolute inset-y-0 z-[5] w-24 from-paper to-transparent transition-opacity duration-300 ${
        left ? 'left-0 bg-linear-to-r' : 'right-0 bg-linear-to-l'
      } ${show ? 'opacity-100' : 'opacity-0'}`}
    >
      <button
        {...{ [EDGE_HINT_ATTR]: '' }}
        type="button"
        aria-label={label}
        tabIndex={show ? 0 : -1}
        onClick={onPress}
        className={`absolute top-1/2 grid size-10 -translate-y-1/2 place-items-center rounded-full border bg-paper/90 transition-colors ${
          left ? 'left-3' : 'right-3'
        } ${show ? 'pointer-events-auto' : 'pointer-events-none'} ${
          active ? 'border-seal text-seal' : 'border-ink/20 text-ink-soft hover:text-ink'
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
          {i % 2 === 1 && <rect x={X(y.x)} y={0} width={y.width} height={height} className="fill-ink/[0.025]" />}
          <text x={X(y.x) + 8} y={ruler - 20} className="fill-ink-soft font-serif text-[15px] tracking-[0.3em]">
            {y.year}
          </text>
        </g>
      ))}
      <line x1={X(0)} x2={X(layout.width)} y1={ruler} y2={ruler} className="stroke-ink/20" />
      {layout.months.map((x, i) => (
        <line key={i} x1={X(x)} x2={X(x)} y1={ruler} y2={ruler + (i % 12 === 0 ? 8 : 3)} className="stroke-ink/30" />
      ))}
      <g transform={`translate(${X(layout.nowX)},${ruler})`}>
        <path d="M0,0 L-5,-9 L5,-9 Z" className="fill-seal" />
        <text x={-8} y={-14} textAnchor="end" className="fill-seal font-serif text-[11px] tracking-widest">
          {now}
        </text>
      </g>
    </g>
  );
}

type LandProps = {
  region: PlacedRegion;
  title: string;
  pad: number;
  X(x: number): number;
  Y(lane: number): number;
  on: boolean;
  faded: boolean;
  pressable: object;
};

/** 구역 땅: 윗면 + 아래로 보이는 옆면(두께). 안쪽 구역은 색이 한 톤 진한 '높은 땅' */
function Land({ region: r, title, pad, X, Y, on, faded, pressable }: LandProps) {
  const x = X(r.x) - 10;
  const y = Y(r.laneTop) - pad;
  const w = X(r.xEnd) - X(r.x) + 20;
  const h = Y(r.laneBottom) - Y(r.laneTop) + pad * 2;
  const high = r.depth >= 2;
  return (
    <g className="transition-opacity duration-200" opacity={faded ? 0.55 : 1}>
      <rect x={x} y={y + LAND_DEPTH} width={w} height={h} rx={20} className={high ? 'fill-land-high-side' : 'fill-land-side'} />
      <rect
        x={x}
        y={y}
        width={w}
        height={h}
        rx={20}
        className={`${high ? 'fill-land-high' : 'fill-land'} ${on ? 'stroke-seal' : 'stroke-none'}`}
        strokeWidth={1.5}
      />
      <g {...pressable} className="cursor-pointer outline-none">
        <text x={x + 16} y={y + 19} className={`font-serif text-[13px] tracking-[0.35em] ${on ? 'fill-seal' : 'fill-moss'}`}>
          {title}
        </text>
      </g>
    </g>
  );
}

/** 두께 있는 타일: 옆면을 아래에 깔고 윗면을 얹는다. 올리면 윗면이 살짝 눌림 */
function Tile({ kind }: { kind: TileKind }) {
  const s = TILE_SIZE[kind];
  const round = kind === 'activity' ? s / 2 : 4;
  const [top, side] = {
    featured: ['fill-seal', 'fill-seal-deep'],
    project: ['fill-indigo', 'fill-indigo-deep'],
    activity: ['fill-moss', 'fill-moss-deep'],
    unfinished: ['fill-paper stroke-ink-faint', 'fill-paper-deep'],
  }[kind];
  return (
    <>
      <rect x={-s / 2} y={-s / 2 + TILE_DEPTH} width={s} height={s} rx={round} className={side} />
      <rect
        x={-s / 2}
        y={-s / 2}
        width={s}
        height={s}
        rx={round}
        className={`${top} transition-transform duration-150 group-hover:translate-y-[1.5px] group-focus:translate-y-[1.5px]`}
        strokeWidth={kind === 'unfinished' ? 1.25 : 0}
        strokeDasharray={kind === 'unfinished' ? '2.5 2' : undefined}
      />
    </>
  );
}

type EdgeProps = {
  edge: PlacedEdge;
  width: number;
  X(x: number): number;
  Y(lane: number): number;
  state: 'idle' | 'on' | 'off';
};

/** 緣 한 가닥. 이어가는 것은 줄기처럼, 갈래·병합은 가는 곡선, 파생은 점선, 멀리 가는 갈래는 더 옅게 */
function EdgeLine({ edge: e, width, X, Y, state }: EdgeProps) {
  const [x1, y1, x2, y2] = [X(e.x1), Y(e.lane1), X(e.x2), Y(e.lane2)];
  const spawn = e.kind === 'spawn';
  const far = e.shape === 'branch' && x2 - x1 > 240;
  const d =
    e.shape === 'continue'
      ? `M${x1},${y1} H${x2}`
      : e.shape === 'hop'
        ? `M${x1},${y1} C${x1 + 40},${y1 - ROW_H * 0.6} ${x2 - 40},${y2 - ROW_H * 0.6} ${x2},${y2}`
        : `M${x1},${y1} C${(x1 + x2) / 2},${y1} ${(x1 + x2) / 2},${y2} ${x2},${y2}`;
  const stroke =
    e.shape === 'continue'
      ? { w: width, cls: 'stroke-water' }
      : { w: state === 'on' ? 2.25 : far ? 1 : 1.6, cls: state === 'on' ? 'stroke-indigo' : far ? 'stroke-indigo/20' : 'stroke-indigo/55' };
  return (
    <path
      d={d}
      fill="none"
      strokeWidth={stroke.w}
      strokeLinecap="round"
      strokeDasharray={spawn ? '5 4' : undefined}
      className={`transition-opacity duration-200 ${stroke.cls}`}
      opacity={state === 'off' ? 0.15 : 1}
    />
  );
}

/** 붓으로 한 번 그은 듯한 동그라미 — 살짝 일그러지고 끝이 겹친다 */
function BrushRing({ x, y, size }: { x: number; y: number; size: number }) {
  const rx = size / 2 + 11;
  const ry = size / 2 + 8;
  const points = Array.from({ length: 41 }, (_, i) => {
    const t = i / 40;
    const angle = -Math.PI * 0.62 + t * Math.PI * 2.18;
    const wobble = 1 + 0.06 * Math.sin(t * 9) + 0.08 * t;
    return [x + Math.cos(angle) * rx * wobble, y + Math.sin(angle) * ry * wobble];
  });
  const d = points.map(([px, py], i) => `${i ? 'L' : 'M'}${px.toFixed(1)},${py.toFixed(1)}`).join(' ');
  return (
    <path d={d} pathLength={1} fill="none" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" className="brush-ring pointer-events-none stroke-seal" />
  );
}

/** 지도표 (대동여지도 범례처럼) — 왼쪽 아래에 떠 있다 */
function Legend({ words }: { words: Words }) {
  const t = words.legend;
  const item = (key: string, mark: ReactNode, label: string) => (
    <li key={key} className="flex items-center gap-2">
      <svg width={30} height={22} className="overflow-visible" aria-hidden>
        <g transform="translate(15,9)">{mark}</g>
      </svg>
      {label}
    </li>
  );
  const line = (dash?: string) => <line x1={-13} x2={13} y1={2} y2={2} strokeWidth={1.6} strokeDasharray={dash} className="stroke-indigo/70" />;
  return (
    <section
      aria-label={t.title}
      className="fixed bottom-4 left-4 z-10 flex max-w-[calc(100vw-2rem)] flex-wrap items-center gap-x-5 gap-y-1.5 rounded-[3px] border border-ink/10 bg-paper/90 px-4 py-2 text-xs text-ink-soft sm:left-6"
    >
      <h2 className="font-serif tracking-[0.3em] text-ink-faint">{t.title}</h2>
      <ul className="flex flex-wrap gap-x-5 gap-y-2">
        {item('featured', <Tile kind="featured" />, t.featured)}
        {item('project', <Tile kind="project" />, t.project)}
        {item('activity', <Tile kind="activity" />, t.activity)}
        {item('unfinished', <Tile kind="unfinished" />, t.unfinished)}
        {item(
          'region',
          <>
            <rect x={-13} y={-5} width={26} height={14} rx={5} className="fill-land-side" />
            <rect x={-13} y={-8} width={26} height={14} rx={5} className="fill-land" />
          </>,
          t.region,
        )}
        {item('flow', line(), t.flow)}
        {item('spawn', line('5 4'), t.spawn)}
      </ul>
    </section>
  );
}

/** 줄기 굵기 = 영향. 하류가 많을수록 굵게 (미나르 행군도처럼) */
const riverWidth = (p: PlacedNode) => 3 + Math.min(6, Math.sqrt(p.reach) * 2);

/** id의 因(상류 전부) · 果(하류 전부). 구역이면 품은 것 전부 */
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

/** 대략 글자 폭: 한글·한자 1em, 나머지 0.56em, 공백 0.3em */
function units(ch: string) {
  if (/[ᄀ-ᇿ⺀-鿿가-힯豈-﫿]/.test(ch)) return 1;
  return ch === ' ' ? 0.3 : 0.56;
}
const textWidth = (text: string, size: number) => [...text].reduce((w, ch) => w + units(ch), 0) * size;

function clip(title: string) {
  let w = 0;
  let out = '';
  for (const ch of title) {
    w += units(ch);
    if (w > LABEL_MAX) return `${out.trimEnd()}…`;
    out += ch;
  }
  return out;
}
