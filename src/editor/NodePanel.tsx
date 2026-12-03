import { DEFAULT_LANG, LINK_KINDS, type ContentModel, type Lang, type LinkKind } from '../core/model';
import { currentMonth } from '../core/month';
import { blankText } from '../core/text';
import { patchPeriod, patchText, setLink, setTook, type Update } from './ops';
import { Field, LangTabs, MonthInput, Section } from './ui';

const LINK_LABELS: Record<LinkKind, string> = { demo: '데모', repo: '코드', devlog: '작업기 (블로그)' };

type Props = {
  model: ContentModel;
  id: string;
  /** 언어 탭은 노드를 옮겨 다녀도 유지 — 번역할 때 en 고정하고 노드만 넘기게 */
  lang: Lang;
  onLang(lang: Lang): void;
  update: Update;
  onRemove(): void;
};

export function NodePanel({ model, id, lang, onLang, update, onRemove }: Props) {
  const node = model.graph.nodes.find((n) => n.id === id);
  if (!node) return null;

  const text = model.texts[lang][id] ?? blankText();
  const titleOf = (nid: string) => model.texts[DEFAULT_LANG][nid]?.title || nid;
  const upstream = model.graph.edges.filter((e) => e.to === id).map((e) => e.from);
  const ongoing = node.period.to === undefined;

  return (
    <div className="space-y-6 p-4">
      <header>
        <h2 className="font-serif text-lg">{titleOf(id)}</h2>
        <p className="text-xs text-ink-faint">
          id <code>{id}</code> · 주소 {import.meta.env.BASE_URL}{id} — 이력서에 박히니 바꾸지 않기
        </p>
      </header>

      <Section title="기간">
        <div className="flex items-center gap-2">
          <MonthInput value={node.period.from} onChange={(from) => update((m) => patchPeriod(m, id, { from }))} />
          <span className="text-ink-faint">–</span>
          <MonthInput
            value={node.period.to ?? ''}
            disabled={ongoing}
            onChange={(to) => update((m) => patchPeriod(m, id, { to }))}
          />
        </div>
        <label className="flex items-center gap-2 text-xs text-ink-soft">
          <input
            type="checkbox"
            checked={ongoing}
            onChange={(e) => update((m) => patchPeriod(m, id, { to: e.target.checked ? undefined : currentMonth() }))}
          />
          흐르는 중
        </label>
      </Section>

      <Section title="링크">
        {LINK_KINDS.map((kind) => (
          <Field
            key={kind}
            label={LINK_LABELS[kind]}
            type="url"
            placeholder="https://"
            value={node.links?.[kind] ?? ''}
            onChange={(url) => update((m) => setLink(m, id, kind, url))}
          />
        ))}
      </Section>

      <Section title="글">
        <LangTabs value={lang} onChange={onLang} />
        {lang !== DEFAULT_LANG && !text.title.trim() && (
          <p className="text-xs text-ink-faint">제목을 쓰면 이 언어로 보여요. 그 전엔 {DEFAULT_LANG} 글이 대신 보여요.</p>
        )}
        <Field label="제목" value={text.title} onChange={(title) => update((m) => patchText(m, lang, id, { title }))} />
        <Field
          label="한 줄 소개"
          rows={2}
          value={text.summary}
          onChange={(summary) => update((m) => patchText(m, lang, id, { summary }))}
        />
        {upstream.map((from) => (
          <Field
            key={from}
            label={`緣 ← ${titleOf(from)}에서 가져온 것`}
            value={text.took[from] ?? ''}
            onChange={(memo) => update((m) => setTook(m, lang, id, from, memo))}
          />
        ))}
        <Field
          label="본문 — 마크다운 (노션에서 복사해 붙여넣기 OK)"
          rows={18}
          mono
          value={text.body}
          onChange={(body) => update((m) => patchText(m, lang, id, { body }))}
        />
      </Section>

      <button
        className="text-xs text-seal underline underline-offset-4"
        onClick={() => {
          if (window.confirm(`'${id}' 노드를 지울까요?\n이어진 緣도 같이 빠지고, 글 파일은 남아요.`)) onRemove();
        }}
      >
        노드 지우기
      </button>
    </div>
  );
}
