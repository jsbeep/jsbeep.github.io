import { useCallback, useEffect, useMemo, useState } from 'react';
import { LANGS, SITE_NAME, hasFullView } from '../core/model';
import { NodeList } from './NodeList';
import { Panel } from './Panel';
import { closeOpen, routeUrl, useRoute } from './route';
import { useSite } from './site';
import { WORDS } from './words';

/**
 * 0단계 임시 화면 — 데이터가 끝까지 흐르는지 보는 용도.
 * 1단계에서 NodeList 자리를 강 지도로 바꾼다. 패널·주소 흐름은 그대로 간다.
 *
 * hover → 팝업 (NodeList) / 클릭 → 미리보기 패널 (peek, 주소 안 바뀜) / 크게 보기 → 주소 바뀜 (<base>/<id>)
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

  const expand = (id: string) => go({ ...route, open: id });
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

  return (
    <div className="min-h-dvh">
      <header className="flex items-baseline justify-between px-6 py-6 sm:px-10">
        <h1 className="font-serif text-2xl tracking-[0.2em]">{SITE_NAME}</h1>
        <a
          href={routeUrl({ ...route, lang: nextLang })}
          onClick={(e) => {
            e.preventDefault();
            go({ ...route, lang: nextLang }, 'replace');
          }}
          className="text-sm text-ink-soft hover:text-ink"
        >
          {words.otherLang}
        </a>
      </header>

      <main className="px-6 pb-24 sm:px-10">
        {site.nodes.length ? (
          <NodeList nodes={site.nodes} lang={route.lang} words={words} selected={shown?.id} onSelect={select} />
        ) : (
          <p className="text-ink-faint">{words.empty}</p>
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
