import { useEffect, useLayoutEffect, useMemo } from 'react';
import { LANGS, hasFullView } from '../core/model';
import { PROFILE } from './profile';
import { Intro } from './Intro';
import { PHONE_QUERY, PhoneMap } from './map/PhoneMap';
import { RiverMap } from './map/RiverMap';
import { LargeView } from './LargeView';
import { closeOpen, routeUrl, useRoute } from './route';
import { useSite } from './site';
import { useMedia } from './useMedia';
import { WORDS } from './words';

/**
 * 한 페이지 두 화면: 위 100% = 소개와 개요 (Intro) / 아래 100% = 지도 (RiverMap).
 * 폰(640px 미만)에선 지도 대신 세로 git graph (PhoneMap) — 화면 높이에 안 묶이고 페이지와 같이 내려간다.
 * 지도: hover → 미리보기 (마우스를 따라다니는 카드) / 클릭 → 크게보기 (모달, LargeView).
 * 크게보기는 끝낸 프로젝트면 주소가 바뀌고(<base>/<id>), 활동·미완·구역이면 주소 없이 뜬다.
 * 어느 쪽이든 방문 기록에 한 칸 → 뒤로가기로 닫힌다 (route.ts).
 *
 * 모달이 떠 있으면 그 뒤는 늘 지도 화면이다 — 공유 링크로 바로 들어와도, 대표 카드를 눌러도 같은 모습.
 */
export default function App() {
  const site = useSite();
  const { route, go } = useRoute();
  const words = WORDS[route.lang];
  const phone = useMedia(PHONE_QUERY);

  const byId = useMemo(() => new Map(site.nodes.map((n) => [n.id, n])), [site]);
  /** 크게 열 수 있는 건 끝낸 프로젝트만 — 활동·미완 주소로 들어오면 그냥 페이지 */
  const canOpen = (id: string) => {
    const node = byId.get(id);
    return !!node && hasFullView(node);
  };
  const openId = route.open && canOpen(route.open) ? route.open : null;
  /** 주소 없이 연 모달 (활동·미완·구역) */
  const peekId = !openId && route.peek && byId.has(route.peek) ? route.peek : null;
  const shown = byId.get(openId ?? peekId ?? '');
  const nextLang = LANGS[(LANGS.indexOf(route.lang) + 1) % LANGS.length];

  /**
   * 노드 열기. 끝낸 프로젝트는 주소와 함께, 나머지는 주소 없이.
   * 모달 안에서 다른 노드로 옮겨 가면 기록을 쌓지 않는다 — 닫으면(뒤로가면) 한 번에 페이지로
   */
  const open = (id: string) => {
    const how = shown ? 'replace' : 'push';
    if (canOpen(id)) go({ ...route, open: id, peek: null }, how);
    else go({ ...route, open: null, peek: id }, how);
  };
  const close = () => {
    if (shown) closeOpen(route, go);
  };
  /** 첫 화면(대표 카드 · 주력 기술): 지도 화면까지 내려간 다음 모달 — 공유 링크로 들어온 모습과 같게 */
  const openFromIntro = (id: string) => scrollToMap(() => open(id));

  // 없는 노드 · 주소 없는 노드(활동·미완)의 주소로 들어오면 (404.html로 온 오타 주소 포함) 주소창을 그 언어 지도 주소로 고쳐 둔다
  useEffect(() => {
    if (route.open && !openId) go({ ...route, open: null, peek: null }, 'replace');
  }, [route, openId, go]);

  // 모달이 뜨면 그 뒤를 지도 화면으로 (공유 링크·앞으로가기로 들어온 경우). 이미 지도면 그대로.
  // 지도 위쪽이 화면 아래에 있을 때만 (= 소개가 보일 때) — 폰 지도는 길어서 지도 안을 보던 중이면 끌어올리지 않는다
  useLayoutEffect(() => {
    const map = document.getElementById('map');
    if (shown && map && map.getBoundingClientRect().top > 1) map.scrollIntoView({ behavior: 'instant', block: 'start' });
  }, [shown]);

  useEffect(() => {
    document.documentElement.lang = route.lang;
  }, [route.lang]);

  useEffect(() => {
    document.title = openId && shown ? `${shown.text[route.lang].title} · ${PROFILE.name[route.lang]}` : PROFILE.name[route.lang];
  }, [openId, shown, route.lang]);

  return (
    <>
      <Intro
        site={site}
        lang={route.lang}
        words={words}
        langHref={routeUrl({ ...route, lang: nextLang })}
        onLang={() => go({ ...route, lang: nextLang }, 'replace')}
        onOpen={openFromIntro}
      />

      {/* 지도 화면: 양옆을 조금 비워서 지도 밖에서 휠을 굴리면 페이지가 움직인다. 폰은 높이에 안 묶인다 */}
      <section id="map" aria-labelledby="map-title" className={`flex flex-col px-3 pt-6 sm:px-8 sm:pb-8 ${phone ? 'min-h-dvh pb-8' : 'h-dvh pb-4'}`}>
        <div className="mb-3 flex flex-wrap items-baseline gap-x-3 gap-y-1 px-1">
          <h2 id="map-title" className="text-lg font-bold tracking-tight">
            {words.mapTitle}
          </h2>
          <p className="text-sm text-ink-faint">{phone ? words.mapHintPhone : words.mapHint}</p>
        </div>
        {!site.nodes.length ? (
          <p className="grid flex-1 place-items-center rounded-3xl border border-line text-ink-faint">{words.empty}</p>
        ) : phone ? (
          <div className="overflow-clip rounded-3xl border border-line pb-2">
            <PhoneMap site={site} lang={route.lang} words={words} selected={shown?.id} onSelect={open} />
          </div>
        ) : (
          <div className="relative min-h-0 flex-1 overflow-hidden rounded-3xl border border-line">
            <RiverMap site={site} lang={route.lang} words={words} selected={shown?.id} onSelect={open} />
          </div>
        )}
      </section>

      {shown && <LargeView node={shown} site={site} byId={byId} lang={route.lang} words={words} onClose={close} onSelect={open} />}
    </>
  );
}

/**
 * 지도 화면까지 (부드럽게) 내려간 다음 then. 이미 지도 화면이면 바로.
 * 다 내려갔는지는 scrollend로, 그게 없는 브라우저는 스크롤이 잠깐 멈추면.
 * 모달을 먼저 띄우면 페이지 스크롤이 잠겨서 내려가다 멈추니까 꼭 다 간 다음에
 */
function scrollToMap(then: () => void) {
  const map = document.getElementById('map');
  if (!map || Math.abs(map.getBoundingClientRect().top) <= 1) return then();
  let quiet = 0;
  const finish = () => {
    window.clearTimeout(quiet);
    window.clearTimeout(cap);
    window.removeEventListener('scroll', onScroll);
    window.removeEventListener('scrollend', finish);
    then();
  };
  const onScroll = () => {
    window.clearTimeout(quiet);
    quiet = window.setTimeout(finish, 150);
  };
  const cap = window.setTimeout(finish, 1500);
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('scrollend', finish);
  quiet = window.setTimeout(finish, 300); // 스크롤이 아예 안 일어나는 경우
  map.scrollIntoView({ block: 'start' }); // 부드럽게는 CSS(scroll-behavior)가 — 움직임 줄이기 설정이면 바로
}
