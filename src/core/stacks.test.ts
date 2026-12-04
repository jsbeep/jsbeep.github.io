import { describe, expect, it } from 'vitest';
import { firstStacks } from './stacks.ts';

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
