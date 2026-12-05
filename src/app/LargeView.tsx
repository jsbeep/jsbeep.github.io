import { useEffect, useLayoutEffect, useRef } from 'react';
import { LINK_KINDS, hasFullView, showsBody, type Lang } from '../core/model';
import { formatPeriod } from '../core/month';
import type { Site, SiteNode } from '../core/site';
import { linkSite } from './linkSite';
import { Scrollbar } from './Scrollbar';
import { StackTags } from './StackTags';
import { useMedia } from './useMedia';
import type { Words } from './words';

type Props = {
  node: SiteNode;
  site: Site;
  byId: ReadonlyMap<string, SiteNode>;
  lang: Lang;
  words: Words;
  onClose(): void;
  /** 앞뒤 목록에서 다른 노드로 */
  onSelect(id: string): void;
};

/**
 * 크게보기 — 노드를 누르면 뜨는 모달 (<dialog>: 포커스 가두기 · Esc · 닫으면 포커스 되돌리기를 브라우저가 한다).
 * 끝낸 프로젝트 = 주소 /<base>/<id> + 본문까지. 활동·미완·구역 = 주소 없이, 앞뒤 흐름까지.
 * 바깥(어두운 곳)을 눌러도, 뒤로가기로도 닫힌다.
 * (미리보기는 지도 쪽: map/HoverPreview.tsx)
 */
