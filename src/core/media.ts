/**
 * 미디어 (그림 · PDF · 영상) — content/media/<id>/<파일>. 노드마다 폴더 하나.
 * 본문·링크에선 파일 이름만 쓴다: 본문 `![설명](arch.webp)` · `[제안 발표](proposal.pdf)`, 링크 `slides: slides.pdf`.
 * 주소는 빌드가 붙인다 (개발 서버 / 배포가 다르고, 사이트 이름이 바뀌어도 안 깨지게).
 * 화면 번들·에디터·플러그인이 같이 쓰므로 라이브러리를 import하지 않는다.
 */

export type MediaKind = 'image' | 'pdf' | 'video';

/** 확장자 → 종류 · MIME. 이 밖의 파일은 안 받는다 */
export const MEDIA_TYPES = {
  webp: { kind: 'image', mime: 'image/webp' },
  png: { kind: 'image', mime: 'image/png' },
  jpg: { kind: 'image', mime: 'image/jpeg' },
  gif: { kind: 'image', mime: 'image/gif' },
  pdf: { kind: 'pdf', mime: 'application/pdf' },
  mp4: { kind: 'video', mime: 'video/mp4' },
} as const satisfies Record<string, { kind: MediaKind; mime: string }>;
export type MediaExt = keyof typeof MEDIA_TYPES;

/** 파일 이름 = 주소의 일부. 소문자·숫자·하이픈 + 확장자 */
export const MEDIA_NAME_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*\.(?:webp|png|jpg|gif|pdf|mp4)$/;

/** 저장되는 파일의 크기 상한 (그림은 줄인 뒤, 영상은 서버가 줄인 뒤). git은 50MB부터 경고, 100MB는 거부 */
export const MEDIA_LIMITS: Record<MediaKind, number> = {
  image: 3 * 1024 * 1024,
  pdf: 30 * 1024 * 1024,
  video: 50 * 1024 * 1024,
};
/** 줄이기 전 원본 영상 상한 (서버가 받아서 줄인다) */
export const RAW_VIDEO_LIMIT = 500 * 1024 * 1024;

/** 에디터가 그림을 줄이는 크기. 크게 보기 본문 폭 ~690px × 화면 배율 2 */
export const IMAGE_MAX = { width: 1600, height: 2400 };
/** 서버가 영상을 줄이는 크기 (긴 변). 가로 영상이면 720p */
export const VIDEO_MAX_SIDE = 1280;
/** '선명하게' 올린 영상 (화면 녹화 — 글자가 읽혀야 함): 1080p까지는 해상도 그대로 */
export const SHARP_VIDEO_MAX_SIDE = 1920;

export type MediaInfo = {
  bytes: number;
  /** 고친 시각(ms) — 개발 서버 주소에 붙여서 교체하면 바로 다시 받게 */
  mtime: number;
  /** 그림·영상 */
  width?: number;
  height?: number;
};
/** 노드 id → 파일 이름 → 정보 */
export type MediaIndex = Record<string, Record<string, MediaInfo>>;

export const mediaExt = (name: string): MediaExt | undefined => {
  const ext = /\.([a-z0-9]+)$/.exec(name.toLowerCase())?.[1];
  return ext && ext in MEDIA_TYPES ? (ext as MediaExt) : undefined;
};
export const mediaKind = (name: string): MediaKind | undefined => {
  const ext = mediaExt(name);
  return ext && MEDIA_TYPES[ext].kind;
};

/** 본문·링크 값이 미디어 파일 이름인가 (주소·절대경로·#앵커가 아님). `./a.webp`도 받는다 */
/**
 * 대표 영상의 정지 그림 — 같은 폴더의 `<영상 이름>-poster.webp` (12-08).
 * 영상을 받기 전 · 저전력 모드(자동재생 막힘)에서 이 그림이 보인다. 있으면 빌드가 대표 영상과 같이 쓰는 파일로 센다
 */
export const posterName = (video: string): string => video.replace(/\.mp4$/, '-poster.webp');

