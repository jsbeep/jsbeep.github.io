import { memo, useCallback, useEffect, useId, useLayoutEffect, useMemo, useReducer, useRef, useState } from 'react';
import type { Lang } from '../../core/model';
import { lineage } from '../../core/lineage';
import { formatPeriod } from '../../core/month';
import { layoutRows, type RowLayout, type RowLine } from '../../core/rows';
import type { Site, SiteNode } from '../../core/site';
import { StackTags } from '../StackTags';
import { useMedia } from '../useMedia';
import type { Words } from '../words';
import { kindOf } from './HoverPreview';

/** 이 폭 아래에선 가로 지도(RiverMap) 대신 폰 지도 */
export const PHONE_QUERY = '(max-width: 639px)';

/** 칸 폭 · 거터 왼쪽 여백 · 거터와 글 사이 */
const LANE_W = 13;
const PAD_L = 16;
const PAD_R = 12;
/** 닫은 뒤 그 노드의 緣이 진하게 남는 시간 */
const AFTERGLOW_MS = 1400;

type Props = {
  site: Site;
  lang: Lang;
  words: Words;
  /** 모달로 연 노드 */
  selected?: string;
  onSelect(id: string): void;
};

type Item = { type: 'year'; year: string } | { type: 'row'; id: string; row: number; lane: number };

/** 줄의 무게 (12-08): 대표 = 카드 · 깊은 글 = 칩 + 요약 · 나머지 = 한 줄. 깊이는 core/depth.ts가 글에서 센다 */
type Weight = 'card' | 'chip' | 'line';
const weightOf = (n: SiteNode): Weight => (kindOf(n) === 'featured' ? 'card' : n.depth === 'deep' ? 'chip' : 'line');

/**
 * 폰 지도 — 세로 git graph. 위가 최근, 왼쪽 거터에 칸(세로 줄)과 緣, 오른쪽에 노드.
 * 배치는 core/rows.ts(욕심껏 칸 잡기). 줄 높이는 무게마다 달라서, 점 자리는 그린 뒤 이름 줄을 재서 정한다.
 * PC 지도와 같은 부품을 쓴다 (12-08 톤 맞추기): 대표 = 미리보기 카드 · 깊은 글 = 두께 있는 알약 칩 · 연도 = 흰 알약(구역 태그 말투).
 * 구역 땅 · 처음 쓴 기술 · 시간 자 · 보기 패널 · 미리보기는 없다. 누르면 바로 크게보기 (폰에선 아래에서 올라오는 시트).
 * 왼쪽 거터를 누르면 그 줄 아래에 흘러든 것(緣 메모)이 아코디언으로 펼쳐진다 — PC의 선 올리기(緣 메모)를 폰에선 누르기로.
 * 안쪽 스크롤 없이 페이지와 같이 내려간다 (폰에서 스크롤 안의 스크롤은 갇히기 쉬워서).
 * 감싼 상자는 overflow-hidden 말고 clip이어야 연도 알약이 붙는다 (hidden은 sticky를 가둔다).
 */
