import { useRef } from 'react';
import { MEDIA_API } from '../core/content-api';
import { mediaKind, type MediaInfo } from '../core/media';
import { kb } from './media';
import { Button, Section } from './ui';

type Props = {
  id: string;
  files: Record<string, MediaInfo> | undefined;
  /** 본문·링크가 이 파일을 가리키나 (아니면 배포에 안 들어감) */
  used(name: string): boolean;
  /** sharp = 영상을 선명하게 (화면 녹화 — 원본 해상도, 1080p까지) */
  upload(file: File, replace?: string, sharp?: boolean): Promise<string | null>;
  /** 지우기 — '안 씀' 파일에만 버튼이 있다 (서버도 저장된 글이 쓰면 거절) */
  remove(name: string): Promise<boolean>;
  /** 본문 끝에 `![](이름)`(그림·영상) · `[이름](이름)`(PDF) */
  insert(name: string): void;
  /** 대표 미디어 (지도 미리보기 카드 맨 위) — 그림·영상 하나 */
  cover?: string;
  onCover(name: string | undefined): void;
};

const ACCEPT = 'image/png,image/jpeg,image/webp,image/gif,application/pdf,video/*';
const VIDEO = 'video/*';

/** 노드의 미디어 (content/media/<id>/) — 올리기 · 교체 · 본문에 넣기 · 지우기('안 씀' 파일만, 묻고 나서) */
export function MediaSection({ id, files, used, upload, remove, insert, cover, onCover }: Props) {
  const add = useRef<HTMLInputElement>(null);
  const swap = useRef<HTMLInputElement>(null);
  const sharpAdd = useRef<HTMLInputElement>(null);
  const sharpSwap = useRef<HTMLInputElement>(null);
  /** 교체할 파일 이름 — 교체 · 선명하게 교체가 같이 쓴다 */
  const swapping = useRef<string | null>(null);
  const names = Object.keys(files ?? {}).sort();

  return (
    <Section title="미디어">
      <p className="text-xs text-ink-faint">
        <code>content/media/{id}/</code> — 그림은 WebP로 줄여서, 영상은 서버가 720p로 줄여서 저장돼요 — 화면 녹화처럼 글자가 읽혀야 하면 <b className="font-medium">선명하게</b> (원본 해상도 1080p까지, 용량 2~3배). 본문 칸에 붙여넣기·끌어놓기도
        돼요. ★ = 대표 — 지도 미리보기 카드 맨 위에 16:9로 떠요 (그림·영상 하나).
      </p>
      {cover && !files?.[cover] && (
        <p className="text-xs text-seal">
          대표 <code>{cover}</code> 파일이 없어요 —{' '}
          <button className="underline underline-offset-2" onClick={() => onCover(undefined)}>
            대표 풀기
          </button>
        </p>
      )}
      {names.length > 0 && (
        <ul className="divide-y divide-line rounded-lg border border-line">
          {names.map((name) => {
            const info = files![name];
            const kind = mediaKind(name);
            const isCover = cover === name;
            return (
              <li key={name} className={`flex items-center gap-2 px-2 py-1.5 text-xs ${isCover ? 'bg-surface' : ''}`}>
                {kind === 'image' || kind === 'video' ? (
                  <button
                    aria-pressed={isCover}
                    aria-label={isCover ? `${name} 대표 풀기` : `${name}을 대표로`}
                    title={isCover ? '대표 풀기' : '대표로 — 지도 미리보기 카드 맨 위'}
                    className={`grid size-5 shrink-0 place-items-center rounded text-sm leading-none transition-colors ${
                      isCover ? 'text-ink' : 'text-ink-faint/50 hover:text-ink-soft'
                    }`}
                    onClick={() => onCover(isCover ? undefined : name)}
                  >
                    {isCover ? '★' : '☆'}
                  </button>
                ) : (
                  <span className="size-5 shrink-0" />
                )}
                {kind === 'image' ? (
                  <img src={`${MEDIA_API}/${id}/${name}?v=${info.mtime}`} alt="" className="size-9 shrink-0 rounded-[2px] object-cover" />
                ) : (
                  <span className="grid size-9 shrink-0 place-items-center rounded-[2px] bg-ink/5 text-[10px] text-ink-faint uppercase">
                    {kind}
                  </span>
                )}
                <span className="min-w-0 flex-1">
                  <a href={`${MEDIA_API}/${id}/${name}?v=${info.mtime}`} target="_blank" rel="noreferrer" className="block truncate hover:underline">
                    {name}
                  </a>
                  <span className="text-ink-faint">
                    {kb(info.bytes)}
                    {info.width && ` · ${info.width}×${info.height}`}
                    {!used(name) && <b className="ml-1 font-normal text-seal">안 씀</b>}
                  </span>
                </span>
                <button className="shrink-0 text-ink-soft hover:text-ink" onClick={() => insert(name)}>
                  본문 끝에
                </button>
                <button
                  className="shrink-0 text-ink-soft hover:text-ink"
                  onClick={() => {
                    swapping.current = name;
                    swap.current?.click();
                  }}
                >
                  교체
                </button>
                {kind === 'video' && (
                  <button
                    className="shrink-0 text-ink-soft hover:text-ink"
                    title="원본 해상도(1080p까지)로 다시 줄여서 교체 — 이미 줄인 파일 말고 원본을 고르세요"
                    onClick={() => {
                      swapping.current = name;
                      sharpSwap.current?.click();
                    }}
                  >
                    선명하게 교체
                  </button>
                )}
                {!used(name) && (
                  <button
                    className="shrink-0 text-ink-soft hover:text-seal"
                    title="안 쓰는 파일 지우기 — 되돌릴 수 없음"
                    onClick={() => {
                      if (window.confirm(`media/${id}/${name}을 지울까요?\n파일이 바로 지워져요 — 되돌리려면 git에서 (커밋한 적 있을 때만)`)) void remove(name);
                    }}
                  >
                    지우기
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => add.current?.click()}>파일 올리기</Button>
        <Button onClick={() => sharpAdd.current?.click()}>영상 선명하게 올리기</Button>
      </div>
      <input
        ref={add}
        type="file"
        multiple
        hidden
        accept={ACCEPT}
        onChange={async (e) => {
          const list = [...(e.target.files ?? [])];
          e.target.value = '';
          for (const file of list) await upload(file);
        }}
      />
      <input
        ref={swap}
        type="file"
        hidden
        accept={ACCEPT}
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file && swapping.current) await upload(file, swapping.current);
        }}
      />
      <input
        ref={sharpAdd}
        type="file"
        multiple
        hidden
        accept={VIDEO}
        onChange={async (e) => {
          const list = [...(e.target.files ?? [])];
          e.target.value = '';
          for (const file of list) await upload(file, undefined, true);
        }}
      />
      <input
        ref={sharpSwap}
        type="file"
        hidden
        accept={VIDEO}
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file && swapping.current) await upload(file, swapping.current, true);
        }}
      />
    </Section>
  );
}
