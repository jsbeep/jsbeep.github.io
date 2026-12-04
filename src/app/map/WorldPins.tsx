import type { FocusEvent, MouseEvent } from 'react';
import type { Lang } from '../../core/model';
import type { WorldPin } from '../../core/world';
import { FollowTip } from './HoverPreview';

/**
 * 세상 일 핀 — 위쪽 자에 매달려 아래로 내려온 짧은 선 + 원. 큰 사건은 길고 원이 찼다.
 * 내 작업보다 눈에 띄면 안 돼서 색은 옅은 회색 하나 (분야는 말풍선 글자로만).
 * 올리면: 말풍선 + 그 달에서 지도 아래까지 옅은 점선 ('그때 나는 뭘 하고 있었나')
 */
export const PIN = {
  /** 작은 사건 · 큰 사건 선 길이 (자에서 원 가운데까지) */
  short: 14,
  long: 30,
  /** 자와 첫 줄 사이에 더 비우는 높이 (핀을 켰을 때) */
  band: 34,
  /** 마우스 받는 폭 */
  hit: 14,
};

type Props = {
  pins: WorldPin[];
  X(x: number): number;
  /** 자 높이 (핀이 시작하는 y) */
  ruler: number;
  /** 지도 높이 (올렸을 때 점선이 내려가는 끝) */
  height: number;
  lang: Lang;
  /** 올린 핀 key */
  on: string | null;
  onEnter(key: string, x: number, y: number): void;
  onLeave(key: string): void;
};

export function WorldPins({ pins, X, ruler, height, lang, on, onEnter, onLeave }: Props) {
  return (
    <g>
      {pins.map((p) => {
        const len = p.big ? PIN.long : PIN.short;
        const lit = on === p.key;
        const label = p.events.map((e) => `${dot(e.month)} ${e.text[lang].title}`).join(' / ');
        return (
          <g
            key={p.key}
            transform={`translate(${X(p.x)},${ruler})`}
            tabIndex={0}
            role="img"
            aria-label={label}
            className="outline-none"
            onMouseEnter={(e: MouseEvent) => onEnter(p.key, e.clientX, e.clientY)}
            onMouseLeave={() => onLeave(p.key)}
            onFocus={(e: FocusEvent<Element>) => {
              const r = e.currentTarget.getBoundingClientRect();
              onEnter(p.key, r.left + r.width / 2, r.bottom);
            }}
            onBlur={() => onLeave(p.key)}
          >
            {lit && <line y1={len + 6} y2={height - ruler} className="stroke-ink/20" strokeDasharray="2 4" />}
            <line y1={0} y2={len} strokeWidth={1} className={`transition-colors ${lit ? 'stroke-ink' : 'stroke-ink/25'}`} />
            <circle
              cy={len}
              r={p.big ? 3.5 : 2.75}
              strokeWidth={1.25}
              className={`transition-colors ${
                p.big ? (lit ? 'fill-ink stroke-ink' : 'fill-ink/45 stroke-ink/45') : lit ? 'fill-paper stroke-ink' : 'fill-paper stroke-ink/40'
              }`}
            />
            {p.events.length > 1 && (
              <text x={6} y={len + 3} className={`text-[9px] font-semibold tabular-nums ${lit ? 'fill-ink' : 'fill-ink-faint'}`}>
                {p.events.length}
              </text>
            )}
            <rect x={-PIN.hit / 2} y={-4} width={PIN.hit} height={len + 10} fill="transparent" />
          </g>
        );
      })}
    </g>
  );
}

/** 2022-11 → 2022.11 */
const dot = (month: string) => month.replace('-', '.');

/** 핀 말풍선 — 묶인 핀이면 사건을 차례로 */
export function WorldTip({ pin, lang, x, y }: { pin: WorldPin; lang: Lang; x: number; y: number }) {
  return (
    <FollowTip key={pin.key} x={x} y={y}>
      <ul className="divide-y divide-paper/15">
        {pin.events.map((e) => {
          const t = e.text[lang];
          return (
            <li key={e.id} className="py-1.5 first:pt-0 last:pb-0">
              <p className="text-[11px] text-paper/60 tabular-nums">
                {dot(e.month)} · {t.field}
              </p>
              <p className="mt-0.5 text-[13px] leading-snug font-semibold">{t.title}</p>
              <p className="mt-1 text-xs leading-relaxed text-paper/90">{t.why}</p>
              {t.note && <p className="mt-1 text-[11px] leading-relaxed text-paper/55">{t.note}</p>}
            </li>
          );
        })}
      </ul>
    </FollowTip>
  );
}
