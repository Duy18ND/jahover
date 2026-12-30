import { browser } from 'wxt/browser';
import {
  AI_CONFIG_STORAGE_KEY,
  hasRequiredApiKey,
  needsPrivacyConsent,
  normalizeAIConfig,
  privacyDestination,
  withAcceptedPrivacy,
} from '../core/aiConfig.ts';
import { createDictionaryLoader, type DictionarySource, type DictionaryStatus } from '../core/db/import.ts';
import { createDb } from '../core/db/schema.ts';
import { createGrammarAnalyzer } from '../core/grammar/analyze.ts';
import { grammarCacheKey, readGrammarCache } from '../core/grammar/cache.ts';
import { grammarPrompt, type GrammarResult } from '../core/grammar/prompt.ts';
import { createGrammarHandlers } from '../core/grammar/requests.ts';
import { ok, type MessageResponse, type SentenceAiStudyResult } from '../core/messages.ts';
import { createAIProvider, ProviderError } from '../core/providers/index.ts';
import { createMessageRouter } from '../core/router.ts';
import type { Settings } from '../core/settings.ts';

async function readBundled<T>(file: string): Promise<T> {
  const url = browser.runtime.getURL(`/data/${file}` as '/data/meta.json');
  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`Không đọc được data/${file}. Chạy "npm run data" rồi build lại.`);
      return (await response.json()) as T;
    } catch (error) {
      lastError = error;
      if (attempt < 2) await new Promise((resolve) => setTimeout(resolve, 250 * (attempt + 1)));
    }
  }
  throw lastError;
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

  // Gọi API của extension sau mỗi lô và giữ nhịp 20 giây để Service Worker không bị tắt khi đĩa bận.
  const loadDictionary = createDictionaryLoader(db, source, (status) => {
    router?.setDictionaryReady(status.state === 'ready');
    return browser.storage.local.set({ dictionaryStatus: status });
  });
  const ensureDictionary = () => {
    const keepAlive = setInterval(() => void browser.runtime.getPlatformInfo?.().catch(() => {}), 20_000);
    return loadDictionary().finally(() => clearInterval(keepAlive));
  };

  const grammar = createGrammarHandlers({
    openPanel: (windowId) => browser.sidePanel.open({ windowId }),
    store: browser.storage.session,
  });

  const inFlightAiStudy = new Map<string, Promise<MessageResponse<SentenceAiStudyResult>>>();

  const handleSentenceAiStudy = async (
    sentence: string,
    acceptConsent?: boolean,
  ): Promise<MessageResponse<SentenceAiStudyResult>> => {
    const stored = await browser.storage.local.get(AI_CONFIG_STORAGE_KEY);
    let config = normalizeAIConfig(stored[AI_CONFIG_STORAGE_KEY]);

    if (acceptConsent && hasRequiredApiKey(config) && needsPrivacyConsent(config)) {
      config = withAcceptedPrivacy(config);
      await browser.storage.local.set({ [AI_CONFIG_STORAGE_KEY]: config });
    }

    const hash = await grammarCacheKey(sentence, config.model, grammarPrompt.version);
    const cachedHit = await readGrammarCache(db, hash).catch(() => null);
    if (cachedHit) {
      return ok({
        status: 'ok',
        result: cachedHit.result as GrammarResult,
        sourceLabel: 'Theo ngữ cảnh bài đọc',
        cached: true,
      });
    }

    if (!hasRequiredApiKey(config)) {
      return ok({ status: 'no_key' });
    }
    if (needsPrivacyConsent(config)) {
      return ok({ status: 'needs_consent', destination: privacyDestination(config) });
    }

    const existing = inFlightAiStudy.get(hash);
    if (existing) return existing;

    const job = (async (): Promise<MessageResponse<SentenceAiStudyResult>> => {
      try {
        const provider = createAIProvider(config);
        const analyze = createGrammarAnalyzer({
          db,
          provider,
          model: config.model,
          prompt: grammarPrompt,
        });
        const outcome = await analyze(sentence, AbortSignal.timeout(45_000));
        if (outcome.kind === 'structured') {
          return ok({
            status: 'ok',
            result: outcome.result,
            sourceLabel: 'Theo ngữ cảnh bài đọc',
            cached: outcome.cached,
          });
        }
        return ok({
          status: 'error',
          errorCode: 'BAD_AI_OUTPUT',
          message: 'AI không trả kết quả đúng cấu trúc.',
        });
      } catch (error) {
        if (error instanceof ProviderError) {
          return ok({
            status: 'error',
            errorCode: error.errorCode,
            message: error.message,
          });
        }
        return ok({
          status: 'error',
          errorCode: 'NETWORK',
          message: 'Không kết nối được tới dịch vụ AI.',
        });
      } finally {
        inFlightAiStudy.delete(hash);
      }
    })();

    inFlightAiStudy.set(hash, job);
    return job;
  };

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
    onSentenceAiStudy: handleSentenceAiStudy,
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
