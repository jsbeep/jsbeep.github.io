import type { Lang } from '../core/model';
import { formatPeriod } from '../core/month';
import type { SiteNode } from '../core/site';
import type { Words } from './words';

type Props = {
  nodes: SiteNode[];
  lang: Lang;
  words: Words;
  selected?: string;
  onSelect(id: string): void;
};

/**
 * 임시: 시작 연도별 목록 (1단계에서 강 지도로 바뀜).
 * hover 팝업은 마우스 기기에서만 — Tailwind v4의 hover는 (hover: hover)일 때만 켜진다.
 */
export function NodeList({ nodes, lang, words, selected, onSelect }: Props) {
  return (
    <div className="space-y-10">
      {groupByYear(nodes).map(([year, list]) => (
        <section key={year}>
          <h2 className="mb-3 font-serif text-sm tracking-widest text-ink-faint">{year}</h2>
          <ul className="space-y-1.5">
            {list.map((n) => {
              const t = n.text[lang];
              return (
                <li key={n.id} className="group relative w-fit">
                  <button
                    onClick={() => onSelect(n.id)}
                    className={`text-left font-serif text-lg ${n.unfinished ? 'opacity-60' : ''} ${selected === n.id ? 'text-seal' : n.kind === 'activity' ? 'text-moss hover:text-indigo' : 'hover:text-indigo'}`}
                  >
                    {t.title}
                    {n.featured && <span className="ml-1 text-seal">★</span>}
                    {n.unfinished && <span className="ml-2 font-sans text-xs text-ink-faint">{words.unfinished}</span>}
                    <span className="ml-3 font-sans text-xs text-ink-faint">
                      {formatPeriod(n.period, words.ongoing)}
                    </span>
                  </button>
                  <div
                    role="tooltip"
                    className="pointer-events-none invisible absolute top-0 left-full z-10 ml-4 w-72 border border-ink/15 bg-paper p-3 text-sm opacity-0 shadow-sm transition-opacity group-hover:visible group-hover:opacity-100"
                  >
                    {t.context && <p className="mb-1 text-xs text-ink-faint">{t.context}</p>}
                    <p>{t.summary || '—'}</p>
                    <p className="mt-2 text-xs text-ink-faint">
                      因 {n.upstream.length} · 果 {n.downstream.length}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}

/** 노드는 이미 시작 순이라 순서대로 묶기만 */
function groupByYear(nodes: SiteNode[]): [string, SiteNode[]][] {
  const groups = new Map<string, SiteNode[]>();
  for (const n of nodes) {
    const year = n.period.from.slice(0, 4);
    groups.set(year, [...(groups.get(year) ?? []), n]);
  }
  return [...groups];
}
