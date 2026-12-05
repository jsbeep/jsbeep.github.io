import '@xyflow/react/dist/style.css';
import './editor.css';
import { useEffect, useMemo, useState } from 'react';
import { build } from '../core/build';
import { MEDIA_API } from '../core/content-api';
import { DEFAULT_LANG, ID_PATTERN, RESERVED_IDS, SITE_NAME, type Lang } from '../core/model';
import { currentMonth } from '../core/month';
import { Canvas } from './Canvas';
import { EdgePanel } from './EdgePanel';
import { NodePanel } from './NodePanel';
import { Overview } from './Overview';
import { addNode, disconnect, removeNode, type Update } from './ops';
import { validSelection, type Selection } from './selection';
import { usePolished } from './usePolished';
import { Button, Message } from './ui';
import { useContentFile, type Ready } from './useContentFile';

/** 노드·緣 편집기 — 개발 서버 전용 (<base>/editor). 저장하면 content/에 파일로 */
export default function EditorApp() {
  const { state, update, save, reload, uploadMedia } = useContentFile();
  if (state.phase === 'loading') return <Message>불러오는 중…</Message>;
  if (state.phase === 'failed') return <Message>못 불러옴: {state.message}</Message>;
  return <Workspace state={state} update={update} save={save} reload={reload} uploadMedia={uploadMedia} />;
}

type WorkspaceProps = {
  state: Ready;
  update: Update;
  save(): Promise<void>;
  reload(): Promise<void>;
  uploadMedia(id: string, file: File, replace?: string): Promise<string | null>;
};

function Workspace({ state, update, save, reload, uploadMedia }: WorkspaceProps) {
  const { model, saved, problems, readable, note, media } = state;
  const dirty = model !== saved;
  const [rawSelection, setSelection] = useState<Selection>(null);
  const [lang, setLang] = useState<Lang>(DEFAULT_LANG);
  const selection = validSelection(rawSelection, model);
  const { polished, setPolished } = usePolished();
  const polishedCount = model.graph.nodes.filter((n) => polished.has(n.id)).length;

  // 고칠 때마다 빌드 검사를 다시 돌린다 (노드 수십 개면 충분히 빠름)
  // 화면이 받는 것(site)도 같이 — 캔버스가 배포 지도와 같은 배치를 그린다
  const built = useMemo(() => build(model, { index: media, url: (id, name) => `${MEDIA_API}/${id}/${name}` }), [model, media]);
  const issues = built.issues;
  const errorCount = issues.filter((i) => i.level === 'error').length;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void save();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [save]);

  useEffect(() => {
    if (!dirty) return;
    const onLeave = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', onLeave);
    return () => window.removeEventListener('beforeunload', onLeave);
  }, [dirty]);

  const onAdd = () => {
    const id = window.prompt(`새 노드 id — 소문자·숫자·하이픈\n주소(${import.meta.env.BASE_URL}id)가 되니 한 번 정하면 그대로`)?.trim();
    if (!id) return;
    const problem = !ID_PATTERN.test(id)
      ? '소문자·숫자·하이픈만 써요 (예: json-explorer)'
      : RESERVED_IDS.includes(id)
        ? `"${id}"는 주소에서 따로 쓰는 이름이에요`
        : model.graph.nodes.some((n) => n.id === id)
          ? '이미 있는 id예요'
          : null;
    if (problem) return window.alert(problem);
    update((m) => addNode(m, id, currentMonth()));
    setSelection({ kind: 'node', id });
  };

  const onReload = () => {
    if (!dirty || window.confirm('저장 안 한 변경을 버리고 다시 불러올까요?')) void reload();
  };

  return (
    <div className="editor-root grid h-dvh grid-rows-[auto_1fr] text-sm">
      <header className="flex items-center gap-2 border-b border-line px-4 py-2.5">
        <strong className="mr-2 text-base font-semibold">{SITE_NAME} 에디터</strong>
        <Button onClick={onAdd}>+ 노드</Button>
        <Button onClick={() => void save()} disabled={!readable} strong={dirty}>
          {dirty ? '저장 ●' : '저장'}
        </Button>
        <Button onClick={onReload}>다시 불러오기</Button>
        <span className="min-w-0 truncate text-xs text-ink-faint">{note}</span>
        {/* 임시 (12-05): 손 다 본 노드 — 캔버스에 초록 ✓ */}
        <span className="ml-auto flex shrink-0 items-center gap-2 text-xs text-ink-soft" title="손 다 본 노드 (docs/polished.json에 저장)">
          <span className="h-1.5 w-20 overflow-hidden rounded-full bg-surface-deep">
            <span
              className="block h-full rounded-full bg-emerald-500 transition-[width]"
              style={{ width: `${(polishedCount / Math.max(1, model.graph.nodes.length)) * 100}%` }}
            />
          </span>
          <span>
            다듬음 <b className="text-ink tabular-nums">{polishedCount}</b>/{model.graph.nodes.length}
          </span>
        </span>
        <button className="ml-3 shrink-0 text-xs text-ink-soft hover:text-ink" onClick={() => setSelection(null)}>
          오류 <b className={errorCount ? 'text-seal' : ''}>{errorCount}</b> · 경고 {issues.length - errorCount}
        </button>
        <a href={import.meta.env.BASE_URL} target="_blank" rel="noreferrer" className="shrink-0 text-xs font-medium text-ink-soft hover:text-ink">
          사이트 ↗
        </a>
      </header>

      <div className="grid min-h-0 grid-cols-[1fr_minmax(320px,420px)]">
        <Canvas model={model} site={built.site} selection={selection} onSelect={setSelection} update={update} polished={polished} />
        <aside className="min-h-0 overflow-y-auto border-l border-line bg-paper">
          {selection?.kind === 'node' ? (
            <NodePanel
              model={model}
              id={selection.id}
              lang={lang}
              onLang={setLang}
              update={update}
              onRemove={() => update((m) => removeNode(m, selection.id))}
              media={media}
              upload={uploadMedia}
              polished={polished.has(selection.id)}
              onPolished={(on) => setPolished(selection.id, on)}
            />
          ) : selection?.kind === 'edge' ? (
            <EdgePanel
              model={model}
              from={selection.from}
              to={selection.to}
              update={update}
              onRemove={() => update((m) => disconnect(m, selection.from, selection.to))}
            />
          ) : (
            <Overview model={model} update={update} readable={readable} problems={problems} issues={issues} />
          )}
        </aside>
      </div>
    </div>
  );
}
