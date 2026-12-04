/** 기술 목록 — 작은 알약들 (미리보기 · 모달 · 대표작 카드) */
export function StackTags({ stack, className = '' }: { stack: readonly string[]; className?: string }) {
  if (!stack.length) return null;
  return (
    <ul className={`flex flex-wrap gap-1 ${className}`}>
      {stack.map((name) => (
        <li key={name} className="rounded-full border border-line px-2 py-0.5 text-[11px] text-ink-soft">
          {name}
        </li>
      ))}
    </ul>
  );
}
