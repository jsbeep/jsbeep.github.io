import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * 화면 아래 가운데 잠깐 떴다 사라지는 알림 (예: 이메일 복사).
 *   const toast = useToast();  toast.show('복사했어요');  ...  {toast.element}
 * 읽어 주는 말(aria-live)이 늘 있어야 바뀐 내용을 읽어 주니까, 바깥 상자는 늘 그려 두고 안만 바꾼다.
 */
export function useToast(ms = 2200) {
  const [message, setMessage] = useState<{ text: string; n: number } | null>(null);
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const show = useCallback(
    (text: string) => {
      window.clearTimeout(timer.current);
      // n: 같은 말을 또 띄워도 애니메이션이 다시 돌게
      setMessage((m) => ({ text, n: (m?.n ?? 0) + 1 }));
      timer.current = window.setTimeout(() => setMessage(null), ms);
    },
    [ms],
  );

  const element = (
    <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-20 z-40 flex justify-center px-4">
      {message && (
        <p key={message.n} className="toast-in flex items-center gap-2 rounded-full bg-ink px-4 py-2 text-sm text-paper shadow-lg">
          <svg width={14} height={14} viewBox="0 0 14 14" aria-hidden>
            <path d="M3 7.5 L6 10.5 L11 4" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          {message.text}
        </p>
      )}
    </div>
  );

  return { show, element };
}
