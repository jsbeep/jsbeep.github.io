import { describe, expect, it } from 'vitest';
import { firstStacks, splitMainStacks, stackUsage } from './stacks.ts';

describe('처음 쓴 기술', () => {
  it('시작 달 순으로 훑어 앞에서 안 쓴 것만 남긴다 (대소문자 무시)', () => {
    const out = firstStacks([
      { id: 'late', period: { from: '2024-01' }, stack: ['React', 'TypeScript'] },
      { id: 'early', period: { from: '2023-01' }, stack: ['react', 'Python'] },
      { id: 'none', period: { from: '2025-01' }, stack: ['Python'] },
    ]);
    expect([...out]).toEqual([
      ['early', ['react', 'Python']],
      ['late', ['TypeScript']],
    ]);
  });

  it('같은 달이면 들어온 순서가 먼저, 빈 이름은 건너뛴다', () => {
    const out = firstStacks([
      { id: 'a', period: { from: '2024-01' }, stack: [' ', 'Go'] },
      { id: 'b', period: { from: '2024-01' }, stack: ['Go', 'Rust'] },
    ]);
    expect(out.get('a')).toEqual(['Go']);
    expect(out.get('b')).toEqual(['Rust']);
  });
});

describe('기술별 쓴 곳', () => {
  it('많이 쓴 순 → 같으면 최근에 쓴 것 → 이름. 쓴 곳은 최근 것부터, 기간은 처음 ~ 마지막', () => {
    const out = stackUsage([
      { id: 'old', period: { from: '2020-01', to: '2020-06' }, stack: ['python', 'PHP'] },
      { id: 'mid', period: { from: '2023-01', to: '2023-03' }, stack: ['Python', 'Java'] },
      { id: 'now', period: { from: '2026-01' }, stack: ['React', ' Python ', 'Python'] },
      { id: 'zero', period: { from: '2026-02' }, stack: [] },
    ]);
    expect(out.map((u) => [u.name, u.nodes])).toEqual([
      ['Python', ['now', 'mid', 'old']],
      ['React', ['now']],
      ['Java', ['mid']],
      ['PHP', ['old']],
    ]);
    expect(out[0].period).toEqual({ from: '2020-01' });
    expect(out[2].period).toEqual({ from: '2023-01', to: '2023-03' });
  });

  it('끝난 달이 같으면 시작이 늦은 쪽이 최근', () => {
    const out = stackUsage([
      { id: 'long', period: { from: '2024-01', to: '2024-12' }, stack: ['Go'] },
      { id: 'short', period: { from: '2024-11', to: '2024-12' }, stack: ['Go'] },
    ]);
    expect(out[0].nodes).toEqual(['short', 'long']);
  });
});

describe('주력 기술 나누기', () => {
  const uses = stackUsage([
    { id: 'a', period: { from: '2023-01' }, stack: ['React', 'Python', 'Go'] },
    { id: 'b', period: { from: '2024-01' }, stack: ['React', 'Python'] },
    { id: 'c', period: { from: '2025-01' }, stack: ['React'] },
  ]);
  const names = (list: { name: string }[]) => list.map((u) => u.name);

  it('고른 게 없으면 많이 쓴 순 앞에서 auto개', () => {
    const { top, rest } = splitMainStacks(uses, [], 2);
    expect(names(top)).toEqual(['React', 'Python']);
    expect(names(rest)).toEqual(['Go']);
  });

  it('고른 순서 그대로 (대소문자 무시, 중복·쓴 곳 없는 이름은 뺌), 나머지는 많이 쓴 순', () => {
    const { top, rest } = splitMainStacks(uses, ['go', 'Rust', 'GO', 'react'], 6);
    expect(names(top)).toEqual(['Go', 'React']);
    expect(names(rest)).toEqual(['Python']);
  });
});
