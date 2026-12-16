import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { DictionaryStatus } from '../../components/DictionaryStatus';
import { Placeholder } from '../../components/Placeholder';
import '../../assets/app.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Placeholder title="Cài đặt" task="T025">
      <DictionaryStatus />
    </Placeholder>
  </StrictMode>,
);
