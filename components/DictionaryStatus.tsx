import { useEffect, useState } from 'react';
import { browser } from 'wxt/browser';
import type { DictionaryStatus as Status } from '../core/db/import.ts';

export function DictionaryStatus() {
  const [status, setStatus] = useState<Status>();

  useEffect(() => {
    const onChanged = (changes: Record<string, { newValue?: unknown }>) => {
      if (changes.dictionaryStatus) setStatus(changes.dictionaryStatus.newValue as Status);
    };
    browser.storage.local.onChanged.addListener(onChanged);
    void browser.storage.local.get('dictionaryStatus').then((stored) => setStatus(stored.dictionaryStatus as Status));
    // Đánh thức SW để nạp tiếp nếu đang dở.
    void browser.runtime.sendMessage({ type: 'DICT_ENSURE' });
    return () => browser.storage.local.onChanged.removeListener(onChanged);
  }, []);

  if (!status) return null;
  if (status.state === 'error') return <p role="alert" className="mt-4 text-sm text-seal">Lỗi nạp từ điển: {status.message}</p>;
  if (status.state === 'ready') return <p role="status" className="mt-4 text-sm text-ink-secondary">Từ điển đã sẵn sàng.</p>;
  return (
    <div role="status" className="mt-4 max-w-sm text-sm text-ink-secondary">
      <label htmlFor="dictionary-progress">
        Đang nạp từ điển… <span className="tabular-nums">{Math.round((status.done / status.total) * 100)}%</span>
      </label>
      <progress id="dictionary-progress" className="mt-1 block w-full accent-accent" value={status.done} max={status.total} />
    </div>
  );
}
