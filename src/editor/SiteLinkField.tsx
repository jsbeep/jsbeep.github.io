import { useState } from 'react';
import type { Links } from '../core/model';
import { INPUT } from './ui';

type SiteKind = 'service' | 'demo';
const KINDS: { kind: SiteKind; label: string; hint: string }[] = [
  { kind: 'service', label: '바로가기', hint: '실제로 쓰라고 배포한 곳 (운영 중인 서비스·도구)' },
  { kind: 'demo', label: '데모', hint: '보여 주기용 (샘플 데이터·체험판·시연 페이지)' },
];

type Props = {
  links: Links | undefined;
  onChange(kind: SiteKind, url: string): void;
  /** 주소는 그대로 종류만 */
  onMove(from: SiteKind, to: SiteKind): void;
};

/** 바로가기 · 데모 한 칸 — 주소를 넣고 종류를 고른다 (graph.json엔 service · demo 따로) */
export function SiteLinkField({ links, onChange, onMove }: Props) {
  /** 빈 칸일 때 고른 종류. 주소가 있으면 그 주소가 든 종류를 따른다 */
  const [picked, setPicked] = useState<SiteKind>(() => (links?.demo?.trim() && !links.service?.trim() ? 'demo' : 'service'));
  const kind: SiteKind = links?.service?.trim() ? 'service' : links?.demo?.trim() ? 'demo' : picked;
  const value = links?.[kind] ?? '';

  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-ink-soft">{KINDS.find((k) => k.kind === kind)!.hint}</span>
        <div role="radiogroup" aria-label="링크 종류" className="flex shrink-0 gap-0.5 rounded-full border border-line p-0.5">
          {KINDS.map((k) => (
            <button
              key={k.kind}
              type="button"
              role="radio"
              aria-checked={k.kind === kind}
              title={k.hint}
              onClick={() => {
                setPicked(k.kind);
                if (k.kind !== kind && value.trim()) onMove(kind, k.kind);
              }}
              className={`rounded-full px-2.5 py-0.5 text-xs font-medium transition-colors ${
                k.kind === kind ? 'bg-ink text-paper' : 'text-ink-soft hover:text-ink'
              }`}
            >
              {k.label}
            </button>
          ))}
        </div>
      </div>
      <input
        className={INPUT}
        type="url"
        aria-label={KINDS.find((k) => k.kind === kind)!.label}
        placeholder="https://"
        value={value}
        onChange={(e) => onChange(kind, e.target.value)}
      />
    </div>
  );
}
