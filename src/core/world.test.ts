import { describe, expect, it } from 'vitest';
import world from '../../content/world.json';
import { PIN_MERGE, placeWorld, readWorld, type WorldEvent } from './world.ts';

const ev = (id: string, month: string, big = false): WorldEvent => ({
  id,
  month,
  big,
  text: { ko: { field: '', title: id, why: '' }, en: { field: '', title: id, why: '' } },
});
/** 2020-01부터 24달. 2020-03만 넓은 달 (노드가 든 달처럼) */
const months = Array.from({ length: 24 }, (_, i) => i * 6 + (i > 2 ? 100 : 0));
const layout = { years: [{ year: 2020, x: 0, width: 0 }], months, width: months.at(-1)! + 6 };

describe('세상 일 핀', () => {
  it('x = 그 달 칸의 가운데 (달 폭이 달라도)', () => {
    const [a, b] = placeWorld([ev('a', '2020-01'), ev('b', '2020-03')], layout);
    expect(a.x).toBe(3);
    expect(b.x).toBe((12 + 118) / 2);
  });

  it('축 밖은 뺀다', () => {
    expect(placeWorld([ev('old', '2019-12'), ev('late', '2022-01')], layout)).toEqual([]);
  });

  it('가까운 달끼리 묶고, 하나라도 크면 긴 핀', () => {
    const pins = placeWorld([ev('b', '2021-06'), ev('a', '2021-05', true), ev('c', '2020-01')], layout);
    expect(pins.map((p) => p.key)).toEqual(['c', 'a+b']);
    expect(pins[1].big).toBe(true);
    expect(pins[1].x).toBe((months[16] + 3 + months[17] + 3) / 2);
    expect(6).toBeLessThan(PIN_MERGE);
  });

  it('깨진 줄은 빼고 알린다', () => {
    const { events, problems } = readWorld({ events: [ev('ok', '2020-01'), { ...ev('bad', '2020-13') }, { id: 'x', month: '2020-01', text: { ko: {} } }] });
    expect(events.map((e) => e.id)).toEqual(['ok']);
    expect(problems).toHaveLength(2);
  });

  it('content/world.json은 깨진 줄이 없다', () => {
    const { events, problems } = readWorld(world);
    expect(problems).toEqual([]);
    expect(new Set(events.map((e) => e.id)).size).toBe(events.length);
  });
});
