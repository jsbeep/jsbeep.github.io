/**
 * SVG 글자 폭 어림. 배치(core/layout)가 칩 폭을 미리 알아야 해서 실제로 재지 않고 셈한다.
 * 값은 Pretendard Variable 실측 (12-04, 가장 넓은 600 굵기 · 400은 4% 좁다). 글꼴을 바꾸면 다시 잰다. 단위 em
 */
/** ' '(32)부터 '~'(126)까지 글자별 폭, 100분의 1 em 올림 */
const ASCII = [
  24, 30, 38, 62, 63, 93, 64, 20, 38, 38, 52, 65, 28, 45, 28, 36, 64, 46, 61, 64, 65, 62, 64, 57, 64, 64, 28, 28, 65, 65, 65, 52,
  88, 70, 64, 72, 70, 59, 57, 73, 72, 26, 54, 65, 55, 88, 72, 75, 62, 75, 63, 63, 64, 71, 70, 98, 67, 68, 63, 38, 36, 38, 46, 45,
  48, 55, 61, 56, 61, 57, 36, 60, 59, 25, 25, 55, 25, 87, 59, 59, 60, 60, 38, 53, 37, 59, 56, 81, 54, 56, 54, 38, 34, 38, 65,
];
function units(ch: string) {
  const c = ch.charCodeAt(0);
  if (c >= 32 && c <= 126) return ASCII[c - 32] / 100;
  if (/[ᄀ-ᇿ가-힯]/.test(ch)) return 0.87; // 한글은 모든 글자 0.864
  return 1.03; // 한자(1.02) · 그 밖의 글자는 넉넉히
}

export const textWidth = (text: string, size: number) => [...text].reduce((w, ch) => w + units(ch), 0) * size;

/** 폭이 max em을 넘으면 … (전체 제목은 미리보기·모달에서) */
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
