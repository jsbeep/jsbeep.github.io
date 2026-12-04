import { useId, useRef, useState, type KeyboardEvent } from 'react';
import { StackIcon } from '../app/StackIcon';
import { addStack, canonicalStack, moveStack, replaceStack, suggestStacks, type PoolItem } from './stackPick';

/**
 * 노드 기술 — 자동완성 칩 (12-05). 쉼표 글자 칸은 오타가 나기 쉬워서.
 * Enter·쉼표로 넣기 · 칩 이름을 누르면 고치기 · × 빼기 · 끌어서(또는 Alt+←→) 순서
 */
type Props = {
  label: string;
  value: readonly string[];
  onChange(next: string[]): void;
  pool: readonly PoolItem[];
};

export function StackInput({ label, value, onChange, pool }: Props) {
  const [editing, setEditing] = useState<number | null>(null);
  const [drag, setDrag] = useState<number | null>(null);
  const labelId = useId();

  return (
    <div role="group" aria-labelledby={labelId}>
      <span id={labelId} className="mb-1.5 block text-xs font-medium text-ink-soft">
        {label}
      </span>
      <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-line bg-paper p-1.5 transition-[border-color,box-shadow] focus-within:border-ink focus-within:ring-3 focus-within:ring-ink/8 hover:border-ink-faint">
        {value.map((name, i) =>
          editing === i ? (
            <Combo
              key={`edit-${i}`}
              pool={pool}
              taken={value.filter((_, j) => j !== i)}
              initial={name}
              autoFocus
              className="w-32"
              onCommit={([next]) => {
                onChange(replaceStack(value, i, next ?? ''));
                setEditing(null);
              }}
              onCancel={() => setEditing(null)}
            />
          ) : (
            <span
              key={name}
              draggable
              onDragStart={(e) => {
                setDrag(i);
                e.dataTransfer.effectAllowed = 'move';
                e.dataTransfer.setData('text/plain', name);
              }}
              onDragOver={(e) => drag !== null && e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                if (drag !== null && drag !== i) onChange(moveStack(value, drag, i));
                setDrag(null);
              }}
              onDragEnd={() => setDrag(null)}
              className={`group/stack inline-flex cursor-grab items-center gap-1 rounded-md border bg-surface py-0.5 pr-0.5 pl-1.5 text-xs text-ink active:cursor-grabbing ${
                drag === i ? 'border-ink-faint opacity-50' : 'border-line'
              }`}
            >
              <StackIcon name={name} size={14} />
              <button
                type="button"
                title="고치기 (Alt+←→ 순서)"
                className="rounded px-0.5 hover:underline focus-visible:outline-2 focus-visible:outline-ink"
                onClick={() => setEditing(i)}
                onKeyDown={(e) => {
                  if (!e.altKey || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
                  e.preventDefault();
                  const to = i + (e.key === 'ArrowLeft' ? -1 : 1);
                  if (to >= 0 && to < value.length) onChange(moveStack(value, i, to));
                }}
              >
                {name}
              </button>
              <button
                type="button"
                aria-label={`${name} 빼기`}
                className="grid size-4 place-items-center rounded text-ink-faint hover:bg-line hover:text-ink"
                onClick={() => onChange(value.filter((_, j) => j !== i))}
              >
                ×
              </button>
            </span>
          ),
        )}
        <Combo
          pool={pool}
          taken={value}
          clearOnCommit
          className="min-w-28 flex-1"
          placeholder={value.length ? '기술 더하기' : 'React, Firebase…'}
          onCommit={(names) => onChange(names.reduce(addStack, [...value]))}
        />
      </div>
    </div>
  );
}

type ComboProps = {
  pool: readonly PoolItem[];
  taken: readonly string[];
  initial?: string;
  placeholder?: string;
  autoFocus?: boolean;
  className?: string;
  /** 넣은 뒤 칸을 비운다 (더하기 칸) */
  clearOnCommit?: boolean;
  onCommit(names: string[]): void;
  onCancel?(): void;
};

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

