import { browser } from 'wxt/browser';
import { createDictionaryLoader, type DictionarySource } from '../core/db/import.ts';
import { createDb } from '../core/db/schema.ts';
import { settingsForHost, type Settings } from '../core/settings.ts';

async function readBundled<T>(file: string): Promise<T> {
  const response = await fetch(browser.runtime.getURL(`/data/${file}` as '/data/meta.json'));
  if (!response.ok) throw new Error(`Không đọc được data/${file}. Chạy "npm run data" rồi build lại.`);
  return (await response.json()) as T;
}

const source: DictionarySource = {
  meta: () => readBundled('meta.json'),
  chunk: (file) => readBundled(file),
};

export default defineBackground(() => {
  const db = createDb();
  // Gọi API của extension sau mỗi lô cũng giữ Service Worker không bị tắt vì rảnh.
  const ensureDictionary = createDictionaryLoader(db, source, (status) =>
    browser.storage.local.set({ dictionaryStatus: status }),
  );

  // Có listener thì Chrome mới đánh thức SW khi mở trình duyệt hoặc cài/cập nhật.
  browser.runtime.onStartup.addListener(() => void ensureDictionary());
  browser.runtime.onInstalled.addListener(() => void ensureDictionary());
  // Định tuyến các thông điệp còn lại: T016.
  browser.runtime.onMessage.addListener((message: { type?: unknown; host?: unknown } | null, sender, sendResponse) => {
    if (sender.id !== browser.runtime.id) return;
    if (message?.type === 'DICT_ENSURE') void ensureDictionary();
    if (message?.type === 'SETTINGS_GET' && typeof message.host === 'string') {
      const { host } = message;
      void browser.storage.local.get('settings').then(({ settings }) =>
        sendResponse({ success: true, data: settingsForHost(settings as Partial<Settings> | undefined, host), message: '' }),
      );
      return true;
    }
  });

  // Mỗi lần SW thức dậy: nạp tiếp nếu lần trước bị ngắt.
  void ensureDictionary();
});
