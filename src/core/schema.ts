/**
 * 파일·API에서 들어온 값의 '모양' 검사 (zod). 화면 번들엔 안 들어간다 — 빌더·에디터·플러그인만 씀.
 * id·달·URL '형식'은 여기서 안 보고 build()가 오류로 알려 준다
 * → 형식이 틀린 값이 들어가도 에디터가 열려서 고칠 수 있다.
 */

import { z } from 'zod';
import { EDGE_KINDS, ID_PATTERN, LANGS, LINK_KINDS, NODE_KINDS, type Graph, type LinkKind, type NodeText } from './model.ts';

const linksShape = z.object(
  Object.fromEntries(LINK_KINDS.map((kind) => [kind, z.string().optional()])) as Record<
    LinkKind,
    z.ZodOptional<z.ZodString>
  >,
);

export const graphShape = z.object({
  stacks: z.array(z.string()).optional(),
  nodes: z.array(
    z.object({
      id: z.string(),
      kind: z.enum(NODE_KINDS).optional(),
      period: z.object({ from: z.string(), to: z.string().optional() }),
      lane: z.number().int().optional(),
      team: z.number().optional(),
      featured: z.boolean().optional(),
      unfinished: z.boolean().optional(),
      stack: z.array(z.string()).optional(),
      links: linksShape.optional(),
      cover: z.string().optional(),
    }),
  ),
  edges: z.array(z.object({ from: z.string(), to: z.string(), kind: z.enum(EDGE_KINDS).optional() })),
}) satisfies z.ZodType<Graph>;

/** md frontmatter. 빈 값(null)은 빈 문자열로 */
const text = z
  .string()
  .nullish()
  .transform((v) => v ?? '');

export const frontShape = z.object({
  title: text,
  summary: text,
  context: text,
  role: text,
  took: z
    .record(z.string(), text)
    .nullish()
    .transform((v) => v ?? {}),
}) satisfies z.ZodType<Omit<NodeText, 'body'>, unknown>;

/** 에디터가 보낸 모델 (플러그인 API). 글 id는 파일 경로가 되므로 형식을 꼭 본다 */
const textShape = z.object({
  title: z.string(),
  summary: z.string(),
  context: z.string(),
  role: z.string(),
  took: z.record(z.string(), z.string()),
  body: z.string(),
}) satisfies z.ZodType<NodeText>;

export const modelShape = z.object({
  graph: graphShape,
  texts: z.object(
    Object.fromEntries(LANGS.map((lang) => [lang, z.record(z.string().regex(ID_PATTERN), textShape)])),
  ),
});
