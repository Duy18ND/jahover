import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Placeholder } from '../../components/Placeholder';
import '../../assets/app.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Placeholder title="Side Panel ngữ pháp" task="T023" />
  </StrictMode>,
);
