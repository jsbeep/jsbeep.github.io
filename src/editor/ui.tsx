import type { ReactNode } from 'react';
import { LANGS, type Lang } from '../core/model';

/** 에디터 공용 작은 부품들 */

const INPUT =
  'w-full rounded-[3px] border border-ink/20 bg-white/50 px-2 py-1 focus:border-indigo focus:outline-none disabled:opacity-40';

type FieldProps = {
  label: string;
  value: string;
  onChange(value: string): void;
  /** 주면 여러 줄 */
  rows?: number;
  mono?: boolean;
  type?: 'text' | 'url';
  placeholder?: string;
};

export function Field({ label, value, onChange, rows, mono, type = 'text', placeholder }: FieldProps) {
  const cls = `${INPUT} ${mono ? 'font-mono text-[12px] leading-relaxed' : ''}`;
  return (
    <label className="block">
      <span className="mb-1 block text-xs text-ink-soft">{label}</span>
      {rows ? (
        <textarea className={cls} rows={rows} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <input className={cls} type={type} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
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
      <h3 className="font-serif text-xs tracking-widest text-ink-faint">{title}</h3>
      {children}
    </section>
  );
}

export function LangTabs({ value, onChange }: { value: Lang; onChange(lang: Lang): void }) {
  return (
    <div className="flex gap-1">
      {LANGS.map((lang) => (
        <button
          key={lang}
          onClick={() => onChange(lang)}
          className={`rounded-[3px] px-2 py-0.5 text-xs ${lang === value ? 'bg-ink text-paper' : 'text-ink-soft hover:bg-ink/5'}`}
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
      className={`rounded-[3px] border px-2.5 py-1 disabled:opacity-40 ${
        strong ? 'border-seal text-seal' : 'border-ink/20 hover:bg-ink/5'
      }`}
    >
      {children}
    </button>
  );
}

export function Message({ children }: { children: ReactNode }) {
  return <div className="grid h-dvh place-items-center text-ink-soft">{children}</div>;
}
