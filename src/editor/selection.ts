import type { ContentModel } from '../core/model';

export type Selection = { kind: 'node'; id: string } | { kind: 'edge'; from: string; to: string } | null;

/** 지워진 걸 가리키는 선택은 없는 걸로 */
export function validSelection(sel: Selection, model: ContentModel): Selection {
  if (sel?.kind === 'node') return model.graph.nodes.some((n) => n.id === sel.id) ? sel : null;
  if (sel?.kind === 'edge') {
    return model.graph.edges.some((e) => e.from === sel.from && e.to === sel.to) ? sel : null;
  }
  return null;
}
