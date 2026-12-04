import { useCallback, useEffect, useMemo, useState } from 'react';
import { LANGS, SITE_NAME, hasFullView } from '../core/model';
import { FeaturedCards } from './FeaturedCards';
import { Panel } from './Panel';
import { PROFILE } from './profile';
import { RiverMap } from './RiverMap';
import { closeOpen, routeUrl, useRoute } from './route';
import { useSite } from './site';
import { WORDS } from './words';

/**
 * hover → 팝업 (RiverMap) / 클릭 → 미리보기 패널 (peek, 주소 안 바뀜) / 크게 보기 → 주소 바뀜 (<base>/<id>)
 */
export default function App() {
  const site = useSite();
  const { route, go } = useRoute();
  const [peek, setPeek] = useState<string | null>(null);
  const words = WORDS[route.lang];

  const byId = useMemo(() => new Map(site.nodes.map((n) => [n.id, n])), [site]);
  /** 크게 열 수 있는 건 끝낸 프로젝트만 — 활동·미완 주소로 들어오면 지도만 */
  const canOpen = (id: string) => {
    const node = byId.get(id);
    return !!node && hasFullView(node);
  };
  const openId = route.open && canOpen(route.open) ? route.open : null;
  const shown = byId.get(openId ?? peek ?? '');
  const nextLang = LANGS[(LANGS.indexOf(route.lang) + 1) % LANGS.length];

  /** 대표작 카드: 최근 것부터. 올리면 지도에서 그 계보를 밝힌다 */
  const featured = useMemo(
    () => site.nodes.filter((n) => n.featured).sort((a, b) => b.period.from.localeCompare(a.period.from)),
    [site],
  );
  const [focus, setFocus] = useState<string | null>(null);

  const expand = (id: string) => go({ ...route, open: id });
  /** 카드 → 바로 크게 보기. 이미 크게 연 걸 바꾸는 거면 기록을 쌓지 않는다 */
  const openFeatured = (id: string) => {
    if (!canOpen(id)) return setPeek(id);
    go({ ...route, open: id }, openId ? 'replace' : undefined);
  };
  /** 크게 → 미리보기 */
  const shrink = useCallback(() => {
    setPeek(openId);
    closeOpen(route, go);
  }, [openId, route, go]);
  const close = () => {
    if (openId) closeOpen(route, go);
    setPeek(null);
  };
  /**
   * 크게 연 채로 다른 프로젝트로 가면 기록을 쌓지 않고 바꿔치기 — 닫으면 한 번에 지도로.
   * 활동·미완은 크게 보기가 없으니 크게 연 걸 닫고 미리보기로
   */
  const select = (id: string) => {
    if (!openId) return setPeek(id);
    if (canOpen(id)) return go({ ...route, open: id }, 'replace');
    setPeek(id);
    closeOpen(route, go);
  };

  useEffect(() => {
    document.documentElement.lang = route.lang;
  }, [route.lang]);

  useEffect(() => {
    document.title = openId && shown ? `${shown.text[route.lang].title} · ${SITE_NAME}` : SITE_NAME;
  }, [openId, shown, route.lang]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (openId) shrink();
      else setPeek(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [openId, shrink]);

  const link = 'underline decoration-ink/25 underline-offset-4 hover:text-ink hover:decoration-ink';
  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      {/* 머리글: 누구인지 · 한 줄 · 이력서와 연락처를 스크롤 없이. 지도는 그 아래 남은 화면 전체 */}
      <header className="relative z-10 flex shrink-0 items-start justify-between gap-6 border-b border-ink/10 px-6 pt-5 pb-4 sm:px-10">
        <div className="min-w-0">
          <h1 className="font-serif text-2xl tracking-[0.2em]">{PROFILE.name[route.lang]}</h1>
          <p className="mt-1 text-sm text-ink-soft">{PROFILE.headline[route.lang]}</p>
          <ul className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-ink-soft">
            <li>
              <a
                href={`${import.meta.env.BASE_URL}${PROFILE.resume}`}
                className="inline-block rounded-[3px] border border-seal px-2.5 py-1 text-seal hover:bg-seal hover:text-paper"
              >
                {words.resume}
              </a>
            </li>
            <li>
              <a href={PROFILE.github} className={link}>
                GitHub
              </a>
            </li>
            <li>
              <a href={PROFILE.blog} className={link}>
                {words.blog}
              </a>
            </li>
            <li>
              <a href={`mailto:${PROFILE.email}`} className={link}>
                {PROFILE.email}
              </a>
            </li>
          </ul>
        </div>
        <a
          href={routeUrl({ ...route, lang: nextLang })}
          onClick={(e) => {
            e.preventDefault();
            go({ ...route, lang: nextLang }, 'replace');
          }}
          className="shrink-0 text-sm text-ink-soft hover:text-ink"
        >
          {words.otherLang}
        </a>
      </header>

      <FeaturedCards nodes={featured} lang={route.lang} words={words} onOpen={openFeatured} onFocus={setFocus} />

      <main className="relative min-h-0 flex-1">
        {site.nodes.length ? (
          <RiverMap site={site} lang={route.lang} words={words} selected={shown?.id} focus={focus} onSelect={select} />
        ) : (
          <p className="grid h-full place-items-center text-ink-faint">{words.empty}</p>
        )}
      </main>

      {shown && (
        <Panel
          node={shown}
          site={site}
          byId={byId}
          lang={route.lang}
          words={words}
          size={openId ? 'full' : 'peek'}
          onExpand={() => expand(shown.id)}
          onShrink={shrink}
          onClose={close}
          onSelect={select}
        />
      )}
    </div>
  );
}
