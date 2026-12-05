import notion from './stack-icons/notion.svg?raw';

/**
 * 링크 주소 → 어디로 가는 링크인가 (12-05). 버튼 이름만으론 목적지를 모를 때 이름 앞에 그곳 로고를 단다
 * (Dev Log = 노션일 수도 블로그일 수도). GitHub처럼 버튼 이름이 곧 목적지면 여기 안 넣는다.
 * 새 곳은 한 줄 + stack-icons/에 단색 svg (README 참고)
 */
export type LinkSite = { name: string; svg: string };

const SITES: readonly (LinkSite & { hosts: readonly string[] })[] = [{ name: 'Notion', hosts: ['notion.so', 'notion.site', 'notion.com'], svg: notion }];

export function linkSite(url: string): LinkSite | undefined {
  let host: string;
  try {
    host = new URL(url).hostname;
  } catch {
    return undefined; // 미디어 파일 이름 (slides.pdf 등)
  }
  return SITES.find((s) => s.hosts.some((h) => host === h || host.endsWith(`.${h}`)));
}
