import { describe, expect, it } from 'vitest';
import { DEEP_CHARS, depthOf, proseLength } from './depth.ts';

describe('글 깊이', () => {
  it('제목 줄 · 그림 · 링크 주소 · 기호 · 빈칸은 안 센다', () => {
    expect(proseLength('## 왜\n\n![설명](a.png) ![](b.mp4)\n\n- **가나** [다라](https://x.y/z)')).toBe(4);
  });

  it('본문 없음 → stub, 조금 → brief, DEEP_CHARS자부터 deep', () => {
    expect(depthOf('')).toBe('stub');
    expect(depthOf('## 왜\n\n![](a.png)')).toBe('stub');
    expect(depthOf('짧은 글')).toBe('brief');
    expect(depthOf('가'.repeat(DEEP_CHARS - 1))).toBe('brief');
    expect(depthOf('가'.repeat(DEEP_CHARS))).toBe('deep');
  });
});
