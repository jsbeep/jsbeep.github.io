import {
  DEFAULT_LANG,
  LINK_KINDS,
  NODE_KINDS,
  hasFullView,
  type ContentModel,
  type Lang,
  type LinkKind,
  type NodeKind,
} from '../core/model';
import { currentMonth } from '../core/month';
import { blankText } from '../core/text';
import { patchNode, patchPeriod, patchText, setLink, setTook, type Update } from './ops';
import { Field, LangTabs, MonthInput, Section } from './ui';

const KIND_LABELS: Record<NodeKind, string> = {
  project: '프로젝트',
  activity: '활동 (미리보기까지만)',
  region: '구역 (학교·연구실처럼 품는 곳)',
};
const LINK_LABELS: Record<LinkKind, string> = { demo: '데모', repo: '코드', paper: '논문', devlog: '작업기 (블로그)' };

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
  const project = (node.kind ?? 'project') === 'project';

  return (
    <div className="space-y-6 p-4">
      <header>
        <h2 className="font-serif text-lg">{titleOf(id)}</h2>
        <p className="text-xs text-ink-faint">
          id <code>{id}</code> ·{' '}
          {hasFullView(node)
            ? `주소 ${import.meta.env.BASE_URL}${id} — 이력서에 박히니 바꾸지 않기`
            : '크게 보기가 없는 노드(활동·미완)라 주소도 없음'}
        </p>
      </header>

      <Section title="종류">
        <div className="flex gap-4 text-xs text-ink-soft">
          {NODE_KINDS.map((kind) => (
            <label key={kind} className="flex items-center gap-1.5">
              <input
                type="radio"
                checked={(node.kind ?? 'project') === kind}
                onChange={() => update((m) => patchNode(m, id, { kind: kind === 'project' ? undefined : kind }))}
              />
              {KIND_LABELS[kind]}
            </label>
          ))}
        </div>
        {project && (
          <label className="flex items-center gap-1.5 text-xs text-ink-soft">
            <input
              type="checkbox"
              checked={!!node.unfinished}
              onChange={(e) => update((m) => patchNode(m, id, { unfinished: e.target.checked || undefined }))}
            />
            미완 — 끝내지 못했지만 이후에 영향을 준 것 (흐리게, 미리보기까지만)
          </label>
        )}
      </Section>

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

      {/* 기술은 활동에도 (연구실 세미나에서 처음 쓴 Python처럼) — 인원·대표작은 프로젝트만 */}
      {(project || node.kind === 'activity') && (
        <Section title="한눈에">
          {project && (
            <div className="flex items-end gap-4">
              <label className="block w-24">
                <span className="mb-1 block text-xs text-ink-soft">인원 (1 = 개인)</span>
                <input
                  type="number"
                  min={1}
                  className="w-full rounded-[3px] border border-ink/20 bg-white/50 px-2 py-1 focus:border-indigo focus:outline-none"
                  value={node.team ?? ''}
                  onChange={(e) => update((m) => patchNode(m, id, { team: e.target.value ? Number(e.target.value) : undefined }))}
                />
              </label>
              <label className="flex items-center gap-1.5 pb-1.5 text-xs text-ink-soft">
                <input
                  type="checkbox"
                  checked={!!node.featured}
                  onChange={(e) => update((m) => patchNode(m, id, { featured: e.target.checked || undefined }))}
                />
                대표작
              </label>
            </div>
          )}
          <Field
            label="기술 — 내가 맡은 부분만, 쉼표로, 중요한 순서로 4–5개"
            placeholder="React, Firebase"
            value={(node.stack ?? []).join(', ')}
            onChange={(v) => update((m) => patchNode(m, id, { stack: v ? v.split(/, ?/) : undefined }))}
          />
        </Section>
      )}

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
        <Field
          label={project ? '자리 — 수업·캡스톤·연구실 등' : '기관'}
          value={text.context}
          onChange={(context) => update((m) => patchText(m, lang, id, { context }))}
        />
        {project && (
          <Field
            label="맡은 것 — 팀일 때 한 줄"
            rows={2}
            value={text.role}
            onChange={(role) => update((m) => patchText(m, lang, id, { role }))}
          />
        )}
        {upstream.map((from) => (
          <Field
            key={from}
            label={`緣 ← ${titleOf(from)}에서 가져온 것`}
            value={text.took[from] ?? ''}
            onChange={(memo) => update((m) => setTook(m, lang, id, from, memo))}
          />
        ))}
        <Field
          label={hasFullView(node) ? '본문 — 마크다운 (노션에서 복사해 붙여넣기 OK)' : '본문 — 크게 보기가 없는 노드라 화면에 안 보임'}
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
