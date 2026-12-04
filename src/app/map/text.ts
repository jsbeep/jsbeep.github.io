/**
 * SVG 글자 폭 어림. 배치(core/layout)가 칩 폭을 미리 알아야 해서 실제로 재지 않고 셈한다.
 * 한글·한자 1em, 공백 0.3em, 나머지 0.58em (산세리프 기준)
 */
function units(ch: string) {
  if (/[ᄀ-ᇿ⺀-鿿가-힯豈-﫿]/.test(ch)) return 1;
  return ch === ' ' ? 0.3 : 0.58;
}

export const textWidth = (text: string, size: number) => [...text].reduce((w, ch) => w + units(ch), 0) * size;

/** 한글 max 글자 폭을 넘으면 … (전체 제목은 미리보기·모달에서) */
export function clip(title: string, max: number) {
  let w = 0;
  let out = '';
  for (const ch of title) {
    w += units(ch);
    if (w > max) return `${out.trimEnd()}…`;
    out += ch;
  }
  return out;
}
