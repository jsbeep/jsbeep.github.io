import { IMAGE_MAX, MEDIA_LIMITS, MEDIA_TYPES, RAW_VIDEO_LIMIT, mediaName, type MediaExt } from '../core/media';

export type Prepared = { body: Blob; name: string };

type Source = 'still' | 'gif' | 'pdf' | 'video';

/**
 * 올릴 파일 준비 (브라우저). 그림은 IMAGE_MAX 안으로 줄이고 WebP로 → repo엔 작은 파일만 들어간다 (새 의존성 없이 canvas로).
 * GIF(움짤)·PDF는 그대로, 영상은 서버가 ffmpeg로 줄인다.
 * want = 교체할 파일의 확장자 — 그 형식으로 맞춘다 (같은 종류끼리만)
 */
export async function prepareUpload(file: File, want?: MediaExt): Promise<Prepared> {
  const source = sourceOf(file);
  if (!source) throw new Error('그림(png·jpg·webp·gif) · PDF · 영상만 올릴 수 있어요');
  const ext: MediaExt = source === 'still' ? (want ?? 'webp') : source === 'video' ? 'mp4' : source;
  if (want && want !== ext) throw new Error(`.${want} 파일은 같은 종류로만 교체할 수 있어요`);
  const kind = MEDIA_TYPES[ext].kind;
  if (source === 'still' && kind !== 'image') throw new Error(`그림으로 .${ext} 파일을 교체할 수 없어요`);

  const body = source === 'still' ? await encodeImage(file, MEDIA_TYPES[ext].mime) : file;
  const limit = source === 'video' ? RAW_VIDEO_LIMIT : MEDIA_LIMITS[kind];
  if (body.size > limit) throw new Error(`너무 커요 (${mb(body.size)}, 최대 ${mb(limit)})`);
  return { body, name: mediaName(file.name, ext) };
}

function sourceOf(file: File): Source | undefined {
  const type = file.type;
  const ext = file.name.toLowerCase().split('.').pop() ?? '';
  if (/^image\/(png|jpeg|webp)$/.test(type) || ['png', 'jpg', 'jpeg', 'webp'].includes(ext)) return 'still';
  if (type === 'image/gif' || ext === 'gif') return 'gif';
  if (type === 'application/pdf' || ext === 'pdf') return 'pdf';
  if (type.startsWith('video/') || ['mp4', 'mov', 'webm', 'mkv', 'm4v'].includes(ext)) return 'video';
  return undefined;
}

async function encodeImage(file: File, mime: string): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, IMAGE_MAX.width / bitmap.width, IMAGE_MAX.height / bitmap.height);
  // 이미 그 형식이고 줄일 필요도 없으면 다시 굽지 않는다 (손실 압축을 두 번 하지 않게)
  if (scale === 1 && file.type === mime) {
    bitmap.close();
    return file;
  }
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext('2d')!;
  if (mime === 'image/jpeg') {
    // JPEG엔 투명이 없다 — 검게 되지 않게 흰 바탕
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, mime, 0.9));
  if (!blob || blob.type !== mime) throw new Error(`이 브라우저는 그림을 ${mime}로 못 바꿔요`);
  return blob;
}

export const mb = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(1)}MB`;
export const kb = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.round(bytes / 1024)}KB` : mb(bytes));
