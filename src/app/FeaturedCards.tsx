import type { Lang } from '../core/model';
import { formatPeriod } from '../core/month';
import type { SiteNode } from '../core/site';
import type { Words } from './words';

type Props = {
  /** 대표작 (최근 것부터) */
  nodes: SiteNode[];
  lang: Lang;
  words: Words;
  /** 카드를 누르면 크게 보기(케이스 스터디) */
  onOpen(id: string): void;
  /** 카드에 올리거나 포커스하면 지도에서 그 계보를 밝힌다 (null = 놓음) */
  onFocus(id: string | null): void;
};

/**
 * 대표작 카드 줄 — 머리글과 지도 사이. 지도를 만지지 않는 사람도 대표작에 바로 들어가게.
 * 카드 전체가 버튼(크게 보기)이고, 데모 링크만 그 위에 따로 눌린다.
 */
export function FeaturedCards({ nodes, lang, words, onOpen, onFocus }: Props) {
  if (!nodes.length) return null;
  return (
    <section aria-label={words.featuredLabel} className="relative z-10 shrink-0 border-b border-ink/10">
      <ul className="flex snap-x gap-3 overflow-x-auto px-6 py-3 sm:px-10">
        {nodes.map((n) => {
          const t = n.text[lang];
          const meta = [formatPeriod(n.period, words.ongoing), n.team && words.team(n.team)].filter(Boolean).join(' · ');
          return (
            <li
              key={n.id}
              className="group relative w-64 shrink-0 snap-start rounded-[3px] border border-ink/12 bg-paper px-4 py-3 transition-colors hover:border-seal/60 focus-within:border-seal/60"
              onMouseEnter={() => onFocus(n.id)}
              onMouseLeave={() => onFocus(null)}
            >
              <button
                type="button"
                aria-label={`${t.title} — ${words.expand}`}
                onClick={() => onOpen(n.id)}
                onFocus={() => onFocus(n.id)}
                onBlur={() => onFocus(null)}
                className="absolute inset-0 cursor-pointer rounded-[3px] outline-none focus-visible:ring-2 focus-visible:ring-seal/50"
              />
              <p className="flex items-center gap-2 font-serif text-[15px] text-ink">
                <span aria-hidden className="inline-block size-2.5 rounded-[2px] bg-seal" />
                {t.title}
              </p>
              {t.summary && <p className="mt-1 line-clamp-2 text-[13px] leading-snug text-ink-soft">{t.summary}</p>}
              <p className="mt-2 flex items-center justify-between gap-2 text-xs text-ink-faint">
                <span>{meta}</span>
                {n.links.demo && (
                  <a href={n.links.demo} className="relative z-10 text-seal hover:underline">
                    {words.links.demo} ↗
                  </a>
                )}
              </p>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
