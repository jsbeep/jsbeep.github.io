import { Fragment, useMemo } from 'react';
import type { Lang } from '../core/model';
import type { Site } from '../core/site';
import { splitMainStacks, stackUsage, type StackUse } from '../core/stacks';
import { StackIcon } from './StackIcon';
import type { Words } from './words';

/** 에디터에서 고른 게 없을 때 카드로 보일 수 (많이 쓴 순, 나머지는 아이콘만) */
const TOP = 6;
/** 카드에 적는 최근 쓴 곳 수 */
const RECENT = 2;

type Props = {
  site: Site;
  lang: Lang;
  words: Words;
  /** 쓴 곳(노드) → 크게 보기 */
  onOpen(id: string): void;
};

/**
 * 주력 기술 — 첫 화면, 대표 아래 (12-04: 숫자 통계 대신).
 * 카드 = 에디터에서 고른 것(graph.json stacks) 그 순서대로. 안 골랐으면 많이 쓴 순 TOP개.
 *   아이콘 · 쓴 곳 수 · 처음~마지막 해 · 최근 쓴 프로젝트 바로가기.
 * 나머지는 많이 쓴 순 아이콘만 — 올리면 말풍선(이름 · 쓴 곳 · 최근), 누르면 가장 최근에 쓴 곳.
 * 카드·아이콘에 올리면 아이콘이 브랜드 색 (평소엔 흑백).
 */
export function StackSummary({ site, lang, words, onOpen }: Props) {
  const byId = useMemo(() => new Map(site.nodes.map((n) => [n.id, n])), [site]);
  const uses = useMemo(() => stackUsage(site.nodes), [site]);
  if (!uses.length) return null;

  const title = (id: string) => byId.get(id)?.text[lang].title ?? id;
  const years = ({ period }: StackUse) => {
    const from = period.from.slice(0, 4);
    const to = period.to?.slice(0, 4);
    return to === from ? from : `${from} – ${to ?? words.now}`;
  };
  const { top, rest } = splitMainStacks(uses, site.stacks, TOP);
  const link = 'cursor-pointer text-left underline-offset-2 hover:text-ink hover:underline';

  return (
    <section aria-labelledby="stacks-title" className="mt-12">
      <h2 id="stacks-title" className="mb-3 text-sm font-semibold text-ink-faint">
        {words.stacks.title}
      </h2>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {top.map((u) => (
          <li key={u.name} className="group/stack flex gap-3 rounded-2xl border border-line p-4 transition-colors hover:border-ink-faint">
            <StackIcon name={u.name} size={28} />
            <div className="min-w-0">
              <p className="flex flex-wrap items-baseline gap-x-2">
                <span className="font-semibold">{u.name}</span>
                <span className="text-xs text-ink-faint">
                  {words.stacks.used(u.nodes.length)} · {years(u)}
                </span>
              </p>
              <p className="mt-1 text-[13px] leading-snug text-ink-soft">
                <span className="text-ink-faint">{words.stacks.recent}</span>{' '}
                {u.nodes.slice(0, RECENT).map((id, i) => (
                  <Fragment key={id}>
                    {i > 0 && ' · '}
                    <button type="button" onClick={() => onOpen(id)} className={link}>
                      {title(id)}
                    </button>
                  </Fragment>
                ))}
              </p>
            </div>
          </li>
        ))}
      </ul>

      {rest.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2">
          <span className="text-xs text-ink-faint">{words.stacks.others}</span>
          <ul className="flex flex-wrap gap-1.5">
            {rest.map((u) => {
              const label = `${u.name} — ${words.stacks.recent} ${title(u.nodes[0])}`;
              return (
                <li key={u.name} className="group/stack relative">
                  <button
                    type="button"
                    aria-label={label}
                    onClick={() => onOpen(u.nodes[0])}
                    className="grid size-9 cursor-pointer place-items-center rounded-full border border-line text-ink-soft transition-colors hover:border-ink-faint focus-visible:border-ink-faint"
                  >
                    <StackIcon name={u.name} size={18} />
                  </button>
                  {/* 말풍선 — 읽어 주는 말은 버튼 aria-label이 맡는다 */}
                  <span
                    aria-hidden
                    className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-2 w-max max-w-60 -translate-x-1/2 translate-y-1 rounded-xl bg-ink px-3 py-2 text-xs text-paper opacity-0 shadow-lg transition group-hover/stack:translate-y-0 group-hover/stack:opacity-100 group-has-focus-visible/stack:translate-y-0 group-has-focus-visible/stack:opacity-100"
                  >
                    <span className="font-semibold">{u.name}</span>
                    <span className="text-paper/70">
                      {' '}
                      · {words.stacks.used(u.nodes.length)} · {years(u)}
                    </span>
                    <span className="mt-0.5 block text-paper/70">
                      {words.stacks.recent} {title(u.nodes[0])}
                    </span>
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}
