import { DEFAULT_LANG, LANGS, type ContentModel } from '../core/model';
import { setTook, type Update } from './ops';
import { Field, Section } from './ui';

type Props = { model: ContentModel; from: string; to: string; update: Update; onRemove(): void };

export function EdgePanel({ model, from, to, update, onRemove }: Props) {
  const titleOf = (id: string) => model.texts[DEFAULT_LANG][id]?.title || id;
  return (
    <div className="space-y-6 p-4">
      <header>
        <h2 className="font-serif text-lg">
          {titleOf(from)} → {titleOf(to)}
        </h2>
        <p className="text-xs text-ink-faint">
          緣 — 하류가 상류에서 가져온 것. 메모는 하류 글(text/언어/{to}.md)의 took에 저장돼요.
        </p>
      </header>

      <Section title="가져온 것">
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
