import { StrictMode, Suspense, lazy } from 'react';
import { createRoot } from 'react-dom/client';
import App from './app/App';
import './styles/index.css';

/**
 * 에디터는 개발 서버에서만 (<base>/editor).
 * 배포 빌드에선 DEV가 false로 박혀서 이 import()가 통째로 빠진다 → React Flow도 번들에 안 들어감.
 */
const Editor = import.meta.env.DEV ? lazy(() => import('./editor/EditorApp')) : null;
const isEditorPath = () =>
  window.location.pathname.replace(/\/$/, '') === `${import.meta.env.BASE_URL}editor`;

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {Editor && isEditorPath() ? (
      <Suspense fallback={null}>
        <Editor />
      </Suspense>
    ) : (
      <App />
    )}
  </StrictMode>,
);
