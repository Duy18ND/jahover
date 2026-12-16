import { createGeminiProvider } from './gemini.ts';
import { createOpenAICompatProvider } from './openaiCompat.ts';
import type { AIProvider, ProviderConfig, ProviderDeps, TranslationProvider } from './types.ts';

export * from './types.ts';
export { DEFAULT_BASE_URLS } from './openaiCompat.ts';

export function createAIProvider(config: ProviderConfig, deps: ProviderDeps = {}): AIProvider {
  if (config.provider === 'gemini') return createGeminiProvider(config, deps);
  return createOpenAICompatProvider({ ...config, id: config.provider }, deps);
}

const TRANSLATE_SYSTEM =
  'Bạn là máy dịch Nhật–Việt. Dịch đoạn tiếng Nhật người dùng gửi sang tiếng Việt tự nhiên, ' +
  'giữ nguyên tên riêng. Chỉ trả về bản dịch, không giải thích, không thêm dấu ngoặc kép.';

/** Dịch ja → vi bằng nguồn AI đã cấu hình; chỉ chạy khi người dùng bấm (FR-13). */
export function createAITranslationProvider(ai: AIProvider): TranslationProvider {
  return {
    async translate(text, signal) {
      const result = await ai.complete({ system: TRANSLATE_SYSTEM, user: text, signal });
      return { text: result.text.trim(), source: `AI · ${result.model}` };
    },
  };
}
