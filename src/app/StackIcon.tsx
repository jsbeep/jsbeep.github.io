import type { CSSProperties } from 'react';
import { STACK_ICON_COLORS, STACK_ICON_FILES } from './stack-icons/names';

/** stack-icons/*.svg — 빌드 때 글자로 들어온다 (단색, fill=currentColor) */
const files = import.meta.glob<string>('./stack-icons/*.svg', { query: '?raw', import: 'default', eager: true });
const iconOf = new Map(
  Object.entries(STACK_ICON_FILES).map(
    ([name, file]) => [name.toLowerCase(), { svg: files[`./stack-icons/${file}.svg`], color: STACK_ICON_COLORS[file] }] as const,
  ),
);

/**
 * 기술 아이콘 — 글자색 하나로 (12-04 A안). 아이콘이 없는 기술은 첫 글자 칸.
 * 감싼 것에 `group/stack`을 주면 그 위에 올렸을 때만 브랜드 색 (12-04 다듬기)
 * 어두운 테마에선 브랜드 색을 밝기 0.72 밑으로 안 내린다 — 검정 로고(Express · Vercel …)가 바탕에 묻히지 않게
 * 읽어 주는 이름은 옆 글자나 버튼이 맡는다 (aria-hidden)
 */
export function StackIcon({ name, size = 24 }: { name: string; size?: number }) {
  const { svg, color } = iconOf.get(name.trim().toLowerCase()) ?? {};
  const box = { width: size, height: size };
  if (!svg) {
    // 작은 자리(동그란 버튼 안)는 버튼이 칸 노릇 — 바탕 없이 글자만 읽히는 크기로
    const small = size < 24;
    return (
      <span
        aria-hidden
        className={`grid shrink-0 place-items-center rounded-[28%] font-bold ${small ? '' : 'bg-surface text-ink-faint'}`}
        style={{ ...box, fontSize: small ? 12 : Math.round(size * 0.46) }}
      >
        {[...name.trim()][0]?.toUpperCase()}
      </span>
    );
  }
  // 우리 repo의 svg 파일 그대로 (바깥 입력 아님)
  return (
    <span
      aria-hidden
      className="block shrink-0 transition-colors group-hover/stack:text-(--brand) dark:group-hover/stack:text-[oklch(from_var(--brand)_max(l,0.72)_c_h)] [&>svg]:size-full"
      style={{ ...box, '--brand': color } as CSSProperties}
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}
