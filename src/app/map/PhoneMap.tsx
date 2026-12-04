import { useLayoutEffect, useMemo, useRef } from 'react';
import type { Lang } from '../../core/model';
import { formatPeriod } from '../../core/month';
import { layoutRows, type RowLine } from '../../core/rows';
import type { Site, SiteNode } from '../../core/site';
import type { Words } from '../words';
import { kindOf } from './HoverPreview';

/** 이 폭 아래에선 가로 지도(RiverMap) 대신 폰 지도 */
export const PHONE_QUERY = '(max-width: 639px)';

/** 줄 높이 · 연도 머리 높이 · 칸 폭 · 거터 양옆 여백 */
const ROW_H = 48;
const YEAR_H = 30;
const LANE_W = 14;
const GUTTER_PAD = 18;

type Props = {
  site: Site;
  lang: Lang;
  words: Words;
  /** 모달로 연 노드 */
  selected?: string;
  onSelect(id: string): void;
};

type Item = { type: 'year'; year: string; top: number } | { type: 'row'; id: string; row: number; lane: number; top: number };

/**
 * 폰 지도 — 세로 git graph. 위가 최근, 왼쪽 거터에 칸(세로 줄)과 緣, 오른쪽에 이름과 기간.
 * 배치는 core/rows.ts(욕심껏 칸 잡기). 필요한 것만 그린다: 점 · 선(파생은 점선) · 연도 · 이름 · 기간 · 종류.
 * 구역 땅 · 처음 쓴 기술 · 시간 자 · 보기 패널 · 미리보기는 없다. 누르면 바로 크게보기.
 * 안쪽 스크롤 없이 페이지와 같이 내려간다 (폰에서 스크롤 안의 스크롤은 갇히기 쉬워서).
 */
export function PhoneMap({ site, lang, words, selected, onSelect }: Props) {
  const layout = useMemo(() => layoutRows(site.nodes, site.edges), [site]);
  const byId = useMemo(() => new Map(site.nodes.map((n) => [n.id, n])), [site]);

  /** 줄마다 위치. 해가 바뀌는 줄 앞에 연도 머리 */
  const { items, height, centers } = useMemo(() => {
    const items: Item[] = [];
    const centers: number[] = [];
    let y = 0;
    let year = '';
    for (const r of layout.rows) {
      const from = byId.get(r.id)!.period.from.slice(0, 4);
      if (from !== year) {
        items.push({ type: 'year', year: from, top: y });
        y += YEAR_H;
        year = from;
      }
      items.push({ type: 'row', ...r, top: y });
      centers[r.row] = y + ROW_H / 2;
      y += ROW_H;
    }
    return { items, height: y, centers };
  }, [layout, byId]);

  const X = (lane: number) => GUTTER_PAD + lane * LANE_W;
  const gutter = GUTTER_PAD * 2 + Math.max(0, layout.lanes - 1) * LANE_W;

  /** 모달로 연 노드가 화면 밖이면 그 줄을 가운데로 — 닫았을 때 그 자리에 있게 */
  const list = useRef<HTMLOListElement>(null);
  useLayoutEffect(() => {
    const el = selected ? list.current?.querySelector(`[data-id="${CSS.escape(selected)}"]`) : null;
    if (!el) return;
    const r = el.getBoundingClientRect();
    if (r.top < 0 || r.bottom > window.innerHeight) el.scrollIntoView({ block: 'center', behavior: 'instant' });
  }, [selected]);

  return (
    <div className="relative" style={{ height }}>
      <ol ref={list} aria-label={words.mapLabelPhone}>
        {items.map((it) =>
          it.type === 'year' ? (
            <li
              key={`y${it.year}`}
              aria-hidden
              className="flex items-end pb-1 text-xs font-semibold text-ink-soft tabular-nums"
              style={{ height: YEAR_H, paddingLeft: gutter }}
            >
              {it.year}
            </li>
          ) : (
            <Row key={it.id} node={byId.get(it.id)!} lang={lang} words={words} gutter={gutter} on={selected === it.id} onSelect={onSelect} />
          ),
        )}
      </ol>
      {/* 거터: 줄 목록 위에 겹쳐 그린다 (고른 줄의 바탕이 선을 가리지 않게). 누르기는 아래 줄이 받는다 */}
      <svg width={gutter} height={height} aria-hidden className="pointer-events-none absolute top-0 left-0">
        {layout.lines.map((l) => (
          <path
            key={`${l.from}→${l.to}`}
            d={linePath(l, X, (row) => centers[row])}
            fill="none"
            strokeWidth={1.5}
            strokeLinecap="round"
            strokeDasharray={l.kind === 'spawn' ? '3 3' : undefined}
            className="stroke-ink/35"
          />
        ))}
        {items.map((it) => (it.type === 'row' ? <Dot key={it.id} node={byId.get(it.id)!} x={X(it.lane)} y={centers[it.row]} on={selected === it.id} /> : null))}
      </svg>
    </div>
  );
}

type RowProps = { node: SiteNode; lang: Lang; words: Words; gutter: number; on: boolean; onSelect(id: string): void };

/** 한 줄: 이름 + 기간 · 종류(그냥 프로젝트면 안 적음). 누르면 크게보기 */
function Row({ node, lang, words, gutter, on, onSelect }: RowProps) {
  const kind = kindOf(node);
  const title = {
    featured: 'font-semibold text-ink',
    project: 'font-medium text-ink',
    activity: 'text-ink-soft',
    unfinished: 'text-ink-faint',
    region: 'text-ink-soft',
  }[kind];
  const meta = [formatPeriod(node.period, words.ongoing), kind !== 'project' && words.kinds[kind]].filter(Boolean).join(' · ');
  return (
    <li style={{ height: ROW_H }}>
      <button
        type="button"
        data-id={node.id}
        aria-current={on || undefined}
        onClick={() => onSelect(node.id)}
        className={`flex h-full w-full flex-col justify-center pr-4 text-left transition-colors active:bg-surface ${on ? 'bg-surface' : ''}`}
        style={{ paddingLeft: gutter }}
      >
        <span className={`w-full truncate text-[14px] leading-snug ${title}`}>{node.text[lang].title}</span>
        <span className="mt-0.5 text-[11px] text-ink-faint tabular-nums">{meta}</span>
      </button>
    </li>
  );
}

/** 점: 대표작 = 진하게 · 프로젝트 = 속 빈 · 활동 = 작고 옅게 · 미완 = 점선. 연 노드는 고리 */
function Dot({ node, x, y, on }: { node: SiteNode; x: number; y: number; on: boolean }) {
  const kind = kindOf(node);
  return (
    <g transform={`translate(${x},${y})`}>
      {on && <circle r={8.5} className="fill-none stroke-ink" strokeWidth={1.25} />}
      {kind === 'featured' && <circle r={5.5} className="fill-ink" />}
      {kind === 'project' && <circle r={4.5} className="fill-paper stroke-ink" strokeWidth={1.5} />}
      {kind === 'activity' && <circle r={3.5} className="fill-ink-faint" />}
      {kind === 'unfinished' && <circle r={4.5} className="fill-paper stroke-ink-faint" strokeWidth={1.25} strokeDasharray="2 1.8" />}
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
