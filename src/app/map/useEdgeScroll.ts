import { useEffect, useState, type RefObject } from 'react';

export type EdgeScroll = {
  /** 그쪽으로 더 갈 데가 있는가 (가장자리 표시를 보일지) */
  canLeft: boolean;
  canRight: boolean;
  /** 지금 가장자리 스크롤로 흐르는 방향 */
  moving: -1 | 0 | 1;
};

/** 이 속성이 붙은 요소(가장자리 표시) 위에서도 가장자리 스크롤이 이어진다 */
export const EDGE_HINT_ATTR = 'data-edge-hint';

/** 가장자리 범위 = 스크롤 영역 폭의 ratio, 단 min~max px. 좁은 창에선 비율보다 덜 줄고, 넓은 화면에선 더 안 커진다 */
export type EdgeZone = { ratio: number; min: number; max: number };

export const edgeZoneWidth = (width: number, { ratio, min, max }: EdgeZone) => Math.min(max, Math.max(min, width * ratio));

/**
 * 가로 지도의 가장자리 스크롤.
 * 마우스가 스크롤 영역의 왼쪽·오른쪽 끝 범위(zone) 안에 있으면 그쪽으로 흐른다 — 끝에 가까울수록 빠르게 (최대 maxSpeed px/s).
 * 마우스가 멈춰 있어도 계속 흐르고, 영역 밖(머리글·지도표·패널 위)으로 가거나 창을 벗어나면 멈춘다.
 * 단 지도 옆 바깥(페이지 여백)은 지도 높이 안이면 이어서 흐른다 — 끝을 지나쳐도 안 멈추게, 거기선 가장 빠르게.
 * 모달 위 · 페이지 스크롤 막대 위는 아니다.
 * 터치·펜은 대상이 아니다 (밀면 되니까) — 폰에선 이 훅이 아무것도 안 한다.
 */
export function useEdgeScroll(
  ref: RefObject<HTMLElement | null>,
  { zone, maxSpeed = 900 }: { zone: EdgeZone; maxSpeed?: number },
): EdgeScroll {
  const { ratio, min, max } = zone;
  const [state, setState] = useState<EdgeScroll>({ canLeft: false, canRight: false, moving: 0 });

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let speed = 0;
    /** scrollLeft는 정수로 반올림되므로 소수 위치는 따로 들고 간다 (느릴 때도 움직이게) */
    let pos = 0;
    let last = 0;
    let frame = 0;

    const direction = () => Math.sign(speed) as -1 | 0 | 1;
    const sync = () => {
      const max = el.scrollWidth - el.clientWidth;
      const next: EdgeScroll = { canLeft: el.scrollLeft > 1, canRight: el.scrollLeft < max - 1, moving: direction() };
      setState((prev) =>
        prev.canLeft === next.canLeft && prev.canRight === next.canRight && prev.moving === next.moving ? prev : next,
      );
    };

    const tick = (t: number) => {
      const dt = last ? Math.min(0.05, (t - last) / 1000) : 0;
      last = t;
      const max = el.scrollWidth - el.clientWidth;
      const next = Math.max(0, Math.min(max, pos + speed * dt));
      const stuck = dt > 0 && next === pos; // 끝에 닿음 — 프레임을 그만 돌린다 (방향은 유지)
      pos = next;
      el.scrollLeft = pos;
      frame = speed && !stuck ? requestAnimationFrame(tick) : 0;
      if (!frame) last = 0;
    };

    const setSpeed = (next: number) => {
      const was = direction();
      if (next && !speed) pos = el.scrollLeft;
      speed = next;
      if (speed && !frame) frame = requestAnimationFrame(tick);
      if (direction() !== was) sync();
    };

    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      if (e.buttons) return setSpeed(0); // 잡아 끄는 중 · 막대를 끄는 중엔 안 흐른다
      const target = e.target instanceof Element ? e.target : null;
      const { left, right, top, bottom, width } = el.getBoundingClientRect();
      const inside = !!target && (el.contains(target) || !!target.closest(`[${EDGE_HINT_ATTR}]`));
      const beside =
        !!target &&
        !target.closest('dialog') &&
        e.clientY >= top &&
        e.clientY <= bottom &&
        e.clientX <= document.documentElement.clientWidth &&
        (e.clientX < left || e.clientX > right);
      if (!inside && !beside) return setSpeed(0);
      const edge = edgeZoneWidth(width, { ratio, min, max });
      /** 가장자리까지 거리 d → 속도. 범위 경계에서 0, 끝에서 maxSpeed (제곱으로 부드럽게 — 범위 안쪽은 느리게 흐른다) */
      const pull = (d: number) => (d < edge ? maxSpeed * ((edge - Math.max(0, d)) / edge) ** 2 : 0);
      setSpeed(pull(right - e.clientX) - pull(e.clientX - left));
    };
    const stop = () => setSpeed(0);
    const onOut = (e: MouseEvent) => {
      if (!e.relatedTarget) stop(); // 창 밖으로 나감
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('mouseout', onOut);
    window.addEventListener('blur', stop);
    el.addEventListener('scroll', sync, { passive: true });
    const resize = new ResizeObserver(sync);
    resize.observe(el);
    sync();

    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('mouseout', onOut);
      window.removeEventListener('blur', stop);
      el.removeEventListener('scroll', sync);
      resize.disconnect();
    };
  }, [ref, ratio, min, max, maxSpeed]);

  return state;
}

/** 요소 크기 (가로 지도를 화면 높이에 맞추려고) */
export function useSize(ref: RefObject<HTMLElement | null>) {
  const [size, setSize] = useState({ width: 0, height: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const resize = new ResizeObserver(() =>
      setSize((prev) =>
        prev.width === el.clientWidth && prev.height === el.clientHeight ? prev : { width: el.clientWidth, height: el.clientHeight },
      ),
    );
    resize.observe(el);
    return () => resize.disconnect();
  }, [ref]);
  return size;
}
