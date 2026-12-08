import { useEffect, useRef, type RefObject } from 'react';

/** 손가락이 이만큼 움직여야 방향을 정한다 (px) */
const SLOP = 8;
/** 이만큼 끌고 놓으면 닫힌다: 시트 높이의 비율 · 최소 px */
const CLOSE_RATIO = 0.25;
const CLOSE_MIN = 120;
/** 이보다 빠르게 아래로 튕기면 짧게 끌어도 닫힌다 (px/ms) */
const FLICK = 0.5;
const EASE = 'cubic-bezier(0.32, 0.72, 0, 1)';

/**
 * 폰 시트 끌어 닫기 (12-08). 본문이 **맨 위일 때 시작한** 아래 방향 손짓만 시트를 끈다 — 본문 중간에서 아래로 끌면 그냥 스크롤.
 *  - 위로 스크롤하다 관성으로 맨 위에 닿은 건 안 친다 (손가락을 댈 때 이미 맨 위여야)
 *  - 옆으로 쓰는 손짓은 무시 (나란한 그림 · 뒤로가기 쓸기)
 *  - 영상 위에서 시작한 손짓은 무시 (재생 막대를 끌다 닫히지 않게)
 *  - 충분히(높이의 1/4) 끌거나 휙 튕기면 아래로 미끄러져 닫히고, 아니면 제자리로 돌아온다
 * 반 높이 단계 · 화면 아래쪽 손짓은 없다 (Safari 주소창 · 홈 막대와 겹쳐서).
 * 끄는 동안 dialog에 --sheet-drag(0–1, 0.05 단위 · 프레임당 한 번)를 걸어 둔다 — 바깥 어둠이 그만큼 옅어진다 (index.css).
 */
export function useSheetDrag(
  enabled: boolean,
  sheet: RefObject<HTMLElement | null>,
  scroller: RefObject<HTMLElement | null>,
  onClose: () => void,
) {
  /** 닫기는 ref로 — App이 다시 그릴 때마다 새 함수라, 손짓 도중에 효과가 다시 걸려 시트가 튀지 않게 */
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  useEffect(() => {
    const el = sheet.current;
    const body = scroller.current;
    if (!enabled || !el || !body) {
      return;
    }
    const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let state: 'idle' | 'pending' | 'drag' | 'off' = 'idle';
    let x0 = 0;
    let y0 = 0;
    let offset = 0;
    let lastY = 0;
    let lastT = 0;
    let speed = 0;
    let closing = false;
    /** 시트 높이 — 끌기 시작할 때 한 번만 잰다 (움직일 때마다 읽으면 스타일 계산을 다시 부른다) */
    let height = 1;

    /**
     * 바깥 어둠(--sheet-drag). CSS 변수는 자식에게 물려주는 값이라, 바꿀 때마다 시트 안 전체(긴 본문)의 스타일을 다시 센다 (12-08).
     * 그래서 0.05 단위로만, 한 프레임에 한 번만 건다. 시트 자체는 transform이라 매 움직임마다 그대로 따라간다
     */
    let shade = 0;
    let frame = 0;
    const setShade = (v: number) => {
      const q = Math.round(Math.min(1, v) * 20) / 20;
      if (q === shade) return;
      shade = q;
      if (!frame) {
        frame = requestAnimationFrame(() => {
          frame = 0;
          el.style.setProperty('--sheet-drag', String(shade));
        });
      }
    };
    const setShadeNow = (v: number) => {
      cancelAnimationFrame(frame);
      frame = 0;
      shade = v;
      el.style.setProperty('--sheet-drag', String(v));
    };

    const move = (px: number, animate: boolean) => {
      el.style.transition = animate && !calm() ? `transform 0.3s ${EASE}` : 'none';
      el.style.transform = px ? `translateY(${px}px)` : '';
      if (animate) setShadeNow(Math.min(1, px / height));
      else setShade(px / height);
    };

    const onStart = (e: TouchEvent) => {
      state = 'idle';
      if (closing || e.touches.length !== 1 || body.scrollTop > 0) return;
      if ((e.target as Element).closest('video')) return;
      const t = e.touches[0];
      x0 = t.clientX;
      y0 = lastY = t.clientY;
      lastT = e.timeStamp;
      offset = speed = 0;
      state = 'pending';
    };

    const onMove = (e: TouchEvent) => {
      if (state !== 'pending' && state !== 'drag') return;
      const t = e.touches[0];
      const dx = t.clientX - x0;
      const dy = t.clientY - y0;
      if (state === 'pending') {
        // 맨 위에서 아래로 = 어차피 스크롤할 곳이 없다 → 정하기 전에도 막아 둔다 (Safari가 튕김·스크롤을 먼저 시작하지 않게)
        const down = dy > 0 && Math.abs(dy) >= Math.abs(dx);
        if (down) e.preventDefault();
        if (Math.abs(dx) < SLOP && Math.abs(dy) < SLOP) return;
        if (!down || body.scrollTop > 0) {
          state = 'off';
          return;
        }
        state = 'drag';
        height = el.offsetHeight || 1;
      }
      e.preventDefault();
      // 처음 정한 SLOP만큼은 빼고 따라온다 (손가락 아래로 툭 끊기지 않게) · 위로는 0에서 멈춘다
      offset = Math.max(0, dy - SLOP);
      const dt = e.timeStamp - lastT;
      if (dt > 0) speed = 0.7 * ((t.clientY - lastY) / dt) + 0.3 * speed;
      lastY = t.clientY;
      lastT = e.timeStamp;
      move(offset, false);
    };

    const onEnd = () => {
      if (state !== 'drag') {
        state = 'idle';
        return;
      }
      state = 'idle';
      const far = offset > Math.max(CLOSE_MIN, height * CLOSE_RATIO);
      const flick = speed > FLICK && offset > 24;
      if (!far && !flick) {
        move(0, true);
        return;
      }
      closing = true;
      if (calm()) {
        close.current();
        return;
      }
      el.style.transition = `transform 0.24s ${EASE}`;
      el.style.transform = 'translateY(100%)';
      setShadeNow(1);
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        close.current();
      };
      el.addEventListener('transitionend', finish, { once: true });
      window.setTimeout(finish, 320); // transitionend가 안 오는 경우
    };

    el.addEventListener('touchstart', onStart, { passive: true });
    el.addEventListener('touchmove', onMove, { passive: false });
    el.addEventListener('touchend', onEnd);
    el.addEventListener('touchcancel', onEnd);
    return () => {
      el.removeEventListener('touchstart', onStart);
      el.removeEventListener('touchmove', onMove);
      el.removeEventListener('touchend', onEnd);
      el.removeEventListener('touchcancel', onEnd);
      cancelAnimationFrame(frame);
      el.style.transition = '';
      el.style.transform = '';
      el.style.removeProperty('--sheet-drag');
    };
  }, [enabled, sheet, scroller]);
}
