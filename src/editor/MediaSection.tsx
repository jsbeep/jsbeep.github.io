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
  upload(file: File, replace?: string): Promise<string | null>;
  /** 본문 끝에 `![](이름)` · `[이름](이름)` */
  insert(name: string): void;
};

const ACCEPT = 'image/png,image/jpeg,image/webp,image/gif,application/pdf,video/*';

/** 노드의 미디어 (content/media/<id>/) — 올리기 · 교체 · 본문에 넣기. 지우기는 파일을 직접 (에디터는 아무것도 지우지 않는다) */
export function MediaSection({ id, files, used, upload, insert }: Props) {
  const add = useRef<HTMLInputElement>(null);
  const swap = useRef<HTMLInputElement>(null);
  const swapping = useRef<string | null>(null);
  const names = Object.keys(files ?? {}).sort();

  return (
    <Section title="미디어">
      <p className="text-xs text-ink-faint">
        <code>content/media/{id}/</code> — 그림은 WebP로 줄여서, 영상은 서버가 720p로 줄여서 저장돼요. 본문 칸에 붙여넣기·끌어놓기도
        돼요.
      </p>
      {names.length > 0 && (
        <ul className="divide-y divide-ink/10 rounded-[3px] border border-ink/15">
          {names.map((name) => {
            const info = files![name];
            const kind = mediaKind(name);
            return (
              <li key={name} className="flex items-center gap-2 px-2 py-1.5 text-xs">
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
                {kind !== 'video' && (
                  <button className="shrink-0 text-ink-soft hover:text-ink" onClick={() => insert(name)}>
                    본문 끝에
                  </button>
                )}
                <button
                  className="shrink-0 text-ink-soft hover:text-ink"
                  onClick={() => {
                    swapping.current = name;
                    swap.current?.click();
                  }}
                >
                  교체
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <Button onClick={() => add.current?.click()}>파일 올리기</Button>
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
    </Section>
  );
}
