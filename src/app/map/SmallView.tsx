import { formatPeriod } from '../../core/month';
import { StackTags } from '../StackTags';
import { kindOf, type HoverProps } from './HoverPreview';

/** hover를 이만큼 유지하면 작게보기가 뜬다 (ms) — 칩이 차오르는 시간과 같다. 지도를 훑을 땐 안 뜨고, 멈춰서 볼 때만 */
export const SMALL_VIEW_DELAY_MS = 2000;

/**
 * 작게보기 — hover를 유지하면 그때 마우스 자리에 멈춰 뜨는 카드. 요약 · 역할 · 기술.
 * 누를 수 없다 (누르면 크게보기). 화면 오른쪽·아래 끝에 가까우면 반대쪽으로 편다.
 */
export function SmallView({ node, lang, words, x, y }: HoverProps) {
  const t = node.text[lang];
  const meta = [formatPeriod(node.period, words.ongoing), t.context, node.team && words.team(node.team)].filter(Boolean);
  const flipX = x > window.innerWidth - 340;
  const flipY = y > window.innerHeight - 280;
  return (
    <div
      role="tooltip"
      className="preview-in pointer-events-none fixed z-30 w-80 rounded-2xl border border-line bg-paper p-4 text-sm shadow-[0_16px_40px_-16px_rgb(0_0_0/0.3)]"
      style={{
        left: x,
        top: y,
        translate: `${flipX ? 'calc(-100% - 12px)' : '14px'} ${flipY ? 'calc(-100% - 12px)' : '18px'}`,
      }}
    >
      <p className="text-[11px] font-medium text-ink-faint">{words.kinds[kindOf(node)]}</p>
      <p className="mt-0.5 font-semibold text-ink">{t.title}</p>
      <p className="mt-0.5 text-xs text-ink-faint">{meta.join(' · ')}</p>
      {t.summary && <p className="mt-2 leading-relaxed text-ink-soft">{t.summary}</p>}
      {t.role && <p className="mt-2 text-ink">{t.role}</p>}
      <StackTags stack={node.stack} className="mt-3" />
      <p className="mt-3 border-t border-line pt-2 text-xs text-ink-faint">{words.clickToOpen}</p>
    </div>
  );
}
