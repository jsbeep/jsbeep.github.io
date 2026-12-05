import type { Lang } from '../core/model';
import { formatPeriod } from '../core/month';
import type { SiteNode } from '../core/site';
import { StackTags } from './StackTags';
import type { Words } from './words';

type Props = {
  /** 대표 (최근 것부터) */
  nodes: SiteNode[];
  lang: Lang;
  words: Words;
  /** 카드를 누르면 크게 보기(케이스 스터디 모달) */
  onOpen(id: string): void;
};

/**
 * 대표 카드 — 첫 화면(소개) 안. 지도까지 안 내려가는 사람도 대표 프로젝트에 바로 들어가게.
 * 카드 전체가 버튼이고 데모 링크만 그 위에 따로 눌린다. 아래 두께가 있는 버튼식(지도 칩과 같은 말투).
 */
export function FeaturedCards({ nodes, lang, words, onOpen }: Props) {
  if (!nodes.length) return null;
  return (
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {nodes.map((n) => {
        const t = n.text[lang];
        const meta = [formatPeriod(n.period, words.ongoing), n.team && words.team(n.team)].filter(Boolean).join(' · ');
        /** 카드 오른쪽 아래 링크 하나 — 바로가기가 있으면 그것, 없으면 데모 */
        const site = n.links.service ? 'service' : n.links.demo ? 'demo' : undefined;
        return (
          <li
            key={n.id}
            className="group relative flex flex-col rounded-2xl border border-line bg-paper p-4 shadow-[0_4px_0_var(--color-line)] transition-[translate,box-shadow,border-color] duration-150 hover:border-ink-faint active:translate-y-0.75 active:shadow-[0_1px_0_var(--color-line)]"
          >
            <button
              type="button"
              aria-label={`${t.title} — ${words.expand}`}
              onClick={() => onOpen(n.id)}
              className="absolute inset-0 cursor-pointer rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-ink/40"
            />
            <p className="font-semibold text-ink">{t.title}</p>
            {t.summary && <p className="mt-1 line-clamp-2 text-[13px] leading-snug text-ink-soft">{t.summary}</p>}
            <StackTags stack={n.stack.slice(0, 3)} className="mt-3" />
            <p className="mt-auto flex items-center justify-between gap-2 pt-3 text-xs text-ink-faint">
              <span>{meta}</span>
              {site && (
                <a href={n.links[site]} target="_blank" rel="noreferrer" className="relative z-10 font-medium text-ink hover:underline">
                  {words.links[site]} ↗
                </a>
              )}
            </p>
          </li>
        );
      })}
    </ul>
  );
}
