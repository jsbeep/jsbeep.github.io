import { canSetKind } from '../core/dag';
import { DEFAULT_LANG, EDGE_KINDS, LANGS, type ContentModel, type EdgeKind } from '../core/model';
import { setEdgeKind, setTook, type Update } from './ops';
import { Field, Section } from './ui';

type Props = { model: ContentModel; from: string; to: string; update: Update; onRemove(): void };

const KIND_LABEL: Record<EdgeKind, { name: string; hint: string; memo: string }> = {
  flow: { name: '이어받음', hint: '하류가 상류에서 무언가를 가져왔다', memo: '가져온 것' },
  spawn: {
    name: '파생',
    hint: '하류는 상류를 위해 만든 것 — 상류가 흐르는 중에 갈라져 나옴. 돌아오는 緣을 이으면 병합(샛강)',
    memo: '만든 까닭',
  },
};

export function EdgePanel({ model, from, to, update, onRemove }: Props) {
  const titleOf = (id: string) => model.texts[DEFAULT_LANG][id]?.title || id;
  const kind = model.graph.edges.find((e) => e.from === from && e.to === to)?.kind ?? 'flow';
  return (
    <div className="space-y-6 p-4">
      <header>
        <h2 className="text-lg font-semibold">
          {titleOf(from)} {kind === 'spawn' ? '⇢' : '→'} {titleOf(to)}
        </h2>
        <p className="text-xs text-ink-faint">緣 메모는 하류 글(text/언어/{to}.md)의 took에 저장돼요.</p>
      </header>

      <Section title="종류">
        <div className="space-y-1.5">
          {EDGE_KINDS.map((k) => {
            const allowed = k === kind || canSetKind(model.graph.edges, from, to, k);
            return (
              <label key={k} className={`flex gap-2 ${allowed ? '' : 'opacity-40'}`}>
                <input
                  type="radio"
                  name="edge-kind"
                  className="mt-1"
                  checked={k === kind}
                  disabled={!allowed}
                  onChange={() => update((m) => setEdgeKind(m, from, to, k))}
                />
                <span>
                  <span className="block">{KIND_LABEL[k].name}</span>
                  <span className="block text-xs text-ink-faint">
                    {allowed ? KIND_LABEL[k].hint : '바꾸면 순환이 생겨요 — 돌아오는 緣을 먼저 끊기'}
                  </span>
                </span>
              </label>
            );
          })}
        </div>
      </Section>

      <Section title={KIND_LABEL[kind].memo}>
        {LANGS.map((lang) => (
          <Field
            key={lang}
            label={lang}
            value={model.texts[lang][to]?.took[from] ?? ''}
            onChange={(memo) => update((m) => setTook(m, lang, to, from, memo))}
          />
        ))}
      </Section>

      <div className="space-y-1">
        <button className="text-xs text-seal underline underline-offset-4" onClick={onRemove}>
          緣 끊기
        </button>
        <p className="text-xs text-ink-faint">캔버스에서 고른 뒤 Backspace로도 끊겨요. 메모는 글에 남아요.</p>
      </div>
    </div>
  );
}
