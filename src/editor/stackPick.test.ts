import { describe, expect, it } from 'vitest';
import { addStack, canonicalStack, moveStack, replaceStack, stackPool, suggestStacks } from './stackPick';

const pool = stackPool(
  [
    { id: 'a', period: { from: '2026-01' }, stack: ['React', 'Node.js'] },
    { id: 'b', period: { from: '2026-02' }, stack: ['React', 'React Native', 'Java'] },
    { id: 'c', period: { from: '2026-03' } },
  ],
  ['react', 'JavaScript', 'AWS'],
);

describe('기술 칩 고르기', () => {
  it('쓴 것(많이 쓴 순) 다음 아이콘만 있는 것, 대소문자만 다른 건 하나로', () => {
    expect(pool.map((p) => [p.name, p.count])).toEqual([
      ['React', 2],
      ['Java', 1],
      ['Node.js', 1],
      ['React Native', 1],
      ['AWS', 0],
      ['JavaScript', 0],
    ]);
  });

  it('대소문자만 다르면 있던 표기로, 없으면 친 그대로', () => {
    expect(canonicalStack(pool, ' react ')).toBe('React');
    expect(canonicalStack(pool, 'Docker ')).toBe('Docker');
  });

  it('똑같은 것 → 앞이 맞는 것 → 단어 앞 → 들어 있는 것. 넣은 건 빼고, 점·공백 무시', () => {
    expect(suggestStacks(pool, 'react', []).map((p) => p.name)).toEqual(['React', 'React Native']);
    expect(suggestStacks(pool, 'java', []).map((p) => p.name)).toEqual(['Java', 'JavaScript']);
    expect(suggestStacks(pool, 'native', []).map((p) => p.name)).toEqual(['React Native']);
    expect(suggestStacks(pool, 'nodejs', []).map((p) => p.name)).toEqual(['Node.js']);
    expect(suggestStacks(pool, 'script', []).map((p) => p.name)).toEqual(['JavaScript']);
    expect(suggestStacks(pool, 're', ['react']).map((p) => p.name)).toEqual(['React Native']);
    expect(suggestStacks(pool, '', ['React']).map((p) => p.name)).toEqual(['Java', 'Node.js', 'React Native']);
  });

  it('더하기·고치기·옮기기 — 겹치면 안 늘고, 비우면 빠진다', () => {
    expect(addStack(['React'], 'react')).toEqual(['React']);
    expect(addStack(['React'], ' Go ')).toEqual(['React', 'Go']);
    expect(replaceStack(['React', 'Go'], 1, 'Rust')).toEqual(['React', 'Rust']);
    expect(replaceStack(['React', 'Go'], 1, 'react')).toEqual(['React']);
    expect(replaceStack(['React', 'Go'], 0, ' ')).toEqual(['Go']);
    expect(moveStack(['a', 'b', 'c'], 2, 0)).toEqual(['c', 'a', 'b']);
  });
});
