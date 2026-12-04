import { useMemo } from 'react';
import type { Lang } from '../core/model';
import { compareText } from '../core/month';
import type { Site } from '../core/site';
import { firstStacks } from '../core/stacks';
import { FeaturedCards } from './FeaturedCards';
import { PROFILE } from './profile';
import { useToast } from './Toast';
import type { Words } from './words';

type Props = {
  site: Site;
  lang: Lang;
  words: Words;
  /** 언어 바꾸기 링크 (주소 · 누를 때) */
  langHref: string;
  onLang(): void;
  /** 대표작 카드 → 크게 보기 */
  onOpen(id: string): void;
};

/**
 * 첫 화면(100%) = 소개와 개요. 누구인지 · 한 줄 · 이력서와 연락처 · 숫자로 본 개요 · 대표작.
 * 아래 화면이 지도 (App의 #map).
 */
export function Intro({ site, lang, words, langHref, onLang, onOpen }: Props) {
  const featured = useMemo(
    () => site.nodes.filter((n) => n.featured).sort((a, b) => compareText(b.period.from, a.period.from)),
    [site],
  );
  const stats = useMemo(() => {
    const work = site.nodes.filter((n) => n.kind !== 'region');
    return [
      { label: words.stats.projects, value: work.filter((n) => n.kind === 'project').length },
      { label: words.stats.activities, value: work.filter((n) => n.kind === 'activity').length },
      { label: words.stats.stacks, value: [...firstStacks(work).values()].flat().length },
    ];
  }, [site, words]);

  const toast = useToast();
  const copyEmail = async () => toast.show((await copyText(PROFILE.email)) ? words.copied : words.copyFailed);

  const button = 'inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-medium transition-colors';
  const outline = 'border border-line text-ink hover:border-ink-faint';
  /** 바로가기 — 새 탭으로 */
  const links = [
    { href: `${import.meta.env.BASE_URL}${PROFILE.resume}`, label: words.resume, look: 'bg-ink text-paper hover:bg-ink-soft' },
    { href: PROFILE.github, label: 'GitHub', look: outline },
    { href: PROFILE.blog, label: words.blog, look: outline },
  ];
  return (
    <section className="relative flex min-h-dvh flex-col">
      <nav className="flex justify-end px-6 py-5 sm:px-10">
        <a
          href={langHref}
          onClick={(e) => {
            e.preventDefault();
            onLang();
          }}
          className="rounded-full border border-line px-3 py-1 text-sm text-ink-soft hover:border-ink-faint hover:text-ink"
        >
          {words.otherLang}
        </a>
      </nav>

      <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center px-6 pb-24 sm:px-10">
        <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">{PROFILE.name[lang]}</h1>
        <p className="mt-4 max-w-2xl text-lg leading-relaxed text-ink-soft">{PROFILE.headline[lang]}</p>
        <ul className="mt-7 flex flex-wrap gap-2">
          {links.map(({ href, label, look }) => (
            <li key={href}>
              <a href={href} target="_blank" rel="noreferrer" className={`${button} ${look}`}>
                {label}
                <ExternalIcon />
                <span className="sr-only">({words.newTab})</span>
              </a>
            </li>
          ))}
          <li>
            <button type="button" onClick={copyEmail} title={words.copyEmail} className={`${button} ${outline} cursor-pointer`}>
              {PROFILE.email}
              <CopyIcon />
              <span className="sr-only">— {words.copyEmail}</span>
            </button>
          </li>
        </ul>

        <dl className="mt-12 grid grid-cols-3 gap-px overflow-hidden rounded-2xl border border-line bg-line">
          {stats.map(({ label, value }) => (
            <div key={label} className="bg-paper px-5 py-4">
              <dt className="text-xs text-ink-faint">{label}</dt>
              <dd className="mt-1 text-2xl font-semibold tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>

        {featured.length > 0 && (
          <section aria-label={words.featuredLabel} className="mt-12">
            <h2 className="mb-3 text-sm font-semibold text-ink-faint">{words.featuredLabel}</h2>
            <FeaturedCards nodes={featured} lang={lang} words={words} onOpen={onOpen} />
          </section>
        )}
      </div>

      <a
        href="#map"
        className="absolute bottom-6 left-1/2 flex -translate-x-1/2 flex-col items-center gap-1 text-xs font-medium text-ink-faint hover:text-ink"
      >
        {words.toMap}
        <svg width={14} height={14} viewBox="0 0 14 14" aria-hidden className="motion-safe:animate-bounce">
          <path d="M2 5 L7 10 L12 5" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </a>
      {toast.element}
    </section>
  );
}

/** 바로가기 (새 탭) */
function ExternalIcon() {
  return (
    <svg width={12} height={12} viewBox="0 0 12 12" aria-hidden className="opacity-70">
      <path d="M4.5 2.5 H9.5 V7.5 M9.5 2.5 L3 9" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** 복사 */
function CopyIcon() {
  return (
    <svg width={13} height={13} viewBox="0 0 13 13" aria-hidden className="opacity-70">
      <rect x={4} y={4} width={7.5} height={7.5} rx={1.8} fill="none" stroke="currentColor" strokeWidth={1.4} />
      <path d="M8.5 1.5 H3.3 A1.8 1.8 0 0 0 1.5 3.3 V8.5" fill="none" stroke="currentColor" strokeWidth={1.4} strokeLinecap="round" />
    </svg>
  );
}

/**
 * 글을 클립보드로. navigator.clipboard는 https·localhost에서만 있어서
 * (개발 서버를 Tailscale IP의 http로 열면 없다) 안 되면 옛 방식(숨긴 textarea + copy)으로.
 */
async function copyText(text: string): Promise<boolean> {
  try {
    if (window.isSecureContext && navigator.clipboard) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // 권한 거절 등 — 아래 옛 방식으로
  }
  const back = document.activeElement as HTMLElement | null;
  const area = document.createElement('textarea');
  area.value = text;
  area.setAttribute('readonly', '');
  area.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
  document.body.appendChild(area);
  area.select();
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  area.remove();
  back?.focus(); // 고른 자리(버튼)로 포커스 되돌리기
  return ok;
}
