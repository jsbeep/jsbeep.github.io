import { useId, useState, type ReactNode } from 'react';
import type { Site, SiteNode } from '../../core/site';
import type { Words } from '../words';
import { ChipSample } from './NodeChip';
import { StackSample } from './StackChip';

/** world = 세상 일 핀 (지도 데이터는 안 건드리고 그리기만) */
export type MapFilterState = { project: boolean; activity: boolean; stack: boolean; world: boolean };
export const ALL_ON: MapFilterState = { project: true, activity: true, stack: true, world: true };

/**
 * 보기에서 끈 종류를 뺀 지도 데이터. 緣은 두 끝이 다 남은 것만.
 * 구역은 품은 게 하나라도 남을 때만 (빈 땅은 안 그린다 — 연구실 안이 다 활동이면 활동을 끌 때 같이 빠진다).
 */
export function applyFilter(site: Site, f: MapFilterState): Site {
  const isRegion = (n: SiteNode) => n.kind === 'region';
  const keep = new Set(site.nodes.filter((n) => !isRegion(n) && (n.kind === 'activity' ? f.activity : f.project)).map((n) => n.id));
  const regions = site.nodes.filter(isRegion).map((n) => n.id);
  // 안쪽 구역이 살아야 바깥 구역도 사는 경우가 있어서, 더 안 바뀔 때까지
  for (let changed = true; changed; ) {
    changed = false;
    for (const r of regions) {
      if (keep.has(r)) continue;
      if (site.edges.some((e) => e.from === r && keep.has(e.to))) {
        keep.add(r);
        changed = true;
      }
    }
  }
  return {
    ...site,
    nodes: site.nodes.filter((n) => keep.has(n.id)),
    edges: site.edges.filter((e) => keep.has(e.from) && keep.has(e.to)),
  };
}

type Props = {
  value: MapFilterState;
  onChange(next: MapFilterState): void;
  counts: Record<keyof MapFilterState, number>;
  words: Words;
};

/**
 * 지도 오른쪽 위에 떠 있는 보기 패널 — 무엇을 그릴지 고르는 곳이자 범례.
 * 프로젝트·활동 중 하나는 늘 켜 둔다 (둘 다 끄면 빈 지도).
 * '보기' 머리를 누르면 접힌다 (지도를 옮기면 패널이 지도 오른쪽을 가려서). 접혀 있어도 꺼 둔 게 있으면 점으로 알린다.
 * 처음엔 펼쳐 두고, 좁은 화면(640px 미만)에선 접어서 시작한다.
 */
