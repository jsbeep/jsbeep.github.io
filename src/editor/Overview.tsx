import { useMemo } from 'react';
import type { ContentModel, Issue } from '../core/model';
import { stackUsage } from '../core/stacks';
import { setMainStacks, type Update } from './ops';
import { Section } from './ui';

type Props = { model: ContentModel; update: Update; readable: boolean; problems: Issue[]; issues: Issue[] };

/** 아무것도 안 골랐을 때: 쓰는 법 + 주력 기술 + 검사 결과 */
export function Overview({ model, update, readable, problems, issues }: Props) {
  return (
    <div className="space-y-6 p-4">
      {!readable && (
        <p className="rounded-lg border border-seal/40 bg-seal/5 p-3 text-seal">
          graph.json을 못 읽어서 저장을 막아 뒀어요. 파일을 직접 고친 뒤 '다시 불러오기'.
        </p>
      )}

      <Section title="쓰는 법">
        <ul className="list-disc space-y-1 pl-4 text-ink-soft">
          <li>노드 오른쪽 점 → 다른 노드 왼쪽 점으로 끌면 緣 (상류 → 하류)</li>
          <li>배치는 배포 지도와 같다. 가로 = 시작 달 (기간을 바꾸면 움직임)</li>
          <li>위아래로 끌면 그 줄에 고정(빨간 핀) — 배포 지도도 그 자리. 풀기는 노드 패널</li>
          <li>구역은 이름표를 눌러 고른다. 품는 緣은 구역·품긴 노드를 골랐을 때만 보임</li>
          <li>緣을 누르면 '가져온 것' 메모 · 끊기</li>
          <li>Ctrl+S 저장 → content/graph.json, content/text/언어/id.md</li>
        </ul>
      </Section>

      <MainStacks model={model} update={update} />

      <Section title={`빌드 검사 (${issues.length})`}>
        <IssueList issues={issues} />
      </Section>

      {problems.length > 0 && (
        <Section title="파일 읽기 문제 (불러올 때)">
          <IssueList issues={problems} />
        </Section>
      )}
    </div>
  );
}

function IssueList({ issues }: { issues: Issue[] }) {
  if (!issues.length) return <p className="text-ink-faint">문제 없음</p>;
  return (
    <ul className="space-y-1.5">
      {issues.map((issue, i) => (
        <li key={i} className={issue.level === 'error' ? 'text-seal' : 'text-ink-soft'}>
          {issue.level === 'error' ? '✖' : '⚠'} <code className="text-xs">{issue.at}</code> {issue.msg}
        </li>
      ))}
    </ul>
  );
}

/** 첫 화면 주력 기술 카드 고르기 — 고른 순서가 화면 순서. 아래 풀(노드에 적은 기술, 많이 쓴 순)에서 누르면 넣는다 */
function MainStacks({ model, update }: { model: ContentModel; update: Update }) {
  const picked = model.graph.stacks ?? [];
  const pool = useMemo(() => stackUsage(model.graph.nodes.map((n) => ({ ...n, stack: n.stack ?? [] }))), [model.graph.nodes]);
  const count = new Map(pool.map((u) => [u.name.toLowerCase(), u.nodes.length]));
  const isPicked = (name: string) => picked.some((p) => p.toLowerCase() === name.toLowerCase());
  const set = (next: string[]) => update((m) => setMainStacks(m, next));
  const move = (i: number, d: -1 | 1) => {
    const next = [...picked];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    set(next);
  };
  const arrow = 'w-5 text-ink-faint hover:text-ink disabled:invisible';

  return (
    <Section title={`주력 기술 (${picked.length || '자동'})`}>
      {picked.length ? (
        <ol className="space-y-1">
          {picked.map((name, i) => (
            <li key={name} className="flex items-center gap-1 rounded-lg border border-line px-2.5 py-1.5">
              <span className="w-4 text-xs text-ink-faint">{i + 1}</span>
              <span className="min-w-0 flex-1 truncate">{name}</span>
              <span className="text-xs text-ink-faint">{count.get(name.toLowerCase()) ?? '쓴 곳 없음'}</span>
              <button className={arrow} disabled={i === 0} onClick={() => move(i, -1)} aria-label="위로">
                ↑
              </button>
              <button className={arrow} disabled={i === picked.length - 1} onClick={() => move(i, 1)} aria-label="아래로">
                ↓
              </button>
              <button className={arrow} onClick={() => set(picked.filter((_, k) => k !== i))} aria-label="빼기">
                ×
              </button>
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-xs text-ink-faint">안 고르면 많이 쓴 순 6개. 아래에서 누르면 고른 순서대로 카드가 된다</p>
      )}
      <ul className="flex flex-wrap gap-1">
        {pool
          .filter((u) => !isPicked(u.name))
          .map((u) => (
            <li key={u.name}>
              <button
                onClick={() => set([...picked, u.name])}
                className="rounded-full border border-line px-2.5 py-0.5 text-xs text-ink-soft transition-colors hover:border-ink-faint hover:text-ink"
              >
                + {u.name} <span className="text-ink-faint">{u.nodes.length}</span>
              </button>
            </li>
          ))}
      </ul>
    </Section>
  );
}
