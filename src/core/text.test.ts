import { describe, expect, it } from 'vitest';
import { isBlank, parseText, serializeText } from './text.ts';

describe('md ⇄ 글', () => {
  it('쓴 걸 다시 읽으면 그대로 (왕복)', () => {
    const raw = serializeText({
      title: 'MongoLive',
      summary: '실시간: MongoDB 탐색',
      context: '캡스톤디자인',
      role: '부팀장 — 웹부터 하드웨어까지',
      took: { 'json-explorer': '밀러 컬럼', 'mongolive-legacy': 'changeStream' },
      body: '## 왜\n\n왜 만들었나',
    });
    const { text, problems } = parseText(raw);
    expect(problems).toEqual([]);
    expect(serializeText(text)).toBe(raw);
    expect(text.took['json-explorer']).toBe('밀러 컬럼');
    expect(text.role).toBe('부팀장 — 웹부터 하드웨어까지');
  });

  it('빈 값(null)은 빈 문자열, took은 id 순·빈 메모는 뺌', () => {
    const { text } = parseText('---\ntitle: A\nsummary:\ntook:\n---\n본문\n');
    expect(text).toEqual({ title: 'A', summary: '', context: '', role: '', took: {}, body: '본문' });
    const out = serializeText({ ...text, took: { z: 'zz', a: 'aa', m: ' ' } });
    expect(out.indexOf('a: aa')).toBeLessThan(out.indexOf('z: zz'));
    expect(out).not.toContain('m:');
    expect(out).not.toMatch(/context|role/); // 빈 칸은 안 씀
  });

  it('frontmatter 없으면 전부 본문, 깨진 YAML은 problems', () => {
    expect(parseText('그냥 글').text.body).toBe('그냥 글');
    expect(parseText('---\n---\n본문').text.body).toBe('본문');
    expect(parseText('---\ntitle: [깨짐\n---\n').problems).toHaveLength(1);
  });

  it('isBlank: 아무것도 안 쓴 글만', () => {
    const blank = { title: '', summary: ' ', context: '', role: '', took: { a: '' }, body: '\n\n' };
    expect(isBlank(blank)).toBe(true);
    expect(isBlank({ ...blank, took: { a: '메모' } })).toBe(false);
    expect(isBlank({ ...blank, context: 'AMI Lab.' })).toBe(false);
  });
});