export function MapFilter({ value, onChange, counts, words }: Props) {
  const t = words.filter;
  const [open, setOpen] = useState(() => window.matchMedia('(min-width: 640px)').matches);
  const bodyId = useId();
  const someOff = !value.project || !value.activity || !value.stack || !value.world;
  const toggles: { key: keyof MapFilterState; mark: ReactNode; label: string }[] = [
    { key: 'project', mark: <ChipSample kind="project" />, label: t.project },
    { key: 'activity', mark: <ChipSample kind="activity" />, label: t.activity },
    { key: 'stack', mark: <StackSample />, label: t.stack },
    { key: 'world', mark: <PinSample />, label: t.world },
  ];
  const locked = (key: keyof MapFilterState) =>
    (key === 'project' && value.project && !value.activity) || (key === 'activity' && value.activity && !value.project);
  const line = (dash?: string) => (
    <svg width={28} height={10} aria-hidden className="shrink-0">
      <line x1={1} x2={27} y1={5} y2={5} strokeWidth={1.5} strokeDasharray={dash} className="stroke-ink-soft" />
    </svg>
  );
  const legend: { key: string; mark: ReactNode; label: string }[] = [
    { key: 'featured', mark: <ChipSample kind="featured" />, label: words.kinds.featured },
    { key: 'unfinished', mark: <ChipSample kind="unfinished" />, label: words.kinds.unfinished },
    { key: 'period', mark: <ChipSample kind="project" bar={13} />, label: t.period },
    { key: 'ongoing', mark: <ChipSample kind="project" open />, label: t.ongoing },
    {
      key: 'region',
      mark: (
        <svg width={28} height={14} aria-hidden className="shrink-0">
          <rect x={1} y={1} width={26} height={12} rx={4} className="fill-surface-deep" />
        </svg>
      ),
      label: words.kinds.region,
    },
    { key: 'flow', mark: line(), label: t.flow },
    { key: 'spawn', mark: line('4 3'), label: t.spawn },
  ];

  return (
    <section
      aria-label={t.title}
      className={`absolute top-14 right-4 z-10 rounded-2xl border border-line bg-paper/95 shadow-[0_12px_32px_-16px_rgb(0_0_0/0.25)] ${
        open ? 'w-48 p-2' : 'p-1'
      }`}
    >
      <h2>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={bodyId}
          onClick={() => setOpen(!open)}
          className={`flex w-full items-center gap-1.5 rounded-xl text-[11px] font-medium transition-colors hover:text-ink ${
            open ? 'px-2 pt-1 pb-1.5 text-ink-faint' : 'px-2.5 py-1.5 text-ink-soft hover:bg-surface'
          }`}
        >
          <span className="flex-1 text-left">{t.title}</span>
          {!open && someOff && (
            <span className="size-1.5 rounded-full bg-ink">
              <span className="sr-only">{t.someOff}</span>
            </span>
          )}
          <svg width={10} height={10} viewBox="0 0 10 10" aria-hidden className={`transition-transform ${open ? 'rotate-180' : ''}`}>
            <path d="M2 3.5 L5 6.5 L8 3.5" fill="none" stroke="currentColor" strokeWidth={1.4} strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      </h2>
      <div id={bodyId} hidden={!open} className="preview-in origin-top-right">
        <ul>
          {toggles.map(({ key, mark, label }) => (
            <li key={key}>
              <label
                className={`flex items-center gap-2 rounded-xl px-2 py-1.5 text-[13px] transition-colors ${
                  locked(key) ? 'cursor-not-allowed' : 'cursor-pointer hover:bg-surface'
                } ${value[key] ? 'text-ink' : 'text-ink-faint'}`}
              >
                <input
                  type="checkbox"
                  className="peer sr-only"
                  checked={value[key]}
                  disabled={locked(key)}
                  onChange={(e) => onChange({ ...value, [key]: e.target.checked })}
                />
                <span
                  aria-hidden
                  className="grid size-4 shrink-0 place-items-center rounded-[5px] border border-ink-faint text-paper peer-checked:border-ink peer-checked:bg-ink peer-focus-visible:ring-2 peer-focus-visible:ring-ink/30"
                >
                  <svg width={10} height={10} viewBox="0 0 10 10">
                    <path d="M2 5.2 L4.2 7.3 L8 2.8" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </span>
                <span className={value[key] ? '' : 'opacity-40'}>{mark}</span>
                <span className="flex-1">{label}</span>
                <span className="text-[11px] text-ink-faint tabular-nums">{counts[key]}</span>
              </label>
            </li>
          ))}
        </ul>
        <ul className="mt-1.5 space-y-1 border-t border-line px-2 pt-2.5 pb-1 text-[11px] text-ink-soft">
          {legend.map(({ key, mark, label }) => (
            <li key={key} className="flex items-center gap-2">
              {mark}
              {label}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/** 보기 패널의 세상 일 표시 — 자에 매달린 핀 둘 (짧은 것 · 큰 사건) */
function PinSample() {
  return (
    <svg width={28} height={16} aria-hidden className="shrink-0">
      <line x1={2} x2={26} y1={1} y2={1} className="stroke-line" />
      <line x1={9} x2={9} y1={1} y2={7} className="stroke-ink/25" />
      <circle cx={9} cy={8} r={2.25} strokeWidth={1.25} className="fill-paper stroke-ink/40" />
      <line x1={19} x2={19} y1={1} y2={12} className="stroke-ink/25" />
      <circle cx={19} cy={12.5} r={2.75} strokeWidth={1.25} className="fill-ink/45 stroke-ink/45" />
    </svg>
  );
}
