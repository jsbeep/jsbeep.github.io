import { parse, stringify } from 'yaml';
import { compareText } from './month.ts';
import type { Lang, NodeText } from './model.ts';
import { frontShape } from './schema.ts';

const FRONT = /^---\r?\n(?:([\s\S]*?)\r?\n)?---[ \t]*(?:\r?\n|$)/;

/** 새 노드 본문 뼈대: 왜 시작했나 / 내가 한 일과 결정 / 결과와 다음으로 가져간 것 */
export const BODY_TEMPLATE: Record<Lang, string> = {
  ko: '## 왜\n\n\n## 만든 것\n\n\n## 남은 것\n',
  en: '## Why\n\n\n## What I built\n\n\n## What came of it\n',
};

export const blankText = (): NodeText => ({ title: '', summary: '', context: '', role: '', took: {}, body: '' });

/** 앞 빈 줄·뒤 공백 제거 — 읽기·쓰기 둘 다 거쳐서 왕복해도 그대로 */
const normalizeBody = (body: string) => body.replace(/^(?:[ \t]*\r?\n)+/, '').trimEnd();

/** 아무것도 안 쓴 글 — 파일을 만들 필요가 없다 */
export function isBlank(text: NodeText): boolean {
  return (
    !text.title.trim() &&
    !text.summary.trim() &&
    !text.context.trim() &&
    !text.role.trim() &&
    !normalizeBody(text.body) &&
    Object.values(text.took).every((v) => !v.trim())
  );
}

/** md 파일 → 글. 못 읽은 부분은 빈 값 + problems */
export function parseText(raw: string): { text: NodeText; problems: string[] } {
  const problems: string[] = [];
  const match = FRONT.exec(raw);

  let data: unknown = {};
  if (match?.[1]) {
    try {
      data = parse(match[1]) ?? {};
    } catch (e) {
      problems.push(`frontmatter를 못 읽음: ${(e as Error).message}`);
    }
  }
  const front = frontShape.safeParse(data);
  if (!front.success) {
    problems.push(
      ...front.error.issues.map((i) => `frontmatter ${i.path.join('.') || '(전체)'}: ${i.message}`),
    );
  }

  const body = normalizeBody(match ? raw.slice(match[0].length) : raw);
  return { text: { ...(front.success ? front.data : blankText()), body }, problems };
}

/** 글 → md 파일. title·summary는 늘 쓰고, 빈 context·role·took 메모는 뺀다. took은 id 순 */
export function serializeText(text: NodeText): string {
  const took = Object.fromEntries(
    Object.entries(text.took)
      .filter(([, v]) => v.trim())
      .sort(([a], [b]) => compareText(a, b)),
  );
  const front: Record<string, unknown> = { title: text.title, summary: text.summary };
  if (text.context.trim()) front.context = text.context;
  if (text.role.trim()) front.role = text.role;
  if (Object.keys(took).length) front.took = took;

  const body = normalizeBody(text.body);
  return `---\n${stringify(front, { lineWidth: 0 })}---\n${body ? `\n${body}\n` : ''}`;
}
