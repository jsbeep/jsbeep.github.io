# 기술 아이콘

단색 SVG. 화면에선 글자색(`currentColor`) 하나로 칠한다 (12-04 사용자: A안 — 흰 바탕 흑백 디자인 그대로).

- 출처: [simple-icons](https://simpleicons.org) 16.39 (CC0) — 대부분, 파일 이름 = simple-icons slug
- `java.svg`(java-plain) · `motion.svg`(motion-original): [devicon](https://devicon.dev) 2.18 (MIT) — simple-icons엔 Java 컵이 없고(오라클 요청으로 OpenJDK만), Framer는 다른 제품
- `aws.svg`: [Boxicons](https://boxicons.com) `bxl-aws` (MIT) — simple-icons에선 아마존 요청으로 빠졌고 devicon 것은 받을 수 없어서
- `toss.svg`: [Arcticons](https://github.com/Arcticons-Team/Arcticons) `toss` (CC BY-SA 4.0, Donnnno) — 선 아이콘. 여백을 자르고(viewBox) 선을 3.5로 굵혀 다른 아이콘과 무게를 맞춤. 이 파일은 같은 CC BY-SA 4.0.
  simple-icons · devicon엔 없고, 토스 공식 SVG(static.toss.im)는 심볼이 PNG를 감싼 것이라 단색으로 못 씀
- 없음 → 첫 글자 칸: OpenAI API(simple-icons에서 빠짐) · WebSocket(공식 로고 없음) · vis-network · zustand(devicon 것은 57KB라 뺌)
- `notion.svg`: 기술이 아니라 **링크 목적지** 로고 (크게보기 버튼 앞, `app/linkSite.ts`). `names.ts`엔 안 넣는다 — 넣으면 기술 칩 후보에 뜬다
- 로고는 각 회사의 상표다. 그 기술을 썼다는 표시로만 쓴다.

## 새 기술 넣기

1. simpleicons.org에서 SVG를 받아 `<slug>.svg`로 둔다
2. `<title>`과 `fill`을 지우고 `<svg>`에 `fill="currentColor"`만 남긴다 (`viewBox`는 그대로)
3. `names.ts`에 graph.json에 적은 이름 → 파일 이름 한 줄, 브랜드 색(simple-icons의 hex) 한 줄

## 색

평소엔 글자색 하나. 감싼 요소에 `group/stack`이 있으면 거기 올렸을 때만 브랜드 색 (`STACK_ICON_COLORS`).
흰 바탕에서 안 보일 만큼 옅은 색은 한 톤 진하게 (Motion)
