# untitled

프로젝트들의 因緣을 그린 포트폴리오 허브 (이름 미정)

```bash
pnpm install
pnpm dev          # 화면  http://localhost:5173/untitled/
pnpm editor       # 노드·緣 에디터  /untitled/editor  (개발 서버에서만)
pnpm build        # dist/ — content/에 오류가 있으면 멈춤
pnpm test && pnpm typecheck
```

### 다른 기기(Tailscale)에서 열기

`.env.local`(git에 안 올라감)에 `DEV_TAILSCALE=1`을 적으면 개발 서버가 모든 네트워크에서 듣되, **이 기기와 Tailscale 주소만** 들인다 (에디터가 파일을 쓰니까 나머지는 403).
다른 기기에서는 `http://<이 기기의 Tailscale IP>:5173/untitled/` (`tailscale ip -4`).

## 어디에 쓰나

| | |
|---|---|
| `content/graph.json` | 노드 · 기간 · 링크 · 緣 — 에디터로 |
| `content/text/<ko\|en>/<id>.md` | 제목 · 한 줄 소개 · 緣 메모(`took`) · 본문 — 에디터나 아무 편집기로 |

노드 id는 주소(`/untitled/<id>`)가 되므로 정하면 바꾸지 않는다.

## 이름이 정해지면

- `src/core/model.ts` `SITE_NAME` — 화면에 보이는 이름
- `vite.config.ts` `base` — 배포 경로 (GitHub Pages면 repo 이름)
- `package.json` `name`, `editor` 스크립트 경로
