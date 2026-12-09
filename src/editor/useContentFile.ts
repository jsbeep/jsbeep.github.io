import { useCallback, useEffect, useState } from 'react';
import { CONTENT_API, MEDIA_API, type ApiError, type LoadResult, type MediaDeleteResult, type MediaSaveResult, type SaveResult } from '../core/content-api';
import { mediaExt, mediaKind } from '../core/media';
import type { ContentModel } from '../core/model';
import { kb, prepareUpload } from './media';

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

  /**
   * 미디어 올리기 (content/media/<id>/) → 저장된 이름. 실패하면 null이고 이유는 note에.
   * 모델과 따로 바로 저장된다 — 본문에 넣은 `![](이름)`만 저장 버튼 몫
   */
  const uploadMedia = useCallback(async (id: string, file: File, replace?: string, sharp = false): Promise<string | null> => {
    const setNote = (note: string) => setState((s) => (s.phase === 'ready' ? { ...s, note } : s));
    try {
      const prepared = await prepareUpload(file, replace ? mediaExt(replace) : undefined);
      const name = replace ?? prepared.name;
      setNote(`올리는 중 — ${name}${mediaKind(name) === 'video' ? ` (영상은 서버가 줄이느라 길이${sharp ? '의 반쯤' : '만큼'} 걸려요)` : ''}`);
      const res = await fetch(`${MEDIA_API}/${id}/${name}${sharp ? '?sharp=1' : ''}`, { method: replace ? 'PUT' : 'POST', body: prepared.body });
      const body = (await res.json()) as MediaSaveResult | ApiError;
      if (!res.ok) throw new Error((body as ApiError).message);
      const { name: saved, media } = body as MediaSaveResult;
      const info = media[id]?.[saved];
      const note = `${replace ? '교체' : '올림'}${sharp ? ' (선명하게)' : ''} — media/${id}/${saved}${info ? ` (${kb(info.bytes)})` : ''}`;
      setState((s) => (s.phase === 'ready' ? { ...s, media, note } : s));
      return saved;
    } catch (e) {
      setNote(`못 올림 (${file.name}): ${e instanceof Error ? e.message : String(e)}`);
      return null;
    }
  }, []);

  /** 미디어 지우기 — 바로 지워지고 되돌릴 수 없다. 저장된 글이 쓰는 파일이면 서버가 거절 (이유는 note에) */
  const deleteMedia = useCallback(async (id: string, name: string): Promise<boolean> => {
    try {
      const res = await fetch(`${MEDIA_API}/${id}/${name}`, { method: 'DELETE' });
      const body = (await res.json()) as MediaDeleteResult | ApiError;
      if (!res.ok) throw new Error((body as ApiError).message);
      const { media } = body as MediaDeleteResult;
      setState((s) => (s.phase === 'ready' ? { ...s, media, note: `지움 — media/${id}/${name}` } : s));
      return true;
    } catch (e) {
      const note = `못 지움 (${name}): ${e instanceof Error ? e.message : String(e)}`;
      setState((s) => (s.phase === 'ready' ? { ...s, note } : s));
      return false;
    }
  }, []);

  return { state, update, save, reload, uploadMedia, deleteMedia };
}
