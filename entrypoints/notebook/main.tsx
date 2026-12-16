import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { NotebookPage } from '../../components/NotebookPage';
import '../../assets/app.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <NotebookPage />
  </StrictMode>,
);
