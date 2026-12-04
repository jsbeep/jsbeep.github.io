# 기술 아이콘

단색 SVG. 화면에선 글자색(`currentColor`) 하나로 칠한다 (12-04 사용자: A안 — 흰 바탕 흑백 디자인 그대로).

- 출처: [simple-icons](https://simpleicons.org) 16.39 (CC0) — 대부분, 파일 이름 = simple-icons slug
- `java.svg`(java-plain) · `motion.svg`(motion-original): [devicon](https://devicon.dev) 2.18 (MIT) — simple-icons엔 Java 컵이 없고(오라클 요청으로 OpenJDK만), Framer는 다른 제품
- 없음 → 첫 글자 칸: OpenAI API(simple-icons에서 빠짐) · WebSocket(공식 로고 없음) · vis-network · 토스 앱인토스 · zustand(devicon 것은 57KB라 뺌)
- 로고는 각 회사의 상표다. 그 기술을 썼다는 표시로만 쓴다.

## 새 기술 넣기

1. simpleicons.org에서 SVG를 받아 `<slug>.svg`로 둔다
2. `<title>`과 `fill`을 지우고 `<svg>`에 `fill="currentColor"`만 남긴다 (`viewBox`는 그대로)
3. `names.ts`에 graph.json에 적은 이름 → 파일 이름 한 줄
