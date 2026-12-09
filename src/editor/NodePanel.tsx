import { mediaKind, type MediaIndex } from '../core/media';
import {
  DEFAULT_LANG,
  FILE_LINKS,
  LANGS,
  LINK_KINDS,
  NODE_KINDS,
  hasFullView,
  showsBody,
  type ContentModel,
  type Lang,
  type LinkKind,
  type NodeKind,
} from '../core/model';
import { currentMonth } from '../core/month';
import { blankText } from '../core/text';
import { STACK_ICON_FILES } from '../app/stack-icons/names';
import { MediaSection } from './MediaSection';
import { StackInput } from './StackInput';
import { stackPool } from './stackPick';
import { moveLink, patchNode, patchPeriod, patchText, setLane, setLink, setTook, type Update } from './ops';
import { SiteLinkField } from './SiteLinkField';
import { Button, Field, INPUT, LangTabs, MonthInput, Section } from './ui';

const KIND_LABELS: Record<NodeKind, string> = {
  project: '프로젝트',
  activity: '활동 (미리보기까지만)',
  region: '구역 (학교·연구실처럼 품는 곳)',
};
const LINK_LABELS: Record<LinkKind, string> = {
  service: '바로가기 — 실제로 쓰라고 배포한 곳',
  demo: '데모 — 보여 주기용',
  repo: '코드',
  paper: '논문',
  slides: '발표 자료',
  video: '영상 — 파일이면 크게 보기 안 재생기',
  devlog: '작업기 (블로그)',
};

/** 본문에 넣을 마크다운: 그림은 `![](이름)` (설명은 직접), 나머지는 링크 */
const snippet = (name: string) => (mediaKind(name) === 'image' || mediaKind(name) === 'video' ? `![](${name})` : `[${name}](${name})`);

type Props = {
  model: ContentModel;
  id: string;
  /** 언어 탭은 노드를 옮겨 다녀도 유지 — 번역할 때 en 고정하고 노드만 넘기게 */
  lang: Lang;
  onLang(lang: Lang): void;
  update: Update;
  onRemove(): void;
  media: MediaIndex;
  upload(id: string, file: File, replace?: string, sharp?: boolean): Promise<string | null>;
  removeMedia(id: string, name: string): Promise<boolean>;
  /** 임시: 손 다 봄 (usePolished) */
  polished: boolean;
  onPolished(on: boolean): void;
};

