import { describe, expect, it } from 'vitest';
import { formatPeriod } from './month';

describe('formatPeriod', () => {
  it('시작 – 끝 · 끝이 없으면 현재 · 같은 달이면 하나만', () => {
    expect(formatPeriod({ from: '2022-02', to: '2022-05' }, '현재')).toBe('2022.02 – 2022.05');
    expect(formatPeriod({ from: '2026-11' }, 'Present')).toBe('2026.11 – Present');
    expect(formatPeriod({ from: '2022-02', to: '2022-02' }, '현재')).toBe('2022.02');
  });
});
