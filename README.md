# untitled

프로젝트들의 인연을 그린 포트폴리오 허브 (이름 미정)

```bash
pnpm install
pnpm dev          # 화면  http://localhost:5173/untitled/
pnpm editor       # 노드·엣지 에디터  /untitled/editor  (개발 서버에서만)
pnpm build        # dist/ — content/에 오류가 있으면 멈춤
pnpm test && pnpm typecheck
```

### 다른 기기(Tailscale)에서 열기

`.env.local`(git에 안 올라감)에 `DEV_TAILSCALE=1`을 적으면 개발 서버가 모든 네트워크에서 듣되, **이 기기와 Tailscale 주소만** 들인다 (에디터가 파일을 쓰니까 나머지는 403).
다른 기기에서는 `http://<이 기기 이름>:5173/untitled/` (MagicDNS) 또는 `http://<이 기기의 Tailscale IP>:5173/untitled/` (`tailscale ip -4`).
허용하는 호스트 이름은 이 기기 이름과 `*.ts.net` (`vite.config.ts`).

## 어디에 쓰나

| | |
|---|---|
| `content/graph.json` | 노드 · 기간 · 링크 — 에디터로 |
| `content/text/<ko\|en>/<id>.md` | 제목 · 한 줄 소개 메모(`took`) · 본문 — 에디터나 아무 편집기로 |
| `content/media/<id>/` | 그림 · PDF · 영상 — 에디터 › 미디어로 올리기·교체 |

노드 id는 주소(`/untitled/<id>`)가 되므로 정하면 바꾸지 않는다.

### 미디어

- 본문·링크엔 **파일 이름만** 쓴다. 주소는 빌드가 붙인다.
  - 본문: `![설명](arch.webp)` · `[제안 발표](proposal.pdf)`
  - 링크: `slides: slides.pdf` · `video: demo.mp4` (`paper`·`slides`·`video`는 주소 대신 파일 이름도 받는다. 영상 파일은 크게 보기 안 재생기로)
- 에디터 본문 칸에 붙여넣기·끌어놓기하면 올리고 커서 자리에 `![](이름)`을 넣는다.
- 그림은 브라우저가 1600px 안 WebP로 줄이고, 영상은 개발 서버가 **ffmpeg**로 720p로 줄인다 (ffmpeg가 있어야 영상을 올릴 수 있다).
- 파일 이름은 소문자·숫자·하이픈 + `webp·png·jpg·gif·pdf·mp4`. 안 쓰는 파일은 경고만 하고 배포엔 안 들어간다.

## 이름이 정해지면

- `src/core/model.ts` `SITE_NAME` — 화면에 보이는 이름
- `vite.config.ts` `base` — 배포 경로 (GitHub Pages면 repo 이름)
- `package.json` `name`, `editor` 스크립트 경로