export function NodePanel({ model, id, lang, onLang, update, onRemove, media, upload, removeMedia, polished, onPolished }: Props) {
  const node = model.graph.nodes.find((n) => n.id === id);
  if (!node) return null;

  const files = media[id];
  const names = Object.keys(files ?? {}).sort();
  /** 본문(모든 언어)·링크에 이 이름이 있나 — 대충 보기용 (정확한 검사는 빌더) */
  const used = (name: string) => {
    const re = new RegExp(`(?<![a-z0-9-])(?:\\./)?${name.replace(/[.]/g, '\\.')}(?![a-z0-9.-])`);
    return (
      node.cover === name ||
      Object.values(node.links ?? {}).some((v) => v?.trim() === name) ||
      LANGS.some((l) => re.test(model.texts[l][id]?.body ?? ''))
    );
  };
  /** at 자리(없으면 끝)에 넣는다. 올리는 동안 고친 글이 있어도 지금 글에 넣는다 */
  const insertAt = (text: string, at?: number) =>
    update((m) => {
      const body = m.texts[lang][id]?.body ?? '';
      const i = Math.min(at ?? body.length, body.length);
      const pad = at === undefined && body && !body.endsWith('\n\n') ? (body.endsWith('\n') ? '\n' : '\n\n') : '';
      return patchText(m, lang, id, { body: body.slice(0, i) + pad + text + body.slice(i) });
    });
  const onFiles = async (list: File[], at: number) => {
    for (const file of list) {
      const name = await upload(id, file);
      if (!name) continue;
      const text = `${snippet(name)}\n`;
      insertAt(text, at);
      at += text.length;
    }
  };

  const text = model.texts[lang][id] ?? blankText();
  const titleOf = (nid: string) => model.texts[DEFAULT_LANG][nid]?.title || nid;
  const upstream = model.graph.edges.filter((e) => e.to === id).map((e) => e.from);
  const ongoing = node.period.to === undefined;
  const project = (node.kind ?? 'project') === 'project';

  return (
    <div className="space-y-6 p-4">
      <header>
        {/* 임시 (12-05): 하나씩 다듬으며 어디까지 했나 — docs/polished.json에 저장 */}
        <label
          className={`mb-3 flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium transition-colors ${
            polished ? 'border-emerald-500 bg-emerald-50 text-emerald-800 dark:border-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-300' : 'border-line text-ink-soft hover:border-ink-faint'
          }`}
        >
          <input type="checkbox" className="size-4 accent-emerald-600!" checked={polished} onChange={(e) => onPolished(e.target.checked)} />
          손 다 봄
          <span className="ml-auto text-xs font-normal text-ink-faint">임시 · docs/polished.json</span>
        </label>
        <h2 className="text-lg font-semibold">{titleOf(id)}</h2>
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

      {node.kind !== 'region' && (
        <Section title="지도 줄">
          {node.lane === undefined ? (
            <p className="text-xs text-ink-faint">자동 — 캔버스에서 위아래로 끌면 그 줄에 고정 (배포 지도도 그 자리)</p>
          ) : (
            <div className="flex items-center gap-2 text-xs text-ink-soft">
              <span>
                <b className="text-seal">{node.lane}</b>번 줄에 고정
              </span>
              <Button onClick={() => update((m) => setLane(m, id, undefined))}>고정 풀기</Button>
            </div>
          )}
        </Section>
      )}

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
          현재
        </label>
      </Section>

      {/* 기술은 활동에도 (연구실 세미나에서 처음 쓴 Python처럼) — 인원·대표는 프로젝트만 */}
      {(project || node.kind === 'activity') && (
        <Section title="한눈에">
          {project && (
            <div className="flex items-end gap-4">
              <label className="block w-24">
                <span className="mb-1.5 block text-xs font-medium text-ink-soft">인원 (1 = 개인)</span>
                <input
                  type="number"
                  min={1}
                  className={INPUT}
                  value={node.team ?? ''}
                  onChange={(e) => update((m) => patchNode(m, id, { team: e.target.value ? Number(e.target.value) : undefined }))}
                />
              </label>
              <label className="flex items-center gap-1.5 pb-2.5 text-xs text-ink-soft">
                <input
                  type="checkbox"
                  checked={!!node.featured}
                  onChange={(e) => update((m) => patchNode(m, id, { featured: e.target.checked || undefined }))}
                />
                대표
              </label>
            </div>
          )}
          <StackInput
            label="기술 — 내가 맡은 부분만, 중요한 순서로 4–5개 (끌어서 순서)"
            value={node.stack ?? []}
            pool={stackPool(model.graph.nodes, Object.keys(STACK_ICON_FILES))}
            onChange={(stack) => update((m) => patchNode(m, id, { stack: stack.length ? stack : undefined }))}
          />
        </Section>
      )}

      <Section title="링크">
        {LINK_KINDS.map((kind) => {
          // 바로가기·데모는 보통 둘 중 하나라 한 칸에서 고른다. 둘 다 들어 있으면 칸 둘로
          const bothSites = !!node.links?.service?.trim() && !!node.links?.demo?.trim();
          if (!bothSites && kind === 'demo') return null;
          if (!bothSites && kind === 'service')
            return (
              <SiteLinkField
                key={`site-${id}`}
                links={node.links}
                onChange={(kind, url) => update((m) => setLink(m, id, kind, url))}
                onMove={(from, to) => update((m) => moveLink(m, id, from, to))}
              />
            );
          const fileKind = kind in FILE_LINKS ? FILE_LINKS[kind as keyof typeof FILE_LINKS] : undefined;
          return (
            <Field
              key={kind}
              label={LINK_LABELS[kind]}
              type={fileKind ? 'text' : 'url'}
              placeholder={fileKind ? 'https:// 또는 미디어 파일 이름' : 'https://'}
              options={fileKind && names.filter((n) => mediaKind(n) === fileKind)}
              value={node.links?.[kind] ?? ''}
              onChange={(url) => update((m) => setLink(m, id, kind, url))}
            />
          );
        })}
      </Section>

      <MediaSection
        id={id}
        files={files}
        used={used}
        upload={(file, replace, sharp) => upload(id, file, replace, sharp)}
        remove={(name) => removeMedia(id, name)}
        insert={(name) => insertAt(`${snippet(name)}\n`)}
        cover={node.cover}
        onCover={(cover) => update((m) => patchNode(m, id, { cover }))}
      />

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
          label={
            showsBody(node)
              ? '본문 — 마크다운 (노션에서 복사해 붙여넣기 OK · 그림·PDF는 붙여넣기/끌어놓기)'
              : '본문 — 미완·구역 노드라 화면에 안 보임'
          }
          rows={18}
          mono
          value={text.body}
          onChange={(body) => update((m) => patchText(m, lang, id, { body }))}
          onFiles={(list, at) => void onFiles(list, at)}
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
