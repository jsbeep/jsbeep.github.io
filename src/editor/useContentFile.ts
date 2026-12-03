import { useCallback, useEffect, useState } from 'react';
import { CONTENT_API, type ApiError, type LoadResult, type SaveResult } from '../core/content-api';
import type { ContentModel } from '../core/model';

export type Ready = LoadResult & {
  /** 마지막으로 저장(또는 불러온) 모델 — 지금 모델과 다르면 저장 안 한 변경이 있음 */
  saved: ContentModel;
  /** 저장 결과·오류 한 줄 */
  note: string | null;
};

type FileState = { phase: 'loading' } | { phase: 'failed'; message: string } | ({ phase: 'ready' } & Ready);

/** content/ 읽기·쓰기 (개발 서버 API). 저장할 때 불러온 지문을 같이 보내서 바깥 수정과 충돌하면 거부당함 */
export function useContentFile() {
  const [state, setState] = useState<FileState>({ phase: 'loading' });

  const reload = useCallback(async () => {
    try {
      const res = await fetch(CONTENT_API);
      const body = (await res.json()) as LoadResult | ApiError;
      if (!res.ok) throw new Error((body as ApiError).message);
      const loaded = body as LoadResult;
      setState({ phase: 'ready', ...loaded, saved: loaded.model, note: null });
    } catch (e) {
      setState({ phase: 'failed', message: e instanceof Error ? e.message : String(e) });
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const update = useCallback((fn: (m: ContentModel) => ContentModel) => {
    setState((s) => (s.phase === 'ready' ? { ...s, model: fn(s.model) } : s));
  }, []);

  const save = useCallback(async () => {
    if (state.phase !== 'ready' || !state.readable) return;
    const { model, version } = state;
    let note: string;
    let next: { saved: ContentModel; version: string } | null = null;
    try {
      const res = await fetch(CONTENT_API, {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ base: version, model }),
      });
      const body = (await res.json()) as SaveResult | ApiError;
      if (!res.ok) {
        note = (body as ApiError).message;
      } else {
        const result = body as SaveResult;
        next = { saved: model, version: result.version };
        note = result.skipped.length
          ? `깨진 파일이라 안 덮어씀: ${result.skipped.join(', ')}`
          : result.written.length
            ? `저장 — ${result.written.join(', ')}`
            : '바뀐 파일 없음';
      }
    } catch (e) {
      note = `저장 실패: ${e instanceof Error ? e.message : String(e)}`;
    }
    setState((s) => (s.phase === 'ready' ? { ...s, ...next, note } : s));
  }, [state]);

  return { state, update, save, reload };
}
