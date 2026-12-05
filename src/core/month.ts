import type { Period } from './model.ts';

/** 'YYYY-MM' → 달 번호 (형식 검사는 부르는 쪽 책임) */
export function monthIndex(month: string): number {
  const [year, m] = month.split('-').map(Number);
  return year * 12 + (m - 1);
}

export function currentMonth(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

/** 2026-05 → 2026.05 */
export const dotted = (month: string) => month.replace('-', '.');

/** 2026.05 – 2026.07 · 2026.11 – 현재 (Present) · 한 달 안에 끝났으면 2026.02 하나만 */
export function formatPeriod(period: Period, ongoing: string): string {
  if (period.to === period.from) return dotted(period.from);
  return `${dotted(period.from)} – ${period.to ? dotted(period.to) : ongoing}`;
}

/** 로캘 영향 없는 문자열 비교 — 파일·목록 순서가 어디서 돌려도 같도록 */
export const compareText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
