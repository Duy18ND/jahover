import { browser } from 'wxt/browser';
import { createDictionaryLoader, type DictionarySource, type DictionaryStatus } from '../core/db/import.ts';
import { createDb } from '../core/db/schema.ts';
import { createGrammarHandlers } from '../core/grammar/requests.ts';
import { createMessageRouter } from '../core/router.ts';
import type { Settings } from '../core/settings.ts';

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
  // Khóa storage.local ở TRUSTED_CONTEXTS để content script không bao giờ đọc được khóa API (FR-23, NFR-06).
  void browser.storage.local.setAccessLevel?.({ accessLevel: 'TRUSTED_CONTEXTS' }).catch(() => {});

  const db = createDb();
  let router: ReturnType<typeof createMessageRouter>;

  // Gọi API của extension sau mỗi lô cũng giữ Service Worker không bị tắt vì rảnh.
  const ensureDictionary = createDictionaryLoader(db, source, (status) => {
    router?.setDictionaryReady(status.state === 'ready');
    return browser.storage.local.set({ dictionaryStatus: status });
  });

  const grammar = createGrammarHandlers({
    openPanel: (windowId) => browser.sidePanel.open({ windowId }),
    store: browser.storage.session,
  });

  router = createMessageRouter({
    runtimeId: browser.runtime.id,
    db,
    ensureDictionary,
    getSettings: async () => {
      const { settings } = await browser.storage.local.get('settings');
      return settings as Partial<Settings> | undefined;
    },
    getDictionaryStatus: async () => {
      const { dictionaryStatus } = await browser.storage.local.get('dictionaryStatus');
      return (dictionaryStatus as DictionaryStatus | undefined) ?? null;
    },
    ...grammar,
  });

  // Có listener thì Chrome mới đánh thức SW khi mở trình duyệt hoặc cài/cập nhật.
  browser.runtime.onStartup.addListener(() => void ensureDictionary());
  browser.runtime.onInstalled.addListener(() => void ensureDictionary());

  browser.runtime.onMessage.addListener((message, sender, sendResponse) => {
    const reply = router.handle(message, sender);
    if (!reply) return;
    void reply.then(sendResponse);
    return true;
  });

  // Mỗi lần SW thức dậy: nạp tiếp nếu lần trước bị ngắt.
  void ensureDictionary();
});
