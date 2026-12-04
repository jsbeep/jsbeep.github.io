import { useEffect, useRef, useState, type PointerEvent, type RefObject } from 'react';

/** 막대 최소 폭 (px) — 지도가 아주 길어도 잡을 만하게 */
const MIN_THUMB = 48;

/**
 * 지도 가로 스크롤 막대 — 브라우저 막대는 숨기고 직접 그린다 (Chrome·Firefox 같은 모양, 지도 카드 안쪽 아래에 떠 있다).
 * 얇은 알약이 올리거나 끌면 굵고 진해진다. 막대를 끌거나 빈 길을 누르면 그 자리로.
 * 스크롤마다 다시 그리지 않고 DOM 위치만 옮긴다. 넘치지 않으면 안 보인다.
 * 화면 읽개에는 숨긴다 — 키보드는 가장자리 화살표 · 칩 Tab으로 옮겨 다닌다
 */
export function MapScrollbar({ scroller }: { scroller: RefObject<HTMLDivElement | null> }) {
  const track = useRef<HTMLDivElement>(null);
  const thumb = useRef<HTMLDivElement>(null);
  const [show, setShow] = useState(false);
  const [dragging, setDragging] = useState(false);
  const drag = useRef({ x: 0, left: 0 });

  /** 막대 폭 · 움직일 수 있는 길이 · 지도 스크롤 길이 */
  const measure = () => {
    const el = scroller.current;
    const w = track.current?.clientWidth ?? 0;
    if (!el) return { tw: 0, room: 0, max: 0 };
    const max = el.scrollWidth - el.clientWidth;
    const tw = Math.min(w, Math.max(MIN_THUMB, (w * el.clientWidth) / el.scrollWidth));
    return { tw, room: w - tw, max };
  };

  useEffect(() => {
    const el = scroller.current;
    if (!el || !track.current) return;
    const place = () => {
      const th = thumb.current;
      const { tw, room, max } = measure();
      setShow(max > 1);
      if (!th) return;
      th.style.width = `${tw}px`;
      th.style.transform = `translateX(${max > 0 ? (el.scrollLeft / max) * room : 0}px)`;
    };
    place();
    el.addEventListener('scroll', place, { passive: true });
    // 지도 폭은 보기(필터)를 바꾸면 달라진다 — 안의 SVG 크기도 본다
    const resize = new ResizeObserver(place);
    resize.observe(el);
    resize.observe(track.current);
    if (el.firstElementChild) resize.observe(el.firstElementChild);
    return () => {
      el.removeEventListener('scroll', place);
      resize.disconnect();
    };
  }, [scroller]);

  const onThumbDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || !scroller.current) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, left: scroller.current.scrollLeft };
    setDragging(true);
  };
  const onThumbMove = (e: PointerEvent<HTMLDivElement>) => {
    const el = scroller.current;
    if (!dragging || !el) return;
    const { room, max } = measure();
    if (room > 0) el.scrollLeft = drag.current.left + ((e.clientX - drag.current.x) * max) / room;
  };
  /** 빈 길을 누르면 막대 가운데가 거기 오게 */
  const onTrackDown = (e: PointerEvent<HTMLDivElement>) => {
    const el = scroller.current;
    const r = track.current?.getBoundingClientRect();
    if (e.button !== 0 || !el || !r) return;
    const { tw, room, max } = measure();
    if (room > 0) el.scrollTo({ left: ((e.clientX - r.left - tw / 2) / room) * max, behavior: 'smooth' });
  };

  return (
    <div
      ref={track}
      aria-hidden
      onPointerDown={onTrackDown}
      className={`group absolute inset-x-6 bottom-1 z-[6] flex h-3.5 cursor-pointer items-center transition-opacity duration-200 ${
        show ? 'opacity-100' : 'pointer-events-none opacity-0'
      }`}
    >
      {/* 길: 올렸을 때만 옅게 */}
      <div className="absolute inset-x-0 h-1.5 rounded-full bg-ink/0 transition-colors group-hover:bg-ink/[0.06]" />
      <div
        ref={thumb}
        onPointerDown={onThumbDown}
        onPointerMove={onThumbMove}
        onPointerUp={() => setDragging(false)}
        onPointerCancel={() => setDragging(false)}
        className={`relative rounded-full transition-[height,background-color] duration-150 ${
          dragging ? 'h-1.5 bg-ink/45' : 'h-1 bg-ink/20 group-hover:h-1.5 group-hover:bg-ink/35'
        }`}
      />
    </div>
  );
}
