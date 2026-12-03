import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { layoutMap } from '../core/layout';
import type { Lang } from '../core/model';
import { currentMonth, formatPeriod } from '../core/month';
import type { Site, SiteNode } from '../core/site';
import type { Words } from './words';

/**
 * 1단계 지도 (첫판). 가로 = 시간, 0번 줄 = 본류(시간선), 구역 = 고을 땅.
 * 배치는 core/layout.ts가 하고 여기선 그리기만 한다. 모양·색은 2단계에서 다듬는다.
 */

const ROW_H = 44;
const FONT = 13;
const MARGIN = { left: 40, right: 160, top: 76, bottom: 56 };
/** 이름표 최대 폭 (한글 글자 수 기준). 넘으면 … — 전체 제목은 hover에서 */
const LABEL_MAX = 15;

type Props = {
  site: Site;
  lang: Lang;
  words: Words;
  selected?: string;
  onSelect(id: string): void;
};

export function RiverMap({ site, lang, words, selected, onSelect }: Props) {
  const now = currentMonth();
  const byId = useMemo(() => new Map(site.nodes.map((n) => [n.id, n])), [site]);
  const labels = useMemo(() => new Map(site.nodes.map((n) => [n.id, clip(n.text[lang].title)])), [site, lang]);
  const layout = useMemo(
    () => layoutMap(site, { now, extent: (id) => 14 + textWidth(labels.get(id) ?? id) + 10 }),
    [site, labels, now],
  );

  const X = (x: number) => MARGIN.left + x;
  const Y = (lane: number) => MARGIN.top + (lane - layout.laneTop) * ROW_H;
  const width = MARGIN.left + layout.width + MARGIN.right;
  const height = MARGIN.top + (layout.laneBottom - layout.laneTop) * ROW_H + MARGIN.bottom;
  const at = useMemo(() => new Map(layout.nodes.map((p) => [p.id, p])), [layout]);
  const maxDepth = Math.max(0, ...layout.regions.map((r) => r.depth));

  const [hover, setHover] = useState<string | null>(null);
  const canHover = useMemo(() => window.matchMedia('(hover: hover)').matches, []);
  const scroller = useRef<HTMLDivElement>(null);
  // 최근 것부터 보이게 오른쪽 끝에서 시작
  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollLeft = el.scrollWidth;
  }, []);

  const lit = hover ?? selected;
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
    className: 'cursor-pointer outline-none',
  });

  const trunkY = Y(0);
  const months = Array.from({ length: layout.years.length * 12 }, (_, i) => {
    const year = layout.years[Math.floor(i / 12)];
    return year.x + (year.width * (i % 12)) / 12;
  });

  const shown = hover ? byId.get(hover) : undefined;
  const shownAt = hover ? at.get(hover) : undefined;

  return (
    <div ref={scroller} className="relative overflow-x-auto overflow-y-hidden">
      <svg width={width} height={height} className="block select-none" aria-label={words.mapLabel}>
        {/* 연도: 위쪽 숫자 + 옅은 세로 방안 */}
        {layout.years.map((y) => (
          <g key={y.year}>
            <line x1={X(y.x)} x2={X(y.x)} y1={28} y2={height - 16} className="stroke-ink/10" strokeDasharray="2 6" />
            <text x={X(y.x) + 6} y={24} className="fill-ink-faint font-serif text-[12px] tracking-widest">
              {y.year}
            </text>
          </g>
        ))}

        {/* 구역 = 고을 땅. 바깥부터 그려서 안쪽이 위에 */}
        {layout.regions.map((r) => {
          const pad = 18 + (maxDepth - r.depth) * 14;
          const x = X(r.x);
          const y = Y(r.laneTop) - pad;
          const title = byId.get(r.id)?.text[lang].title ?? r.id;
          return (
            <g key={r.id}>
              <rect
                x={x}
                y={y}
                width={X(r.xEnd) - X(r.x)}
                height={Y(r.laneBottom) - Y(r.laneTop) + pad * 2}
                rx={14}
                className={`fill-ink/[0.035] ${selected === r.id ? 'stroke-seal' : 'stroke-ink/35'}`}
                strokeDasharray="1 5"
                strokeLinecap="round"
                strokeWidth={1.5}
              />
              <g {...pressable(r.id)}>
                <text x={x + 8} y={y - 6} className={`font-serif text-[12px] ${lit === r.id ? 'fill-seal' : 'fill-moss'}`}>
                  {title}
                </text>
              </g>
            </g>
          );
        })}

        {/* 본류 = 시간선. 달마다 점 (대동여지도 길의 십리 점처럼) */}
        <line x1={X(0)} x2={X(layout.width)} y1={trunkY} y2={trunkY} className="stroke-ink/30" strokeWidth={1.5} />
        {months.map((x, i) => (
          <circle key={i} cx={X(x)} cy={trunkY} r={1.3} className="fill-ink/35" />
        ))}
        <line x1={X(layout.nowX)} x2={X(layout.nowX)} y1={trunkY - 10} y2={trunkY + 10} className="stroke-seal" strokeWidth={2} />

        {/* 緣 */}
        {layout.edges.map((e) => {
          const a = at.get(e.from);
          const b = at.get(e.to);
          if (!a || !b) return null;
          const [x1, y1, x2, y2] = [X(a.x), Y(a.lane), X(b.x), Y(b.lane)];
          const bend = Math.max(24, Math.abs(x2 - x1) / 2);
          const on = lit === e.from || lit === e.to;
          return (
            <path
              key={`${e.from}→${e.to}`}
              d={`M${x1},${y1} C${x1 + bend},${y1} ${x2 - bend},${y2} ${x2},${y2}`}
              fill="none"
              className={on ? 'stroke-indigo' : 'stroke-indigo/35'}
              strokeWidth={on ? 2 : 1.25}
            />
          );
        })}

        {/* 노드 */}
        {layout.nodes.map((p) => {
          const n = byId.get(p.id)!;
          const on = lit === p.id;
          return (
            <g key={p.id} transform={`translate(${X(p.x)},${Y(p.lane)})`} opacity={n.unfinished ? 0.55 : 1} {...pressable(p.id)}>
              <line x1={0} x2={Math.max(0, X(p.xEnd) - X(p.x))} y1={0} y2={0} className="stroke-ink/15" strokeWidth={4} strokeLinecap="round" />
              <Stop node={n} on={on || selected === p.id} />
              <text x={11} y={4.5} className={`font-serif text-[13px] ${on || selected === p.id ? 'fill-seal' : n.kind === 'activity' ? 'fill-moss' : 'fill-ink'}`}>
                {labels.get(p.id)}
              </text>
            </g>
          );
        })}
      </svg>

      {/* hover 팝업 (마우스 기기·키보드 포커스) */}
      {shown && shownAt && (
        <div
          role="tooltip"
          className="pointer-events-none absolute z-10 w-72 border border-ink/15 bg-paper p-3 text-sm shadow-sm"
          style={{ left: X(shownAt.x) + 12, top: Y(shownAt.lane) + 14 }}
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
  );
}

/** 정거장 모양: 프로젝트 = 먹점, 대표작 = 인주 큰 점, 활동 = 이끼색 빈 점, 미완 = 점선 빈 점 */
function Stop({ node, on }: { node: SiteNode; on: boolean }) {
  if (node.unfinished) {
    return <circle r={4.5} className={`fill-paper ${on ? 'stroke-seal' : 'stroke-ink'}`} strokeWidth={1.5} strokeDasharray="2 2" />;
  }
  if (node.kind === 'activity') {
    return <circle r={4} className={`fill-paper ${on ? 'stroke-seal' : 'stroke-moss'}`} strokeWidth={1.5} />;
  }
  if (node.featured) return <circle r={6.5} className="fill-seal" />;
  return <circle r={4.5} className={on ? 'fill-seal' : 'fill-ink'} />;
}

/** 대략 글자 폭: 한글·한자 1em, 나머지 0.56em, 공백 0.3em */
function units(ch: string) {
  if (/[ᄀ-ᇿ⺀-鿿가-힯豈-﫿]/.test(ch)) return 1;
  return ch === ' ' ? 0.3 : 0.56;
}
const textWidth = (text: string) => [...text].reduce((w, ch) => w + units(ch), 0) * FONT;

function clip(text: string) {
  let w = 0;
  let out = '';
  for (const ch of text) {
    w += units(ch);
    if (w > LABEL_MAX) return `${out.trimEnd()}…`;
    out += ch;
  }
  return out;
}