function Combo({ pool, taken, initial = '', placeholder, autoFocus, className = '', clearOnCommit, onCommit, onCancel }: ComboProps) {
  const [q, setQ] = useState(initial);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  /** 화살표로 고른 적 있나 — 빈 칸에서도 Enter로 그 후보를 넣게 */
  const [moved, setMoved] = useState(false);
  /** 고치는 칸: Enter·Esc로 끝났으면 사라질 때 blur가 또 넣지 않게 */
  const done = useRef(false);
  const listId = useId();

  const typed = q.trim();
  const found = suggestStacks(pool, q, taken);
  /** 후보에 똑같은 게 없고 이미 넣은 것도 아니면 '새 기술로' */
  const fresh = typed && !found.some((p) => same(p.name, typed)) && !taken.some((t) => same(t, typed));
  const options = [...found, ...(fresh ? [{ name: typed, count: -1 }] : [])];
  const shown = open && options.length > 0;
  const at = Math.min(active, options.length - 1);

  const commit = (names: string[]) => {
    if (done.current) return;
    if (!clearOnCommit) done.current = true;
    onCommit(names.map((n) => canonicalStack(pool, n)).filter(Boolean));
    if (clearOnCommit) setQ('');
    setActive(0);
    setMoved(false);
  };
  const cancel = () => {
    done.current = true;
    onCancel?.();
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing) return; // 한글 조합 중 Enter는 조합 끝내기
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      setOpen(true);
      setMoved(true);
      if (options.length) setActive((at + (e.key === 'ArrowDown' ? 1 : options.length - 1)) % options.length);
    } else if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      if (shown && (typed || moved)) commit([options[at].name]);
      else if (typed) commit([typed]);
      else if (!clearOnCommit) commit(['']); // 고치는 칸을 비우고 Enter = 빼기
    } else if (e.key === 'Escape') {
      e.preventDefault();
      if (shown) setOpen(false);
      else if (!clearOnCommit) cancel();
    }
  };

  return (
    <span className={`relative ${className}`}>
      <input
        role="combobox"
        aria-expanded={shown}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={shown ? `${listId}-${at}` : undefined}
        className="w-full bg-transparent px-1.5 py-0.5 text-sm text-ink placeholder:text-ink-faint focus:outline-none"
        value={q}
        placeholder={placeholder}
        autoFocus={autoFocus}
        onFocus={() => setOpen(true)}
        onClick={() => setOpen(true)}
        onChange={(e) => {
          setQ(e.target.value);
          setActive(0);
          setMoved(false);
          setOpen(true);
        }}
        onKeyDown={onKeyDown}
        onPaste={(e) => {
          // "React, Firebase"를 붙여넣으면 한 번에 여러 칩 (더하기 칸만)
          const text = e.clipboardData.getData('text');
          if (!clearOnCommit || !/[,\n]/.test(text)) return;
          e.preventDefault();
          commit(text.split(/[,\n]/).map((s) => s.trim()).filter(Boolean));
        }}
        onBlur={() => {
          setOpen(false);
          // 밖을 누르면 친 그대로 넣는다 (후보로 바꾸지 않음). 고치던 칸은 안 바뀌었으면 그냥 닫기
          if (!clearOnCommit) {
            if (done.current) return;
            if (typed === initial) cancel();
            else commit([typed]);
          } else if (typed) commit([typed]);
        }}
      />
      {shown && (
        <ul
          id={listId}
          role="listbox"
          className="absolute top-full left-0 z-20 mt-1.5 max-h-64 w-60 overflow-auto rounded-lg border border-line bg-paper p-1 shadow-lg"
        >
          {options.map((p, i) => (
            <li
              key={`${p.count < 0 ? 'new:' : ''}${p.name}`}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === at}
              onMouseDown={(e) => e.preventDefault()}
              onMouseEnter={() => setActive(i)}
              onClick={() => commit([p.name])}
              className={`group/stack flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm ${i === at ? 'bg-surface text-ink' : 'text-ink-soft'}`}
            >
              {p.count < 0 ? (
                <>
                  <span className="grid size-4 place-items-center text-ink-faint">+</span>
                  <span className="flex-1 truncate">
                    새 기술 <b className="font-medium text-ink">{p.name}</b>
                  </span>
                </>
              ) : (
                <>
                  <StackIcon name={p.name} size={16} />
                  <span className="flex-1 truncate">{p.name}</span>
                  <span className="text-xs text-ink-faint tabular-nums">{p.count > 0 ? p.count : '아이콘만'}</span>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </span>
  );
}