export function PhoneMap({ site, lang, words, selected, onSelect }: Props) {
  const layout = useMemo(() => layoutRows(site.nodes, site.edges), [site]);
  const byId = useMemo(() => new Map(site.nodes.map((n) => [n.id, n])), [site]);
  const calm = useMedia('(prefers-reduced-motion: reduce)');

  /** 해가 바뀌는 줄 앞에 연도 머리 */
  const items = useMemo(() => {
    const items: Item[] = [];
    let year = '';
    for (const r of layout.rows) {
      const from = byId.get(r.id)!.period.from.slice(0, 4);
      if (from !== year) items.push({ type: 'year', year: (year = from) });
      items.push({ type: 'row', ...r });
    }
    return items;
  }, [layout, byId]);

  const X = (lane: number) => PAD_L + lane * LANE_W;
  const gutter = PAD_L + Math.max(0, layout.lanes - 1) * LANE_W + PAD_R;

  /** 그린 뒤 잰다: 줄마다 점 높이(이름 줄 가운데) · 전체 높이. 글꼴이 늦게 오거나 폭이 바뀌면 다시 */
  const list = useRef<HTMLOListElement>(null);
  /** dots = 점 높이 · ends = 이름(칩 · 카드 제목) 왼쪽 끝 — 점에서 이름까지 잇는 점선(Tether)이 닿는 곳 */
  /** labels = 줄마다 '흘러든 것' 글자 (가운데 높이 · 왼쪽 끝) — 옆 선에서 잇는 점선이 닿는 곳 */
  const [ys, setYs] = useState<Measured>({ dots: [], ends: [], labels: [], height: 0 });
  useLayoutEffect(() => {
    const el = list.current;
    if (!el) return;
    const measure = () => {
      const box = el.getBoundingClientRect();
      const dots: number[] = [];
      const ends: number[] = [];
      for (const t of el.querySelectorAll<HTMLElement>('[data-dot]')) {
        const r = t.getBoundingClientRect();
        dots[Number(t.dataset.dot)] = Math.round(r.top + r.height / 2 - box.top);
        ends[Number(t.dataset.dot)] = Math.round(r.left - box.left);
      }
      const labels: Point[] = [];
      for (const t of el.querySelectorAll<HTMLElement>('[data-inflow-label]')) {
        const r = t.getBoundingClientRect();
        labels[Number(t.dataset.inflowLabel)] = { x: Math.round(r.left - box.left), y: Math.round(r.top + r.height / 2 - box.top) };
      }
      const next = { dots, ends, labels, height: el.offsetHeight };
      // 그대로면 안 바꾼다 — ResizeObserver는 높이가 조금만 바뀌어도 불리니까 (다시 그리기를 아끼려고)
      setYs((prev) => (sameYs(prev, next) ? prev : next));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [items, lang]);

  /** 모달로 연 노드가 화면 밖이면 그 줄을 가운데로 — 닫았을 때 그 자리에 있게 */
  useLayoutEffect(() => {
    const el = selected ? list.current?.querySelector(`[data-id="${CSS.escape(selected)}"]`) : null;
    if (!el) return;
    const r = el.getBoundingClientRect();
    if (r.top < 0 || r.bottom > window.innerHeight) el.scrollIntoView({ block: 'center', behavior: 'instant' });
  }, [selected]);

  /** 연 노드 — 닫은 뒤에도 잠깐 (어디서 왔고 어디로 갔는지 한 번 더 보이게) */
  const [after, setAfter] = useState<string | null>(null);
  const was = useRef(selected);
  useEffect(() => {
    const prev = was.current;
    was.current = selected;
    if (!prev || selected) {
      setAfter(null);
      return;
    }
    setAfter(prev);
    const t = window.setTimeout(() => setAfter(null), AFTERGLOW_MS);
    return () => window.clearTimeout(t);
  }, [selected]);
  const focus = selected ?? after;

  /**
   * 흘러든 것 펼치기 (12-08): 거터(점·선 자리)를 누르면 그 줄 바로 아래에 흘러든 緣(어디서 · 무엇을 가져왔나)이
   * 아코디언으로 펼쳐진다. 하나만 (라디오처럼) — 다른 줄을 누르면 앞의 것이 **다 접힌 뒤** 새 줄이 펼쳐진다.
   * 앞의 것이 위에 있으면 접히는 만큼 누른 줄이 따라 올라간다 (사용자가 고름 — 접히는 게 보이니 자연스럽다).
   * 같은 줄을 다시 누르면 접힌다.
   * 펼친 동안: 점 → 이름 점선, 바로 옆 선 → '흘러든 것' 점선, 그 노드의 계보(위아래 끝까지) 밖은 흐리게.
   * (계보 줄마다 메모 · 거터 넓히기는 해 보고 뺐다 — 한눈에 안 읽혀서)
   */
  const [fold, dispatch] = useReducer(foldStep, { open: null, closing: null, next: null });
  const { open, closing } = fold;
  const rowOf = useMemo(() => new Map(layout.rows.map((r) => [r.id, r.row])), [layout]);
  /** 흐리기는 접히는 동안에도 앞의 것 기준으로 (접힘이 끝나고 새 줄이 펼쳐질 때 바뀐다) */
  const shown = open ?? closing;
  const traced = useMemo(() => (shown && byId.has(shown) ? lineage(site, shown) : null), [site, byId, shown]);
  // 줄(Row)은 memo — 넘기는 함수가 그대로여야 아코디언이 움직이는 동안 줄을 다시 안 그린다 (선 · 점 SVG만 다시)
  const onClosed = useCallback((id: string) => dispatch({ type: 'closed', id }), []);
  // 접힘이 끝났다는 신호(transitionend)가 안 오는 경우 (이미 닫혀 있었다 · 탭이 숨겨졌다)
  useEffect(() => {
    if (!closing) return;
    const t = window.setTimeout(() => dispatch({ type: 'closed', id: closing }), FOLD_MS.close + 80);
    return () => window.clearTimeout(t);
  }, [closing]);

  /** 줄 id → 흘러든 緣 (가까운 줄부터). 접힐 때도 내용이 남아 있어야 닫히는 동안 보이니까 전부 미리 */
  const inflows = useMemo(() => {
    const out = new Map<string, Inflow[]>();
    for (const l of layout.lines) {
      const edge = site.edges.find((e) => e.from === l.from && e.to === l.to);
      const list = out.get(l.to) ?? [];
      list.push({ id: l.from, title: byId.get(l.from)!.text[lang].title, spawn: l.kind === 'spawn', took: edge?.took[lang] ?? '' });
      out.set(l.to, list);
    }
    return out;
  }, [layout, site, byId, lang]);

  /** 흘러든 것이 있는 줄 (= 아코디언이 있는 줄). 없는 줄은 접을 게 없으니 기다리지 않고 바로 바꾼다 */
  const panels = useMemo(() => new Set(inflows.keys()), [inflows]);
  const toggle = useCallback((id: string) => dispatch({ type: 'tap', id, calm, panels }), [calm, panels]);

  const Y = (row: number) => ys.dots[row];
  const ready = ys.dots.length === layout.rows.length;

  return (
    // 브라우저 자체 스크롤 붙잡기(overflow-anchor)는 끈다 — Safari엔 원래 없어서, 어느 브라우저든 같게 (접히면 아래 줄이 따라 올라간다)
    <div className="relative [overflow-anchor:none]">
      <ol ref={list} aria-label={words.mapLabelPhone}>
        {items.map((it) =>
          it.type === 'year' ? (
            // 연도 = 선(거터) 위에 얹은 흰 알약 — 위에 붙어도 글을 안 가린다 (PC 구역 태그 말투)
            <li key={`y${it.year}`} aria-hidden className="pointer-events-none sticky top-2 z-10 pt-3 pb-1 pl-2">
              <span className="inline-block rounded-full border border-line bg-paper px-2 py-0.5 text-[11px] font-semibold text-ink-soft tabular-nums shadow-[0_2px_8px_-4px_rgb(0_0_0/0.18)]">
                {it.year}
              </span>
            </li>
          ) : (
            <Row
              key={it.id}
              row={it.row}
              node={byId.get(it.id)!}
              lang={lang}
              words={words}
              gutter={gutter}
              on={selected === it.id}
              calm={calm}
              open={open === it.id}
              dim={!!traced && !traced.has(it.id)}
              inflow={inflows.get(it.id) ?? NO_INFLOW}
              onSelect={onSelect}
              onToggle={toggle}
              onClosed={onClosed}
            />
          ),
        )}
      </ol>
      {/* 거터: 줄 목록 위에 겹쳐 그린다 (고른 줄의 바탕이 선을 가리지 않게). 누르기는 아래 줄이 받는다 */}
      {ready && (
        // overflow-visible: 점에서 이름까지 잇는 점선은 거터 밖까지 그린다
        <svg width={gutter} height={ys.height} aria-hidden className="pointer-events-none absolute top-0 left-0 overflow-visible">
          {layout.lines.map((l) => {
            // 펼친 줄이 있으면: 그 줄로 흘러든 緣 = 가장 진하게 · 계보 안 = 중간 · 밖 = 거의 지움.
            // 없으면: 연(또는 막 닫은) 노드의 緣만 진하게
            const tone = !traced
              ? focus === l.from || focus === l.to
                ? 'lit'
                : 'base'
              : l.to === open
                ? 'lit'
                : traced.has(l.from) && traced.has(l.to)
                  ? 'kin'
                  : 'off';
            const lit = tone === 'lit';
            return (
              <path
                key={`${l.from}→${l.to}`}
                d={linePath(l, X, Y)}
                fill="none"
                strokeWidth={lit ? 2 : 1.5}
                strokeLinecap="round"
                strokeDasharray={l.kind === 'spawn' ? '3 3' : undefined}
                className={`transition-colors duration-500 ${LINE_TONE[tone]}`}
              />
            );
          })}
          {layout.rows.map((r) => (
            <Dot
              key={r.id}
              node={byId.get(r.id)!}
              x={X(r.lane)}
              y={Y(r.row)}
              on={selected === r.id || open === r.id}
              dim={!!traced && !traced.has(r.id)}
            />
          ))}
          {open && rowOf.has(open) && (
            <>
              {/* 점 → 이름 */}
              <Tether
                key={open}
                x1={X(layout.rows[rowOf.get(open)!].lane) + 12}
                x2={(ys.ends[rowOf.get(open)!] ?? gutter) - 5}
                y={Y(rowOf.get(open)!)}
              />
              {/* 바로 옆 선 → '흘러든 것' (펼쳐지기 시작하고 조금 뒤에) */}
              {ys.labels[rowOf.get(open)!] && (
                <Tether
                  key={`label-${open}`}
                  {...labelTether(ys.labels[rowOf.get(open)!], layout, X, Y, traced, layout.rows[rowOf.get(open)!].lane)}
                  delay={120}
                />
              )}
            </>
          )}
        </svg>
      )}
    </div>
  );
}

const NO_INFLOW: Inflow[] = [];

/** 아코디언 시간 (ms) — 접기 다음에 펼치기라 둘을 합쳐도 굼뜨지 않게 짧게 */
const FOLD_MS = { close: 200, open: 250 };

type Point = { x: number; y: number };
type Measured = { dots: number[]; ends: number[]; labels: Point[]; height: number };

/** 잰 값이 그대로인가 */
function sameYs(a: Measured, b: Measured): boolean {
  const same = (p: readonly number[], q: readonly number[]) => p.length === q.length && p.every((v, i) => v === q[i]);
  return (
    a.height === b.height &&
    same(a.dots, b.dots) &&
    same(a.ends, b.ends) &&
    a.labels.length === b.labels.length &&
    a.labels.every((p, i) => p?.x === b.labels[i]?.x && p?.y === b.labels[i]?.y)
  );
}

/**
 * 펼치기 상태. open = 펼쳤거나 펼쳐지는 줄 · closing = 접히는 중인 줄 · next = 접힘이 끝나면 펼칠 줄.
 * 동작 줄이기면 기다리지 않고 바로 바꾼다
 */
type Fold = { open: string | null; closing: string | null; next: string | null };
type FoldAction = { type: 'tap'; id: string; calm: boolean; panels: ReadonlySet<string> } | { type: 'closed'; id: string };

function foldStep(s: Fold, a: FoldAction): Fold {
  if (a.type === 'closed') return s.closing === a.id ? { open: s.next, closing: null, next: null } : s;
  const { id } = a;
  // 동작 줄이기 · 지금 연 줄에 아코디언이 없다(흘러든 것 없음) → 접는 걸 기다릴 것 없이 바로
  if (a.calm || (s.open && !a.panels.has(s.open))) return { open: s.open === id ? null : id, closing: null, next: null };
  if (s.closing) {
    if (id === s.closing) return { open: id, closing: null, next: null }; // 접히던 걸 다시 누름 → 도로 펼침
    return { ...s, next: s.next === id ? null : id }; // 기다리는 줄을 바꾸거나 (같은 줄이면) 취소
  }
  if (!s.open) return { open: id, closing: null, next: null };
  if (s.open === id) return { open: null, closing: id, next: null };
  return { open: null, closing: s.open, next: id };
}

/**
 * '흘러든 것' 점선: 글자 왼쪽에서, 그 높이에 지나가는 선 가운데 글자에 가장 가까운 것까지.
 * 계보 안 선을 먼저 고르고 (흐린 계보 밖 선에서 시작하면 끊겨 보여서), 없으면 아무 선, 그것도 없으면 이 노드의 칸
 */
function labelTether(
  label: Point,
  layout: RowLayout,
  X: (lane: number) => number,
  Y: (row: number) => number,
  traced: ReadonlySet<string> | null,
  ownLane: number,
): { x1: number; x2: number; y: number } {
  const x2 = label.x - 6;
  const near = (lines: RowLine[]) =>
    lines.reduce<number | null>((best, l) => {
      const x = lineXAt(l, X, Y, label.y);
      return x !== null && x < x2 - 8 && (best === null || x > best) ? x : best;
    }, null);
  const kin = traced ? layout.lines.filter((l) => traced.has(l.from) && traced.has(l.to)) : [];
  const x = near(kin) ?? near(layout.lines) ?? X(ownLane);
  return { x1: x + 4, x2, y: label.y };
}

/** 緣 선이 높이 y에서 지나가는 x (linePath와 같은 모양). 그 높이를 안 지나면 null */
function lineXAt(l: RowLine, X: (lane: number) => number, Y: (row: number) => number, y: number): number | null {
  const [x1, y1, x2, y2] = [X(l.lane1), Y(l.row1), X(l.lane2), Y(l.row2)];
  if (y < y1 || y > y2) return null;
  if (l.row2 - l.row1 === 1) return curveXAt(x1, y1, x2, y2, y);
  const xv = X(l.via);
  const [ya, yb] = [Y(l.row1 + 1), Y(l.row2 - 1)];
  if (y <= ya) return curveXAt(x1, y1, xv, ya, y);
  if (y >= yb) return curveXAt(xv, yb, x2, y2, y);
  return xv;
}

/** linePath의 곡선(C x1,ym x2,ym x2,y2) 위 높이 y의 x — y가 t에 따라 늘기만 해서 반 가르기로 찾는다 */
function curveXAt(x1: number, y1: number, x2: number, y2: number, y: number): number {
  if (x1 === x2) return x1;
  const ym = (y1 + y2) / 2;
  const at = (t: number, a: number, b: number, c: number, d: number) =>
    (1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t ** 2 * c + t ** 3 * d;
  let [lo, hi] = [0, 1];
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    if (at(mid, y1, ym, ym, y2) < y) lo = mid;
    else hi = mid;
  }
  return at((lo + hi) / 2, x1, x1, x2, x2);
}

/** 선 톤: lit = 펼친 줄로 흘러든 緣 · 연 노드의 緣 / kin = 펼친 줄의 계보 안 / off = 계보 밖 / base = 평소 */
const LINE_TONE = { lit: 'stroke-ink/80', kin: 'stroke-ink/45', off: 'stroke-ink/10', base: 'stroke-ink/30' } as const;

/**
 * 점선 하나 (점 → 이름 · 옆 선 → '흘러든 것'). 펼칠 때 왼쪽에서 오른쪽으로 그어진다 (그어지는 건 마스크 안의 실선 하나만 움직인다 — 점선 간격은 그대로).
 * 가로선이라 높이가 0인 상자 → 마스크 범위는 직접 준다 (userSpaceOnUse)
 */
function Tether({ x1, x2, y, delay = 0 }: { x1: number; x2: number; y: number; delay?: number }) {
  const id = useId();
  if (x2 - x1 < 4) return null;
  const d = `M${x1},${y} H${x2}`;
  return (
    <g>
      <mask id={id} maskUnits="userSpaceOnUse" x={x1 - 2} y={y - 4} width={x2 - x1 + 4} height={8}>
        <path
          d={d}
          pathLength={1}
          fill="none"
          stroke="white"
          strokeWidth={4}
          strokeDasharray="1 1"
          className="tether-draw"
          style={delay ? { animationDelay: `${delay}ms` } : undefined}
        />
      </mask>
      <path d={d} mask={`url(#${id})`} fill="none" strokeWidth={1.25} strokeDasharray="2 3" strokeLinecap="round" className="stroke-ink/70" />
    </g>
  );
}

/** 흘러든 緣 하나 — 어디서(id · 이름) · 파생인가 · 가져온 것 (메모는 하류 글의 took) */
type Inflow = { id: string; title: string; spawn: boolean; took: string };

type RowProps = {
  row: number;
  node: SiteNode;
  lang: Lang;
  words: Words;
  gutter: number;
  on: boolean;
  calm: boolean;
  /** 흘러든 것을 펼쳤나 */
  open: boolean;
  /** 펼친 줄이 있는데 이 줄은 그 계보 밖 */
  dim: boolean;
  inflow: Inflow[];
  onSelect(id: string): void;
  onToggle(id: string): void;
  /** 접힘 애니메이션이 끝났다 */
  onClosed(id: string): void;
};

/**
 * 한 줄. 왼쪽 거터(점·선 자리)를 누르면 흘러든 것을 펼치고 접는다, 나머지를 누르면 크게보기.
 * 몸은 무게(weightOf)마다 다르다. 점은 data-dot이 붙은 이름 줄 가운데에 찍힌다
 */
const Row = memo(function Row({ row, node, lang, words, gutter, on, calm, open, dim, inflow, onSelect, onToggle, onClosed }: RowProps) {
  const t = node.text[lang];
  const panel = `inflow-${row}`;
  return (
    <li data-row-id={node.id} className="relative">
      <div className={`transition-opacity duration-300 ${dim ? 'opacity-35' : ''}`}>
        <Body row={row} node={node} lang={lang} words={words} gutter={gutter} on={on} calm={calm} onSelect={onSelect} />
      </div>
      {/*
        아코디언: grid 줄 0fr ↔ 1fr로 높이를 잇는다 (height: auto는 애니메이션이 안 돼서).
        닫혀도 내용은 남겨 둔다 — 접히는 동안 보이게. 닫히면 inert (눌리지도 읽히지도 않게).
        흘러든 것이 없으면 아예 안 그린다 (12-09) — 점을 누르면 계보 흐리기 · 점 → 이름 점선만
      */}
      {inflow.length > 0 && (
        <div
          id={panel}
          inert={!open}
          onTransitionEnd={(e) => {
            if (!open && e.target === e.currentTarget && e.propertyName === 'grid-template-rows') onClosed(node.id);
          }}
          className={`grid transition-[grid-template-rows] ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none ${
            open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'
          }`}
          style={{ transitionDuration: `${open ? FOLD_MS.open : FOLD_MS.close}ms` }}
        >
          <div className="min-h-0 overflow-hidden">
            <div
              className={`pr-4 pb-3 transition-opacity motion-reduce:transition-none ${open ? 'opacity-100' : 'opacity-0'}`}
              style={{ paddingLeft: gutter + 7, transitionDuration: `${open ? FOLD_MS.open : FOLD_MS.close}ms` }}
            >
              {/* data-inflow-label: 옆 선에서 여기까지 점선 (지도가 잰다) */}
              <p data-inflow-label={row} className="w-fit text-[11px] font-semibold text-ink-mute">
                {words.upstream}
              </p>
              <ul className="mt-1.5 space-y-1 border-l-2 border-line pl-3">
                {inflow.map((f) => (
                  <li key={f.id}>
                    {/* 누르면 그 노드 크게보기 (크게보기의 흘러든 것 목록과 같은 동작) */}
                    <button type="button" onClick={() => onSelect(f.id)} className="block w-full py-0.5 text-left text-[13px] leading-snug">
                      <span className="font-medium text-ink">{f.title}</span>
                      {f.spawn && <span className="ml-1.5 text-[11px] text-ink-mute">{words.filter.spawn}</span>}
                      {f.took && <span className="mt-0.5 block text-[12px] text-ink-soft">{f.took}</span>}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}
      {/* 거터 = 펼치기 스위치. 크게보기 버튼 위에 겹친다 (선 그림은 누르기를 안 받는다) */}
      <button
        type="button"
        aria-label={inflow.length ? words.trace.open(t.title) : words.trace.focus(t.title)}
        aria-expanded={inflow.length ? open : undefined}
        aria-pressed={inflow.length ? undefined : open}
        aria-controls={inflow.length ? panel : undefined}
        onClick={() => onToggle(node.id)}
        className="absolute inset-y-0 left-0 z-[1] cursor-pointer outline-none focus-visible:bg-ink/5 active:bg-ink/5"
        style={{ width: gutter - 8 }}
      />
    </li>
  );
});

type BodyProps = { row: number; node: SiteNode; lang: Lang; words: Words; gutter: number; on: boolean; calm: boolean; onSelect(id: string): void };

/** 줄의 몸 — 무게마다: 대표 카드 · 깊은 글 칩 · 한 줄 */
function Body({ row, node, lang, words, gutter, on, calm, onSelect }: BodyProps) {
  const kind = kindOf(node);
  const t = node.text[lang];
  const weight = weightOf(node);
  const period = formatPeriod(node.period, words.ongoing);
  const tag = kind !== 'project' && kind !== 'featured' ? words.kinds[kind] : '';
  const button = {
    type: 'button' as const,
    'data-id': node.id,
    'aria-current': on || undefined,
    onClick: () => onSelect(node.id),
  };

  if (weight === 'card') {
    const meta = [period, node.team && words.team(node.team)].filter(Boolean).join(' · ');
    return (
      <div className="py-2 pr-3" style={{ paddingLeft: gutter - 6 }}>
        {/* 대표 카드 · 미리보기 카드와 같은 말투: 흰 카드 + 아래 두께 */}
        <button
          {...button}
          className={`block w-full rounded-2xl border bg-paper px-3 py-3 text-left shadow-[0_4px_0_var(--color-line)] transition-[translate,box-shadow] duration-150 active:translate-y-0.75 active:shadow-[0_1px_0_var(--color-line)] ${
            on ? 'border-ink' : 'border-line'
          }`}
        >
          <span data-dot={row} className="flex items-baseline justify-between gap-2">
            <span className="truncate text-[15px] font-semibold text-ink">{t.title}</span>
            <span className="shrink-0 text-[11px] font-medium text-ink-mute">{words.kinds.featured}</span>
          </span>
          <span className="mt-0.5 block text-[11px] text-ink-mute tabular-nums">{meta}</span>
          {node.cover && <Cover {...node.cover} calm={calm} />}
          {t.summary && <span className="mt-2.5 line-clamp-2 block text-[13px] leading-snug text-ink-soft">{t.summary}</span>}
          <StackTags stack={node.stack.slice(0, 4)} className="mt-2.5" />
        </button>
      </div>
    );
  }

  if (weight === 'chip') {
    const meta = [period, tag].filter(Boolean).join(' · ');
    return (
      <button
        {...button}
        className={`block w-full py-2.5 pr-4 text-left transition-colors active:bg-surface ${on ? 'bg-surface' : ''}`}
        style={{ paddingLeft: gutter - 6 }}
      >
        {/* PC 지도 칩과 같은 알약 + 아래 두께 */}
        <span
          data-dot={row}
          className={`inline-flex h-7 max-w-full items-center rounded-full border px-3 text-[14px] shadow-[0_3px_0_var(--color-chip-side)] ${CHIP_TONE[kind]}`}
        >
          <span className="truncate">{t.title}</span>
        </span>
        {t.summary && <span className="mt-1.5 line-clamp-2 block pl-[13px] text-[13px] leading-snug text-ink-soft">{t.summary}</span>}
        <span className="mt-1 block pl-[13px] text-[11px] text-ink-mute tabular-nums">{meta}</span>
      </button>
    );
  }

  // 한 줄: 이름 · (오른쪽) 기간 · 종류. 본문이 아예 없으면(stub) 한 단계 작게
  const title = {
    featured: 'font-medium text-ink',
    project: 'font-medium text-ink',
    activity: 'text-ink-soft',
    unfinished: 'text-ink-mute',
    region: 'text-ink-soft',
  }[kind];
  return (
    <button
      {...button}
      className={`flex h-10 w-full items-center gap-3 pr-4 text-left transition-colors active:bg-surface ${on ? 'bg-surface' : ''}`}
      style={{ paddingLeft: gutter + 7 }}
    >
      {/* 이름 글자는 카드 · 칩 · 연도 알약 안 글자와 같은 세로 줄 (gutter + 7) */}
      <span data-dot={row} className="flex min-w-0 flex-1 items-baseline gap-1.5">
        <span className={`truncate ${node.depth === 'stub' ? 'text-[13px]' : 'text-[14px]'} ${title}`}>{t.title}</span>
        {tag && <span className="shrink-0 text-[11px] text-ink-mute">{tag}</span>}
      </span>
      <span className="shrink-0 text-[11px] text-ink-mute tabular-nums">{period}</span>
    </button>
  );
}

/** 칩 색 — PC 지도 칩(NodeChip KIND_STYLE)과 같은 짝 */
const CHIP_TONE: Record<string, string> = {
  project: 'border-chip-side bg-paper font-medium text-ink',
  activity: 'border-line bg-surface text-ink-soft',
  unfinished: 'border-dashed border-ink-faint bg-paper text-ink-mute',
  region: 'border-line bg-surface text-ink-soft',
  featured: 'border-ink bg-ink font-semibold text-paper',
};

/** 대표 미디어 — 16:9 고정 (그림이 늦게 와도 줄 높이가 안 바뀐다). 영상은 소리 없이 되풀이, 동작 줄이기면 멈춘 첫 장면 */
function Cover({ url, kind, poster, calm }: NonNullable<SiteNode['cover']> & { calm: boolean }) {
  return (
    <span className="mt-2.5 block aspect-video overflow-hidden rounded-xl border border-line bg-surface">
      {kind === 'video' ? (
        <LazyVideo src={url} poster={poster} calm={calm} />
      ) : (
        <img src={url} alt="" className="size-full object-cover" loading="lazy" decoding="async" />
      )}
    </span>
  );
}

/** 화면에 이만큼 가까워지면 영상을 받기 시작한다 (스크롤해 오는 동안 받아 두게) */
const VIDEO_NEAR = '300px 0px';

/**
 * 카드 영상 (12-08 부하 줄이기): 처음엔 정지 그림(poster)만. 화면에 가까워지면 그때 받고, 보이는 동안만 재생 · 벗어나면 멈춘다.
 * 전엔 페이지를 열자마자 대표 영상 3개(약 1MB)를 받아 화면 밖에서도 계속 돌렸다.
 * 저전력 모드(iOS)는 자동재생을 막는다 → play()가 거절되면 정지 그림이 그대로 남는다. 동작 줄이기면 받기만 하고 안 튼다.
 * src는 React가 아니라 여기서 붙인다 (받기 시작하는 때를 정하려고)
 */
function LazyVideo({ src, poster, calm }: { src: string; poster?: string; calm: boolean }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const v = ref.current;
    if (!v) {
      return;
    }
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) {
          v.pause();
          return;
        }
        if (!v.getAttribute('src')) v.src = src;
        if (calm) return;
        v.muted = true; // iOS는 소리 없는 영상만 저절로 튼다 (React의 muted 속성은 HTML 속성으로 안 붙는 때가 있어서 직접)
        v.play().catch(() => {}); // 저전력 모드 · 데이터 절약이면 거절 → 정지 그림
      },
      { rootMargin: VIDEO_NEAR },
    );
    io.observe(v);
    return () => io.disconnect();
  }, [src, calm]);
  return <video ref={ref} poster={poster} className="size-full object-cover" muted loop playsInline preload="none" />;
}

/** 점: 대표작 = 진하게 · 프로젝트 = 속 빈 · 활동 = 옅게 채움 · 미완 = 점선. 크기는 글 깊이 (깊을수록 크게). 연 노드는 고리 */
function Dot({ node, x, y, on, dim }: { node: SiteNode; x: number; y: number; on: boolean; dim: boolean }) {
  const kind = kindOf(node);
  const r = kind === 'featured' ? 5.5 : { deep: 4.75, brief: 3.75, stub: 3 }[node.depth];
  return (
    <g transform={`translate(${x},${y})`} opacity={dim ? 0.3 : 1} className="transition-opacity duration-300">
      {on && <circle r={r + 4} className="fill-none stroke-ink" strokeWidth={1.25} />}
      {kind === 'featured' && <circle r={r} className="fill-ink" />}
      {kind === 'project' && <circle r={r} className="fill-paper stroke-ink" strokeWidth={1.5} />}
      {kind === 'activity' && <circle r={r} className="fill-ink-faint" />}
      {kind === 'unfinished' && <circle r={r} className="fill-paper stroke-ink-faint" strokeWidth={1.25} strokeDasharray="2 1.8" />}
    </g>
  );
}

/**
 * 緣 한 가닥: 위 점 → (칸을 옮기면 다음 줄까지 곡선) → via 칸을 따라 곧게 → (칸을 옮기면 곡선) → 아래 점.
 * 바로 다음 줄이면 곡선 하나로 곧장 잇는다
 */
function linePath(l: RowLine, X: (lane: number) => number, Y: (row: number) => number) {
  const curve = (x1: number, y1: number, x2: number, y2: number) =>
    x1 === x2 ? `L${x2},${y2}` : `C${x1},${(y1 + y2) / 2} ${x2},${(y1 + y2) / 2} ${x2},${y2}`;
  const [x1, y1, x2, y2] = [X(l.lane1), Y(l.row1), X(l.lane2), Y(l.row2)];
  if (l.row2 - l.row1 === 1) return `M${x1},${y1} ${curve(x1, y1, x2, y2)}`;
  const xv = X(l.via);
  const [ya, yb] = [Y(l.row1 + 1), Y(l.row2 - 1)];
  return `M${x1},${y1} ${curve(x1, y1, xv, ya)} L${xv},${yb} ${curve(xv, yb, x2, y2)}`;
}
