import type { Issue } from '../core/model';
import { Section } from './ui';

type Props = { readable: boolean; problems: Issue[]; issues: Issue[] };

/** 아무것도 안 골랐을 때: 쓰는 법 + 검사 결과 */
export function Overview({ readable, problems, issues }: Props) {
  return (
    <div className="space-y-6 p-4">
      {!readable && (
        <p className="border border-seal/40 bg-seal/5 p-3 text-seal">
          graph.json을 못 읽어서 저장을 막아 뒀어요. 파일을 직접 고친 뒤 '다시 불러오기'.
        </p>
      )}

      <Section title="쓰는 법">
        <ul className="list-disc space-y-1 pl-4 text-ink-soft">
          <li>노드 오른쪽 점 → 다른 노드 왼쪽 점으로 끌면 緣 (상류 → 하류)</li>
          <li>가로 = 시작 달 (기간을 바꾸면 움직임). 세로는 끌어서 줄 바꾸기</li>
          <li>緣을 누르면 '가져온 것' 메모 · 끊기</li>
          <li>Ctrl+S 저장 → content/graph.json, content/text/언어/id.md</li>
        </ul>
      </Section>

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