export function LargeView({ node, site, byId, lang, words, onClose, onSelect }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const body = useRef<HTMLDivElement>(null);
  // 지워지기 전에 close()해야 브라우저가 포커스를 연 자리로 돌려준다 → layout effect 정리에서
  useLayoutEffect(() => {
    const d = dialog.current;
    if (!d) return;
    d.showModal();
    return () => d.close();
  }, []);
  // 모달 안에서 다른 노드로 가면 맨 위부터
  // 중괄호 필수: Chrome은 scrollTo가 Promise를 돌려줘서, 그대로 돌려주면 React가 정리 함수로 부르다 죽는다
  useEffect(() => {
    body.current?.scrollTo(0, 0);
  }, [node.id]);

  const t = node.text[lang];
  const full = hasFullView(node);
  /** 본문을 보이나 — 끝낸 프로젝트 + 활동 */
  const prose = showsBody(node) && !!t.html;
  const kind = node.unfinished ? 'unfinished' : node.kind === 'project' && node.featured ? 'featured' : node.kind;
  /** 기간 · 자리 · 인원 */
  const meta = [formatPeriod(node.period, words.ongoing), t.context, node.team && words.team(node.team)].filter(Boolean);
  const links = LINK_KINDS.filter((k) => node.links[k]);
  const took = (from: string) => site.edges.find((e) => e.from === from && e.to === node.id)?.took[lang];
  /** 맨 위 미디어 (12-05): 영상이 있으면 영상(대표 그림은 첫 화면으로), 없으면 대표 그림·영상 */
  const heroVideo = node.video ?? (node.cover?.kind === 'video' ? node.cover.url : undefined);
  /** 동작 줄이기를 켠 사람에겐 저절로 안 틂 (눌러서 재생) */
  const calm = useMedia('(prefers-reduced-motion: reduce)');
  const heroImage = node.cover?.kind === 'image' ? node.cover.url : undefined;

  return (
    <dialog
      ref={dialog}
      aria-label={t.title}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => e.target === e.currentTarget && onClose()}
      className={`large-view m-auto w-[calc(100vw-2rem)] overflow-hidden rounded-3xl border border-line bg-paper p-0 text-ink shadow-2xl ${
        full ? 'max-w-3xl' : prose ? 'max-w-2xl' : 'max-w-lg'
      }`}
    >
      <button
        type="button"
        onClick={onClose}
        aria-label={words.close}
        className="absolute top-4 right-4 z-10 grid size-9 place-items-center rounded-full bg-paper/90 text-ink-soft hover:bg-surface hover:text-ink"
      >
        <svg width={14} height={14} viewBox="0 0 14 14" aria-hidden>
          <path d="M3 3 L11 11 M11 3 L3 11" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" />
        </svg>
      </button>

      <div ref={body} className="hide-scrollbar max-h-[min(88dvh,60rem)] overflow-y-auto px-6 pt-10 pb-10 sm:px-10">
        {/* 미디어는 제목 위에 가장자리까지 꽉 차게. 영상은 열면 소리 없이 저절로 되풀이 — 제어기능은 남겨서 소리·되감기는 직접 */}
        {(heroVideo || heroImage) && (
          <div className="-mx-6 -mt-10 mb-7 overflow-hidden border-b border-line bg-surface sm:-mx-10">
            {heroVideo ? (
              <video
                src={heroVideo}
                poster={heroImage}
                controls
                playsInline
                muted
                loop
                autoPlay={!calm}
                preload={calm ? 'metadata' : 'auto'}
                aria-label={`${t.title} — ${words.links.video}`}
                className="block aspect-video w-full bg-black"
              />
            ) : (
              <img src={heroImage} alt="" className="block max-h-[min(60dvh,30rem)] w-full object-cover" />
            )}
          </div>
        )}
        <p className="text-xs font-medium text-ink-faint">{words.kinds[kind]}</p>
        <h2 className="mt-1 pr-10 text-2xl font-bold tracking-tight">{t.title}</h2>
        <p className="mt-1.5 text-sm text-ink-faint">{meta.join(' · ')}</p>
        {t.summary && <p className="mt-5 text-[15px] leading-relaxed text-ink-soft">{t.summary}</p>}
        {t.role && <p className="mt-3 text-sm">{t.role}</p>}
        <StackTags stack={node.stack} className="mt-4" />
        {links.length > 0 && (
          <p className="mt-5 flex flex-wrap gap-2">
            {links.map((k, i) => {
              // 목적지 로고 (노션 등) — 이름만으론 어디로 가는지 모를 때 (linkSite.ts)
              const site = linkSite(node.links[k]!);
              return (
                <a
                  key={k}
                  href={node.links[k]}
                  target="_blank"
                  rel="noreferrer"
                  title={site?.name}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors ${
                    i === 0 ? 'bg-ink text-paper hover:bg-ink-soft' : 'border border-line text-ink hover:border-ink-faint'
                  }`}
                >
                  {site && (
                    // 우리 repo의 svg 파일 그대로 (바깥 입력 아님)
                    <span aria-hidden className="block size-4 shrink-0 [&>svg]:size-full" dangerouslySetInnerHTML={{ __html: site.svg }} />
                  )}
                  <span>
                    {words.links[k]}
                    {site && <span className="sr-only"> ({site.name})</span>} ↗
                  </span>
                </a>
              );
            })}
          </p>
        )}

        {(full || prose) && t.fallback && <p className="mt-6 text-xs text-ink-faint">{words.fallback}</p>}
        <Flow title={words.upstream} ids={node.upstream} byId={byId} lang={lang} onSelect={onSelect} note={took} />
        {/* 본문 = 내가 쓴 md를 빌드 때 HTML로 바꾼 것. 바깥 입력이 아니라 그대로 넣는다 */}
        {prose && <div className="prose-ink mt-8 border-t border-line pt-2" dangerouslySetInnerHTML={{ __html: t.html }} />}
        <Flow title={words.downstream} ids={node.downstream} byId={byId} lang={lang} onSelect={onSelect} />
      </div>
      {/* 브라우저 막대 대신 — 지도와 같은 알약. 닫기 버튼 아래부터 (12-05) */}
      <Scrollbar scroller={body} axis="y" className="top-16 right-1 bottom-6" watch={node.id} />
    </dialog>
  );
}

type FlowProps = {
  title: string;
  ids: string[];
  byId: ReadonlyMap<string, SiteNode>;
  lang: Lang;
  onSelect(id: string): void;
  note?: (id: string) => string | undefined;
};

/** 흘러든 것(상류) · 흘러간 것(하류) */
function Flow({ title, ids, byId, lang, onSelect, note }: FlowProps) {
  if (!ids.length) return null;
  return (
    <section className="mt-8">
      <h3 className="text-xs font-semibold text-ink-faint">{title}</h3>
      <ul className="mt-2 divide-y divide-line rounded-2xl border border-line">
        {ids.map((id) => (
          <li key={id}>
            <button onClick={() => onSelect(id)} className="block w-full px-4 py-2.5 text-left text-sm hover:bg-surface">
              <span className="font-medium">{byId.get(id)?.text[lang].title ?? id}</span>
              {note?.(id) && <span className="mt-0.5 block text-[13px] text-ink-soft">{note(id)}</span>}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
