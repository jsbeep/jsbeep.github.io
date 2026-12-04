import { useEffect, useRef, useState, type PointerEvent, type RefObject } from 'react';

/** 막대 최소 길이 (px) — 내용이 아주 길어도 잡을 만하게 */
const MIN_THUMB = 48;

type Axis = 'x' | 'y';
const AXIS = {
  x: { client: 'clientWidth', scroll: 'scrollWidth', pos: 'scrollLeft', size: 'width', translate: 'translateX', pointer: 'clientX', start: 'left' },
  y: { client: 'clientHeight', scroll: 'scrollHeight', pos: 'scrollTop', size: 'height', translate: 'translateY', pointer: 'clientY', start: 'top' },
} as const;

/** 축마다 모양 — 가로는 지도 카드 안쪽 아래, 세로는 모달 안쪽 오른쪽 (자리는 className으로) */
const LOOK = {
  x: {
    track: 'h-3.5 items-center',
    lane: 'inset-x-0 h-1.5',
    thumb: { drag: 'h-1.5 bg-ink/45', idle: 'h-1 bg-ink/20 group-hover:h-1.5 group-hover:bg-ink/35' },
    grow: 'transition-[height,background-color]',
  },
  y: {
    track: 'w-3.5 flex-col items-center',
    lane: 'inset-y-0 w-1.5',
    thumb: { drag: 'w-1.5 bg-ink/45', idle: 'w-1 bg-ink/20 group-hover:w-1.5 group-hover:bg-ink/35' },
    grow: 'transition-[width,background-color]',
  },
} as const;

type Props = {
  scroller: RefObject<HTMLElement | null>;
  axis: Axis;
  /** 자리 (absolute 기준은 부모) — 예: 'inset-x-6 bottom-1' */
  className: string;
  /** 바뀌면 다시 잰다 (모달 안 다른 노드로 가면 내용이 통째로 바뀜) */
  watch?: unknown;
};

/**
 * 스크롤 막대 — 브라우저 막대는 숨기고(.hide-scrollbar) 직접 그린다 (Chrome·Firefox 같은 모양).
 * 지도 가로 (12-0x) · 크게보기 모달 세로 (12-05). 얇은 알약이 올리거나 끌면 굵고 진해진다.
 * 막대를 끌거나 빈 길을 누르면 그 자리로. 스크롤마다 다시 그리지 않고 DOM 위치만 옮긴다. 넘치지 않으면 안 보인다.
 * 화면 읽개에는 숨긴다 — 휠·키보드·터치 스크롤은 원래대로 된다
 */
export function Scrollbar({ scroller, axis, className, watch }: Props) {
  const track = useRef<HTMLDivElement>(null);
  const thumb = useRef<HTMLDivElement>(null);
  const [show, setShow] = useState(false);
  const [dragging, setDragging] = useState(false);
  const drag = useRef({ at: 0, pos: 0 });
  const a = AXIS[axis];
  const look = LOOK[axis];

  /** 막대 길이 · 움직일 수 있는 길이 · 스크롤 길이 */
  const measure = () => {
    const el = scroller.current;
    const len = track.current?.[a.client] ?? 0;
    if (!el) return { tl: 0, room: 0, max: 0 };
    const max = el[a.scroll] - el[a.client];
    const tl = Math.min(len, Math.max(MIN_THUMB, (len * el[a.client]) / el[a.scroll]));
    return { tl, room: len - tl, max };
  };

  useEffect(() => {
    const el = scroller.current;
    if (!el || !track.current) return;
    const place = () => {
      const th = thumb.current;
      const { tl, room, max } = measure();
      setShow(max > 1);
      if (!th) return;
      th.style[a.size] = `${tl}px`;
      th.style.transform = `${a.translate}(${max > 0 ? (el[a.pos] / max) * room : 0}px)`;
    };
    place();
    el.addEventListener('scroll', place, { passive: true });
    // 내용 크기는 보기(필터)·늦게 오는 그림·영상으로 달라진다 — 안의 것들도 본다
    const resize = new ResizeObserver(place);
    resize.observe(el);
    resize.observe(track.current);
    for (const child of el.children) resize.observe(child);
    return () => {
      el.removeEventListener('scroll', place);
      resize.disconnect();
    };
    // 축은 안 바뀐다. watch가 바뀌면 안의 것을 다시 본다
  }, [scroller, watch]);

  const onThumbDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || !scroller.current) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { at: e[a.pointer], pos: scroller.current[a.pos] };
    setDragging(true);
  };
  const onThumbMove = (e: PointerEvent<HTMLDivElement>) => {
    const el = scroller.current;
    if (!dragging || !el) return;
    const { room, max } = measure();
    if (room > 0) el[a.pos] = drag.current.pos + ((e[a.pointer] - drag.current.at) * max) / room;
  };
  /** 빈 길을 누르면 막대 가운데가 거기 오게 */
  const onTrackDown = (e: PointerEvent<HTMLDivElement>) => {
    const el = scroller.current;
    const r = track.current?.getBoundingClientRect();
    if (e.button !== 0 || !el || !r) return;
    const { tl, room, max } = measure();
    if (room > 0) el.scrollTo({ [a.start]: ((e[a.pointer] - r[a.start] - tl / 2) / room) * max, behavior: 'smooth' });
  };

  return (
    <div
      ref={track}
      aria-hidden
      onPointerDown={onTrackDown}
      className={`group absolute z-[6] flex cursor-pointer transition-opacity duration-200 ${look.track} ${className} ${
        show ? 'opacity-100' : 'pointer-events-none opacity-0'
      }`}
    >
      {/* 길: 올렸을 때만 옅게 */}
      <div className={`absolute rounded-full bg-ink/0 transition-colors group-hover:bg-ink/[0.06] ${look.lane}`} />
      <div
        ref={thumb}
        onPointerDown={onThumbDown}
        onPointerMove={onThumbMove}
        onPointerUp={() => setDragging(false)}
        onPointerCancel={() => setDragging(false)}
        className={`relative shrink-0 rounded-full duration-150 ${look.grow} ${dragging ? look.thumb.drag : look.thumb.idle}`}
      />
    </div>
  );
}
