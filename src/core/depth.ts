/**
 * 글 깊이 — 본문을 얼마나 썼나. 지도가 노드 무게(크기·모양)를 정할 때 쓴다 (12-08).
 * 대표(featured)는 직접 고르고, 깊이는 글에서 저절로: 글을 다듬으면 지도에서도 저절로 무거워진다.
 *  - stub  — 본문 없음 (요약뿐)
 *  - brief — 본문이 조금
 *  - deep  — 본문을 제대로 씀 (DEEP_CHARS자 이상)
 * 12-08 기준 ko 본문: 없음 28 · 141–349자 6 · 644자 이상 12 — 사이가 비어 있는 500에서 자른다.
 */
export type Depth = 'stub' | 'brief' | 'deep';

export const DEEP_CHARS = 500;

/**
 * 본문의 글자 수 — 그림 · 영상(![](…)) · 제목 줄 · 링크 주소 · 마크다운 기호 · 빈칸은 안 센다.
 * 그림이 많아도 글이 없으면 깊지 않다 (제목만 채운 틀이 깊어 보이지 않게)
 */
export function proseLength(body: string): number {
  return body
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/^#{1,6}[ \t].*$/gm, '')
    .replace(/[\s#*_`>|~-]/g, '').length;
}

export function depthOf(body: string): Depth {
  const n = proseLength(body);
  return n === 0 ? 'stub' : n < DEEP_CHARS ? 'brief' : 'deep';
}
