import { LINK_KINDS, hasFullView, type Lang } from '../core/model';
import { formatPeriod } from '../core/month';
import type { Site, SiteNode } from '../core/site';
import type { Words } from './words';

type Props = {
  node: SiteNode;
  site: Site;
  byId: ReadonlyMap<string, SiteNode>;
  lang: Lang;
  words: Words;
  size: 'peek' | 'full';
  onExpand(): void;
  onShrink(): void;
  onClose(): void;
  onSelect(id: string): void;
};

/**
 * 미리보기 ↔ 크게 보기. 같은 패널이 커진다 (별도 페이지 없음).
 * TODO(3단계 모션): 지금은 width 전환 — GPU 합성으로 바꿀 것 (transform / View Transitions)
 */
export function Panel({ node, site, byId, lang, words, size, onExpand, onShrink, onClose, onSelect }: Props) {
  const t = node.text[lang];
  const full = size === 'full';
  const canExpand = hasFullView(node);
  /** 기간 · 자리 · 인원 */
  const meta = [formatPeriod(node.period, words.ongoing), t.context, node.team && words.team(node.team)].filter(Boolean);
  const links = LINK_KINDS.filter((kind) => node.links[kind]);
  const took = (from: string) => site.edges.find((e) => e.from === from && e.to === node.id)?.took[lang];

  return (
    <aside
      aria-label={t.title}
      className={`fixed inset-y-0 right-0 z-20 flex flex-col border-l border-ink/15 bg-paper shadow-[-8px_0_24px_-16px_rgba(0,0,0,0.25)] transition-[width] duration-300 ease-out ${
        full ? 'w-[min(56rem,100vw)]' : 'w-[min(24rem,100vw)]'
      }`}
    >
      <div className="flex justify-end gap-4 px-6 pt-4 text-sm text-ink-soft">
        {canExpand && (
          <button onClick={full ? onShrink : onExpand} className="hover:text-ink">
            {full ? words.shrink : words.expand}
          </button>
        )}
        <button onClick={onClose} className="hover:text-ink">
          {words.close}
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-6 pt-2 pb-16">
        <h2 className="font-serif text-2xl">
          {t.title}
          {node.unfinished && <span className="ml-2 align-middle font-sans text-xs text-ink-faint">{words.unfinished}</span>}
        </h2>
        <p className="mt-1 text-xs text-ink-faint">{meta.join(' · ')}</p>
        {t.summary && <p className="mt-4 text-ink-soft">{t.summary}</p>}
        {t.role && <p className="mt-3 text-sm">{t.role}</p>}
        {node.stack.length > 0 && <p className="mt-3 text-xs text-ink-soft">{node.stack.join(' · ')}</p>}
        {links.length > 0 && (
          <p className="mt-4 flex gap-4 text-sm">
            {links.map((kind) => (
              <a key={kind} href={node.links[kind]} target="_blank" rel="noreferrer" className="text-indigo underline underline-offset-4">
                {words.links[kind]}
              </a>
            ))}
          </p>
        )}

        {/* 크게 보기가 없는 노드(활동·미완)는 어디서 와서 어디로 갔는지가 핵심이라 미리보기에도 */}
        {!canExpand && (
          <>
            <Flow title={words.upstream} ids={node.upstream} byId={byId} lang={lang} onSelect={onSelect} note={took} />
            <Flow title={words.downstream} ids={node.downstream} byId={byId} lang={lang} onSelect={onSelect} />
          </>
        )}

        {full && (
          <>
            {t.fallback && <p className="mt-6 text-xs text-ink-faint">{words.fallback}</p>}
            <Flow title={words.upstream} ids={node.upstream} byId={byId} lang={lang} onSelect={onSelect} note={took} />
            {/* 본문 = 내가 쓴 md를 빌드 때 HTML로 바꾼 것. 바깥 입력이 아니라 그대로 넣는다 */}
            <div className="prose-ink mt-8" dangerouslySetInnerHTML={{ __html: t.html }} />
            <Flow title={words.downstream} ids={node.downstream} byId={byId} lang={lang} onSelect={onSelect} />
          </>
        )}
      </div>
    </aside>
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

/** 因(상류) · 果(하류) 목록 */
function Flow({ title, ids, byId, lang, onSelect, note }: FlowProps) {
  if (!ids.length) return null;
  return (
    <section className="mt-8">
      <h3 className="font-serif text-sm tracking-widest text-ink-faint">{title}</h3>
      <ul className="mt-2 space-y-1">
        {ids.map((id) => (
          <li key={id}>
            <button onClick={() => onSelect(id)} className="font-serif hover:text-indigo">
              {byId.get(id)?.text[lang].title ?? id}
            </button>
            {note?.(id) && <span className="ml-2 text-sm text-ink-soft">— {note(id)}</span>}
          </li>
        ))}
      </ul>
    </section>
  );
}
