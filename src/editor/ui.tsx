import { useId, type ReactNode } from 'react';
import { LANGS, type Lang } from '../core/model';

/** 에디터 공용 작은 부품들 */

/** 글 칸 — 흰 바탕 · 둥근 모서리 · 옅은 테두리, 올리면 한 톤, 쓰는 중이면 먹색 테두리 + 옅은 고리 (12-04 심플 모던) */
export const INPUT =
  'w-full rounded-lg border border-line bg-paper px-3 py-2 text-sm text-ink placeholder:text-ink-faint transition-[border-color,box-shadow] hover:border-ink-faint focus:border-ink focus:ring-3 focus:ring-ink/8 focus:outline-none disabled:bg-surface disabled:opacity-60';

type FieldProps = {
  label: string;
  value: string;
  onChange(value: string): void;
  /** 주면 여러 줄 */
  rows?: number;
  mono?: boolean;
  type?: 'text' | 'url';
  placeholder?: string;
  /** 한 줄 칸 자동완성 후보 */
  options?: readonly string[];
  /** 여러 줄 칸에 파일을 붙여넣거나 끌어놓으면. at = 커서 자리 */
  onFiles?(files: File[], at: number): void;
};

export function Field({ label, value, onChange, rows, mono, type = 'text', placeholder, options, onFiles }: FieldProps) {
  const cls = `${INPUT} ${rows ? 'resize-y leading-relaxed' : ''} ${mono ? 'font-mono text-[12.5px] leading-relaxed' : ''}`;
  const listId = useId();
  const takeFiles = (files: FileList, e: { preventDefault(): void; currentTarget: HTMLTextAreaElement }) => {
    if (!onFiles || !files.length) return;
    e.preventDefault();
    onFiles([...files], e.currentTarget.selectionStart);
  };
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-medium text-ink-soft">{label}</span>
      {rows ? (
        <textarea
          className={cls}
          rows={rows}
          value={value}
          placeholder={placeholder}
          onChange={(e) => onChange(e.target.value)}
          onPaste={(e) => takeFiles(e.clipboardData.files, e)}
          onDragOver={(e) => onFiles && e.dataTransfer.types.includes('Files') && e.preventDefault()}
          onDrop={(e) => takeFiles(e.dataTransfer.files, e)}
        />
      ) : (
        <>
          <input
            className={cls}
            type={type}
            value={value}
            placeholder={placeholder}
            list={options?.length ? listId : undefined}
            onChange={(e) => onChange(e.target.value)}
          />
          {!!options?.length && (
            <datalist id={listId}>
              {options.map((o) => (
                <option key={o} value={o} />
              ))}
            </datalist>
          )}
        </>
      )}
    </label>
  );
}

/** YYYY-MM. 비우기는 막는다 (빈 값이면 onChange 안 부름) */
export function MonthInput({ value, onChange, disabled }: { value: string; onChange(v: string): void; disabled?: boolean }) {
  return (
    <input
      type="month"
      className={INPUT}
      value={value}
      disabled={disabled}
      onChange={(e) => e.target.value && onChange(e.target.value)}
    />
  );
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <h3 className="text-xs font-semibold text-ink-mute">{title}</h3>
      {children}
    </section>
  );
}

export function LangTabs({ value, onChange }: { value: Lang; onChange(lang: Lang): void }) {
  return (
    <div className="flex gap-0.5 rounded-full border border-line p-0.5">
      {LANGS.map((lang) => (
        <button
          key={lang}
          onClick={() => onChange(lang)}
          className={`rounded-full px-3 py-0.5 text-xs font-medium transition-colors ${lang === value ? 'bg-ink text-paper' : 'text-ink-soft hover:text-ink'}`}
        >
          {lang}
        </button>
      ))}
    </div>
  );
}

export function Button({
  children,
  onClick,
  disabled,
  strong,
}: {
  children: ReactNode;
  onClick(): void;
  disabled?: boolean;
  strong?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`rounded-lg border px-3 py-1.5 text-sm font-medium transition-colors disabled:pointer-events-none disabled:opacity-40 ${
        strong ? 'border-ink bg-ink text-paper hover:bg-ink/85' : 'border-line bg-paper text-ink hover:border-ink-faint hover:bg-surface'
      }`}
    >
      {children}
    </button>
  );
}

export function Message({ children }: { children: ReactNode }) {
  return <div className="grid h-dvh place-items-center text-ink-soft">{children}</div>;
}