export const isFileRef = (ref: string): boolean => !/^(?:[a-z][a-z0-9+.-]*:|\/|#|\?)/i.test(ref.trim());
export const fileRefName = (ref: string): string => ref.trim().replace(/^\.\//, '');

const DEFAULT_STEM: Record<MediaKind, string> = { image: 'image', pdf: 'slides', video: 'demo' };

/** 올린 파일 이름 → 저장할 이름. 한글 등은 빠지고, 남는 게 없으면 종류 이름 (겹치면 서버가 -2를 붙인다) */
export function mediaName(original: string, ext: MediaExt): string {
  const stem = original
    .replace(/\.[^.]*$/, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 40)
    .replace(/^-+|-+$/g, '');
  return `${stem || DEFAULT_STEM[MEDIA_TYPES[ext].kind]}.${ext}`;
}

/** 파일 앞부분이 확장자와 맞나 (이름만 .webp인 다른 파일을 막는다) */
export function matchesExt(b: Uint8Array, ext: MediaExt): boolean {
  const ascii = (i: number, n: number) => String.fromCharCode(...b.subarray(i, i + n));
  switch (ext) {
    case 'webp':
      return ascii(0, 4) === 'RIFF' && ascii(8, 4) === 'WEBP';
    case 'png':
      return b[0] === 0x89 && ascii(1, 3) === 'PNG';
    case 'jpg':
      return b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
    case 'gif':
      return ascii(0, 4) === 'GIF8';
    case 'pdf':
      return ascii(0, 5) === '%PDF-';
    case 'mp4':
      return ascii(4, 4) === 'ftyp';
  }
}

/** 그림 가로·세로를 파일 머리에서 읽는다 (PNG · GIF · WebP · JPEG). 화면에 크기를 미리 적어 두면 늦게 떠도 안 덜컥거린다 */
export function imageSize(b: Uint8Array): { width: number; height: number } | undefined {
  if (b.length < 30) return undefined;
  const ascii = (i: number, n: number) => String.fromCharCode(...b.subarray(i, i + n));
  const u16be = (i: number) => (b[i] << 8) | b[i + 1];
  const u32be = (i: number) => b[i] * 2 ** 24 + (b[i + 1] << 16) + (b[i + 2] << 8) + b[i + 3];
  const u16le = (i: number) => b[i] | (b[i + 1] << 8);
  const u24le = (i: number) => b[i] | (b[i + 1] << 8) | (b[i + 2] << 16);

  if (matchesExt(b, 'png')) return { width: u32be(16), height: u32be(20) };
  if (matchesExt(b, 'gif')) return { width: u16le(6), height: u16le(8) };
  if (matchesExt(b, 'webp')) {
    const chunk = ascii(12, 4);
    if (chunk === 'VP8 ') return { width: u16le(26) & 0x3fff, height: u16le(28) & 0x3fff };
    if (chunk === 'VP8L') {
      const v = b[21] | (b[22] << 8) | (b[23] << 16) | (b[24] << 24);
      return { width: (v & 0x3fff) + 1, height: ((v >>> 14) & 0x3fff) + 1 };
    }
    if (chunk === 'VP8X') return { width: u24le(24) + 1, height: u24le(27) + 1 };
    return undefined;
  }
  if (matchesExt(b, 'jpg')) {
    // 표식(FF xx)을 따라가다 SOFn(크기가 든 것)에서 멈춘다. C4·C8·CC는 SOF가 아님
    let i = 2;
    while (i + 8 < b.length) {
      if (b[i] !== 0xff) return undefined;
      const marker = b[i + 1];
      if (marker === 0xff) {
        i++;
        continue;
      }
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
        return { width: u16be(i + 7), height: u16be(i + 5) };
      }
      i += 2 + u16be(i + 2);
    }
  }
  return undefined;
}

/**
 * mp4 화면 크기 — moov › trak › tkhd에서 폭·높이가 0이 아닌 트랙 (소리 트랙은 0).
 * 90°·270° 돌려 보이는 영상(행렬 a = 0)이면 가로세로를 바꾼다. moov가 파일 끝에 있을 수 있어서 파일 전체를 받는다
 */
export function videoSize(b: Uint8Array): { width: number; height: number } | undefined {
  const view = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const tkhd = (at: number, end: number) => {
    const base = at + 4 + (b[at] === 1 ? 32 : 20); // 판·표시 4 + 시각·트랙 번호·길이 (판 1이면 64비트)
    if (base + 60 > end) return undefined;
    const width = Math.round(view.getUint32(base + 52) / 65536);
    const height = Math.round(view.getUint32(base + 56) / 65536);
    if (!width || !height) return undefined;
    const turned = view.getInt32(base + 16) === 0 && view.getInt32(base + 20) !== 0;
    return turned ? { width: height, height: width } : { width, height };
  };
  const walk = (start: number, end: number): { width: number; height: number } | undefined => {
    for (let at = start; at + 8 <= end; ) {
      let size = view.getUint32(at);
      let head = 8;
      if (size === 1) {
        if (at + 16 > end) return undefined;
        size = Number(view.getBigUint64(at + 8));
        head = 16;
      } else if (size === 0) size = end - at;
      if (size < head || at + size > end) return undefined;
      const type = String.fromCharCode(...b.subarray(at + 4, at + 8));
      const found = type === 'moov' || type === 'trak' ? walk(at + head, at + size) : type === 'tkhd' ? tkhd(at + head, at + size) : undefined;
      if (found) return found;
      at += size;
    }
    return undefined;
  };
  return matchesExt(b, 'mp4') ? walk(0, b.length) : undefined;
}
