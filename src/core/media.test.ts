import { describe, expect, it } from 'vitest';
import { fileRefName, imageSize, isFileRef, matchesExt, mediaKind, mediaName, videoSize } from './media.ts';

/** 7×5 그림 (PIL로 만든 것) */
const SAMPLES = {
  png: 'iVBORw0KGgoAAAANSUhEUgAAAAcAAAAFCAIAAAAG+GGPAAAAFElEQVR4nGM8wcXFgAGYMIWoIgoAYCIA5sHZx4oAAAAASUVORK5CYII=',
  gif: 'R0lGODdhBwAFAIEAAMgKCgAAAAAAAAAAACwAAAAABwAFAAAIDAABCBxIsKDBgwcDAgA7',
  jpg: '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDABALDA4MChAODQ4SERATGCgaGBYWGDEjJR0oOjM9PDkzODdASFxOQERXRTc4UG1RV19iZ2hnPk1xeXBkeFxlZ2P/2wBDARESEhgVGC8aGi9jQjhCY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2NjY2P/wAARCAAFAAcDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDAooorgPrT/9k=',
  webpLossy: 'UklGRjgAAABXRUJQVlA4ICwAAACQAQCdASoHAAUAAsBMJaACdLoAA5gA/u+ax9CjZRKpf/SbP+Js/4mz45gAAA==',
  webpLossless: 'UklGRh4AAABXRUJQVlA4TBEAAAAvBgABAAdQhSJXof+BiOh/AAA=',
  webpAlpha:
    'UklGRlwAAABXRUJQVlA4WAoAAAAQAAAABgAABAAAQUxQSAoAAAABB1DAiAhERP8DVlA4ICwAAACQAQCdASoHAAUAAsBMJaACdLoAA5gA/u+ax9CjZRKpf/SbP+Js/4mz45gAAA==',
};
const bytes = (b64: string) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));

describe('미디어 규칙', () => {
  it('그림 크기를 머리에서 읽는다 (PNG · GIF · JPEG · WebP 세 갈래)', () => {
    for (const [kind, b64] of Object.entries(SAMPLES)) {
      expect(imageSize(bytes(b64)), kind).toEqual({ width: 7, height: 5 });
    }
    expect(imageSize(new TextEncoder().encode('%PDF-1.4 이건 그림이 아님……………………'))).toBeUndefined();
  });

  it('mp4 화면 크기 — moov › trak › tkhd, 소리 트랙(0×0)은 건너뛰고 돌린 영상은 가로세로 바꿈', () => {
    const box = (type: string, ...parts: Uint8Array[]) => {
      const body = parts.reduce((n, p) => n + p.length, 0);
      const out = new Uint8Array(8 + body);
      new DataView(out.buffer).setUint32(0, 8 + body);
      out.set(new TextEncoder().encode(type), 4);
      parts.reduce((at, p) => (out.set(p, at), at + p.length), 8);
      return out;
    };
    /** tkhd 판 0: 판·표시 4 + 20 + 예약 8 + 층·묶음·소리·예약 8 + 행렬 36 + 폭 4 + 높이 4 */
    const tkhd = (w: number, h: number, turned = false) => {
      const b = new Uint8Array(84);
      const v = new DataView(b.buffer);
      v.setInt32(40, turned ? 0 : 0x10000);
      v.setInt32(44, turned ? 0x10000 : 0);
      v.setUint32(76, w * 65536);
      v.setUint32(80, h * 65536);
      return box('tkhd', b);
    };
    const mp4 = (...tracks: Uint8Array[]) =>
      Uint8Array.from([
        ...box('ftyp', new TextEncoder().encode('isom')),
        ...box('mdat', new Uint8Array(16)),
        ...box('moov', ...tracks.map((t) => box('trak', t))),
      ]);
    expect(videoSize(mp4(tkhd(0, 0), tkhd(624, 1280)))).toEqual({ width: 624, height: 1280 });
    expect(videoSize(mp4(tkhd(1280, 720, true)))).toEqual({ width: 720, height: 1280 });
    expect(videoSize(mp4(tkhd(0, 0)))).toBeUndefined();
    expect(videoSize(bytes(SAMPLES.png))).toBeUndefined();
  });

  it('확장자와 내용이 맞나', () => {
    expect(matchesExt(bytes(SAMPLES.png), 'png')).toBe(true);
    expect(matchesExt(bytes(SAMPLES.png), 'webp')).toBe(false);
    expect(matchesExt(bytes(SAMPLES.webpLossy), 'webp')).toBe(true);
    expect(matchesExt(new TextEncoder().encode('%PDF-1.7'), 'pdf')).toBe(true);
    expect(matchesExt(Uint8Array.from([0, 0, 0, 32, 102, 116, 121, 112]), 'mp4')).toBe(true);
  });

  it('올린 파일 이름 → 저장 이름 (한글은 빠지고, 남는 게 없으면 종류 이름)', () => {
    expect(mediaName('Rec_2022-12-21 16-23-19.mp4', 'mp4')).toBe('rec-2022-12-21-16-23-19.mp4');
    expect(mediaName('마법의소라고동_최종발표.pdf', 'pdf')).toBe('slides.pdf');
    expect(mediaName('image.png', 'webp')).toBe('image.webp');
    expect(mediaName('김초퍼_KIOSK.mov', 'mp4')).toBe('kiosk.mp4');
    expect(mediaName('', 'webp')).toBe('image.webp');
  });

  it('파일 이름 참조와 주소를 가른다', () => {
    expect(isFileRef('arch.webp')).toBe(true);
    expect(isFileRef('./arch.webp')).toBe(true);
    expect(fileRefName(' ./arch.webp ')).toBe('arch.webp');
    for (const ref of ['https://a.b/c.png', 'mailto:x@y.z', '/untitled/a', '#왜', '?q']) expect(isFileRef(ref), ref).toBe(false);
    expect(mediaKind('a.webp')).toBe('image');
    expect(mediaKind('a.mp4')).toBe('video');
    expect(mediaKind('a.exe')).toBeUndefined();
  });
});
