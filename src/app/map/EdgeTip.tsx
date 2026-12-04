import type { Lang } from '../../core/model';
import type { SiteEdge, SiteNode } from '../../core/site';
import type { Words } from '../words';
import { FollowTip } from './HoverPreview';

type Props = {
  edge: SiteEdge;
  from?: SiteNode;
  to?: SiteNode;
  lang: Lang;
  words: Words;
  /** 뜰 자리 = 그때의 마우스 위치 (화면 좌표) */
  x: number;
  y: number;
};

/**
 * 緣 메모 — 선에 마우스를 올리면 바로 뜬다. 어디서 어디로 · 이어받음/파생 · 가져온 것(took).
 * 메모는 하류 노드 글의 took에 있다 (12-03 결정). 크게보기의 '흘러든 것' 목록에도 같은 메모가 나온다
 */
export function EdgeTip({ edge, from, to, lang, words, x, y }: Props) {
  const took = edge.took[lang];
  return (
    <FollowTip key={`${edge.from}→${edge.to}`} x={x} y={y}>
      <p className="text-[13px] leading-snug font-semibold">
        {from?.text[lang].title ?? edge.from} <span className="font-normal text-paper/50">→</span> {to?.text[lang].title ?? edge.to}
      </p>
      <p className="mt-0.5 text-[11px] text-paper/60">{edge.kind === 'spawn' ? words.filter.spawn : words.filter.flow}</p>
      {took && <p className="mt-1.5 text-xs leading-relaxed text-paper/90">{took}</p>}
    </FollowTip>
  );
}
