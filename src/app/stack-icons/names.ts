/**
 * 기술 이름 → 아이콘 파일 (`stack-icons/<파일>.svg`). 대소문자는 안 가린다. 여기 없으면 첫 글자 칸.
 * 새 기술은 graph.json에 적은 이름 그대로 한 줄 + svg 파일 하나 (README 참고).
 */
export const STACK_ICON_FILES: Record<string, string> = {
  AWS: 'aws',
  React: 'react',
  'React Native': 'react',
  Python: 'python',
  MySQL: 'mysql',
  'Node.js': 'nodedotjs',
  TypeScript: 'typescript',
  JavaScript: 'javascript',
  Arduino: 'arduino',
  Express: 'express',
  Figma: 'figma',
  MongoDB: 'mongodb',
  'Socket.IO': 'socketdotio',
  'Tailwind CSS': 'tailwindcss',
  'Android (Java)': 'android',
  'C++': 'cplusplus',
  'Claude Code': 'claudecode',
  CSS: 'css',
  Expo: 'expo',
  Firebase: 'firebase',
  Flask: 'flask',
  'framer-motion': 'motion',
  'GitHub Actions': 'githubactions',
  HTML: 'html5',
  Java: 'java',
  Linux: 'linux',
  'OpenAI API': 'openai',
  OpenRefine: 'openrefine',
  PHP: 'php',
  Selenium: 'selenium',
  'Vercel Serverless': 'vercel',
  WebSocket: 'websocket',
  '토스 앱인토스': 'toss',
};

/** 아이콘 없이 첫 글자 칸으로 두기로 한 기술 (README '없음'). graph.json에 쓴 기술은 위 표나 여기 중 한 곳에 있어야 한다 (names.test.ts) */
export const STACK_NO_ICON: readonly string[] = [];

/**
 * 파일 → 브랜드 색 (hover 때만 칠한다, 평소엔 글자색 하나). simple-icons 데이터의 hex 그대로,
 * 거기 없는 것: java·motion(devicon) · aws·openai(Boxicons) · toss(Arcticons) · websocket(SVG Logos) · openrefine(공식 로고)는 각 브랜드 색.
 * 흰 바탕에서 안 보일 만큼 옅은 색(Motion · Linux 노랑)은 한 톤 진하게.
 */
export const STACK_ICON_COLORS: Record<string, string> = {
  android: '#3DDC84',
  arduino: '#00878F',
  aws: '#FF9900',
  claudecode: '#D97757',
  cplusplus: '#00599C',
  css: '#663399',
  expo: '#1C2024',
  express: '#0A0A0A',
  figma: '#F24E1E',
  firebase: '#DD2C00',
  flask: '#3BABC3',
  githubactions: '#2088FF',
  html5: '#E34F26',
  java: '#E76F00',
  javascript: '#F7DF1E',
  linux: '#D6A81F',
  mongodb: '#47A248',
  motion: '#D4C800',
  mysql: '#4479A1',
  nodedotjs: '#5FA04E',
  openai: '#000000',
  openrefine: '#00A0FF',
  php: '#777BB4',
  python: '#3776AB',
  react: '#61DAFB',
  selenium: '#43B02A',
  socketdotio: '#010101',
  tailwindcss: '#06B6D4',
  toss: '#0064FF',
  typescript: '#3178C6',
  vercel: '#000000',
  websocket: '#231F20',
};
