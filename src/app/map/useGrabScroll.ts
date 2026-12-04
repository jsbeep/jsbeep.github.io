import { useEffect, useRef, type RefObject } from 'react';

/** 이만큼 넘게 움직여야 끌기로 친다 (px) — 그 아래면 그냥 클릭 */
const GRAB_SLOP = 4;
/** 끄는 동안 문서(html)에 붙는 클래스 — 커서를 잡은 손으로 (index.css) */
export const GRABBING_CLASS = 'grabbing';

/**
 * 가로 지도를 마우스로 잡아 끌기. 터치는 원래 밀리니 마우스(왼쪽 버튼)만.
 * 칩 위에서 시작해도 끌린다. GRAB_SLOP 넘게 끌었으면 놓을 때 생기는 클릭(크게보기 열기)은 버린다.
 * 돌려주는 ref = 지금 끄는 중인가 — 그동안 RiverMap은 미리보기·緣 메모를 안 띄운다 (칩이 마우스 밑을 지나갈 뿐이라)
 */
export function useGrabScroll(ref: RefObject<HTMLElement | null>) {
  const grabbing = useRef(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let down = false;
    let start = { x: 0, left: 0 };

    const onDown = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' || e.button !== 0) return;
      down = true;
      start = { x: e.clientX, left: el.scrollLeft };
    };
    const onMove = (e: PointerEvent) => {
      if (!down) return;
      const dx = e.clientX - start.x;
      if (!grabbing.current) {
        if (Math.abs(dx) <= GRAB_SLOP) return;
        grabbing.current = true;
        document.documentElement.classList.add(GRABBING_CLASS);
        window.getSelection()?.removeAllRanges();
      }
      el.scrollLeft = start.left - dx;
    };
    const onUp = () => {
      if (!down) return;
      down = false;
      if (!grabbing.current) return;
      grabbing.current = false;
      document.documentElement.classList.remove(GRABBING_CLASS);
      // 놓으면서 생기는 클릭은 한 번 버린다 (클릭이 안 생기면 다음 틱에 걷는다)
      const swallow = (c: MouseEvent) => {
        c.stopPropagation();
        c.preventDefault();
      };
      window.addEventListener('click', swallow, { capture: true, once: true });
      window.setTimeout(() => window.removeEventListener('click', swallow, { capture: true }), 0);
    };

    el.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    window.addEventListener('blur', onUp);
    return () => {
      el.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      window.removeEventListener('blur', onUp);
      document.documentElement.classList.remove(GRABBING_CLASS);
    };
  }, [ref]);

  return grabbing;
}
