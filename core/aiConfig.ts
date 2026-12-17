import type { ErrorCode } from './messages.ts';
import { createAIProvider } from './providers/index.ts';
import { ProviderError, type AIProvider, type ProviderConfig, type ProviderId } from './providers/types.ts';

/**
 * Khóa lưu trong `chrome.storage.local` cho cấu hình AI (dùng chung giữa T023 và T025).
 * Tách riêng khỏi `settings` để `SETTINGS_GET` không bao giờ chạm tới khóa API (NFR-06, FR-23).
 */
export const AI_CONFIG_STORAGE_KEY = 'aiConfig';

export const PROVIDER_IDS = ['gemini', 'groq', 'openrouter', 'ollama'] as const satisfies readonly ProviderId[];

/** Model mặc định theo từng nhà cung cấp; Gemini dùng alias Flash mới nhất (không dùng Flash-Lite). */
export const DEFAULT_AI_MODELS: Record<ProviderId, string> = {
  gemini: 'gemini-flash-latest',
  groq: 'llama-3.3-70b-versatile',
  openrouter: 'google/gemini-2.5-flash',
  ollama: 'qwen2.5:7b',
};

export const PROVIDER_LABELS: Record<ProviderId, string> = {
  gemini: 'Google Gemini API',
  groq: 'Groq',
  openrouter: 'OpenRouter',
  ollama: 'Ollama (Cục bộ)',
};

/** Quyền host tùy chọn chỉ xin khi người dùng chọn Groq hoặc OpenRouter (wxt.config.ts, SRS 5.5). */
export const OPTIONAL_PROVIDER_ORIGINS: Partial<Record<ProviderId, string>> = {
  groq: 'https://api.groq.com/*',
  openrouter: 'https://openrouter.ai/*',
};

export interface AIConfig extends ProviderConfig {
  /** Các nhà cung cấp đám mây mà người dùng đã xác nhận gửi câu lần đầu (FR-24). */
  privacyAcceptedProviders: ProviderId[];
}

export const DEFAULT_AI_CONFIG: AIConfig = {
  provider: 'gemini',
  model: DEFAULT_AI_MODELS.gemini,
  privacyAcceptedProviders: [],
};

function isProviderId(value: unknown): value is ProviderId {
  return typeof value === 'string' && (PROVIDER_IDS as readonly string[]).includes(value);
}

/** Chuẩn hóa dữ liệu đọc từ storage, luôn ra cấu hình hợp lệ với giá trị mặc định an toàn. */
export function normalizeAIConfig(raw: unknown): AIConfig {
  const input = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};
  const provider: ProviderId = isProviderId(input.provider) ? input.provider : DEFAULT_AI_CONFIG.provider;
  const rawModel = typeof input.model === 'string' ? input.model.trim() : '';
  const model = rawModel || DEFAULT_AI_MODELS[provider];
  // Ollama không dùng key; nguồn đám mây không dùng endpoint riêng. Bỏ phần thừa để key không đi nhầm nơi.
  const isOllama = provider === 'ollama';
  const apiKey = !isOllama && typeof input.apiKey === 'string' ? input.apiKey.trim() : undefined;
  const baseUrl = isOllama && typeof input.baseUrl === 'string' ? input.baseUrl.trim() : undefined;
  const accepted = Array.isArray(input.privacyAcceptedProviders)
    ? Array.from(new Set(input.privacyAcceptedProviders.filter(isProviderId)))
    : [];

  return {
    provider,
    model,
    ...(apiKey ? { apiKey } : {}),
    ...(baseUrl ? { baseUrl } : {}),
    privacyAcceptedProviders: accepted,
  };
}

/** Ollama chạy trên máy nên không cần API key; các nguồn đám mây bắt buộc có key. */
export function hasRequiredApiKey(config: AIConfig): boolean {
  return config.provider === 'ollama' || Boolean(config.apiKey?.trim());
}

/**
 * Đổi nhà cung cấp trong form Cài đặt. Key và endpoint thuộc về nhà cung cấp cũ nên phải bỏ,
 * nếu không key Gemini sẽ bị gửi sang Groq. Quay lại nguồn đang lưu thì lấy lại đúng cấu hình đã lưu.
 */
export function switchProvider(draft: AIConfig, saved: AIConfig, provider: ProviderId): AIConfig {
  if (provider === draft.provider) return draft;
  if (provider === saved.provider) return saved;
  const model = draft.model.trim();
  const keepModel = model !== '' && model !== DEFAULT_AI_MODELS[draft.provider];
  return {
    provider,
    model: keepModel ? draft.model : DEFAULT_AI_MODELS[provider],
    privacyAcceptedProviders: draft.privacyAcceptedProviders,
  };
}

/** Model `...-cloud` của Ollama chạy trên máy chủ ollama.com dù gọi qua localhost. */
const isOllamaCloudModel = (model: string) => /[:-]cloud$/i.test(model.trim());

/** Chỉ coi là cục bộ khi dùng Ollama ở địa chỉ loopback (localhost / 127.0.0.1 / ::1). */
export function isLocalProvider(config: AIConfig): boolean {
  if (config.provider !== 'ollama' || isOllamaCloudModel(config.model)) return false;
  if (!config.baseUrl?.trim()) return true;
  try {
    const { hostname } = new URL(config.baseUrl.trim());
    return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]' || hostname === '::1';
  } catch {
    return false;
  }
}

/** Cần hiện thẻ xác nhận quyền riêng tư FR-24 trước lần gửi đầu tiên tới nhà cung cấp ngoài máy. */
export function needsPrivacyConsent(config: AIConfig): boolean {
  if (isLocalProvider(config)) return false;
  return !config.privacyAcceptedProviders.includes(config.provider);
}

/** Nơi thật sự nhận câu của người dùng, hiện trên thẻ xác nhận FR-24. */
export function privacyDestination(config: AIConfig): string {
  if (config.provider !== 'ollama' || isLocalProvider(config)) return PROVIDER_LABELS[config.provider];
  if (isOllamaCloudModel(config.model)) return 'Ollama Cloud (ollama.com)';
  try {
    return `máy chủ Ollama ${new URL(config.baseUrl ?? '').host}`;
  } catch {
    return 'máy chủ Ollama ngoài máy';
  }
}

/** Xác nhận cho Ollama chỉ đúng với nơi nhận đã xác nhận: đổi nơi nhận thì phải hỏi lại (FR-24). */
export function consentForDraft(saved: AIConfig, draft: AIConfig): ProviderId[] {
  const accepted = saved.privacyAcceptedProviders;
  if (draft.provider !== 'ollama') return accepted;
  const unchanged = saved.provider === 'ollama' && privacyDestination(saved) === privacyDestination(draft);
  return unchanged ? accepted : accepted.filter((id) => id !== 'ollama');
}

export function withAcceptedPrivacy(config: AIConfig): AIConfig {
  if (config.privacyAcceptedProviders.includes(config.provider)) return config;
  return {
    ...config,
    privacyAcceptedProviders: [...config.privacyAcceptedProviders, config.provider],
  };
}

/** Gỡ khóa API khỏi cấu hình nhưng vẫn giữ lựa chọn nhà cung cấp và model (FR-25). */
export function clearStoredApiKey(config: AIConfig): AIConfig {
  const { apiKey: _removed, ...rest } = config;
  return { ...rest };
}

/** Đặt lại xác nhận quyền riêng tư FR-24 để Side Panel hỏi lại ở lần gửi tới. */
export function resetPrivacyConsent(config: AIConfig): AIConfig {
  return { ...config, privacyAcceptedProviders: [] };
}

/** Trả mẫu origin cần xin quyền tùy chọn (nếu có) cho nhà cung cấp. */
export function optionalOriginForProvider(provider: ProviderId): string | null {
  return OPTIONAL_PROVIDER_ORIGINS[provider] ?? null;
}

export interface AIConfigValidationErrors {
  model?: string;
  apiKey?: string;
  baseUrl?: string;
}

function isValidHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

/** Kiểm tra dữ liệu form cấu hình AI trước khi lưu hoặc kiểm tra kết nối (FR-23). */
export function validateAIConfig(
  config: Pick<AIConfig, 'provider' | 'model' | 'apiKey' | 'baseUrl'>,
  options: { requireApiKey?: boolean } = {},
): AIConfigValidationErrors {
  const errors: AIConfigValidationErrors = {};
  if (!config.model.trim()) {
    errors.model = 'Tên model không được để trống.';
  }
  if (options.requireApiKey && config.provider !== 'ollama' && !config.apiKey?.trim()) {
    errors.apiKey = `Hãy nhập khóa API ${PROVIDER_LABELS[config.provider]} trước khi kiểm tra kết nối.`;
  }
  if (config.provider === 'ollama' && config.baseUrl?.trim() && !isValidHttpUrl(config.baseUrl.trim())) {
    errors.baseUrl = 'Địa chỉ endpoint phải bắt đầu bằng http:// hoặc https://.';
  }
  return errors;
}

export type ConnectionTestResult =
  | { ok: true; model: string; latencyMs: number }
  | { ok: false; errorCode: ErrorCode; message: string };

export interface ConnectionTestDeps {
  createProvider?: (config: ProviderConfig) => AIProvider;
  timeoutMs?: number;
}

const DEFAULT_CONNECTION_TIMEOUT_MS = 15_000;
/** Ollama cục bộ cần thời gian nạp model lần đầu từ đĩa vào RAM/VRAM (cold load). */
const OLLAMA_CONNECTION_TIMEOUT_MS = 60_000;

/**
 * Gửi một yêu cầu rất ngắn tới nhà cung cấp AI đã chọn để kiểm tra key/model/CORS (FR-23).
 * Không bao giờ trả lại khóa API trong thông báo lỗi.
 */
export async function testAIConnection(
  config: AIConfig,
  deps: ConnectionTestDeps = {},
): Promise<ConnectionTestResult> {
  const errors = validateAIConfig(config, { requireApiKey: true });
  if (errors.apiKey) return { ok: false, errorCode: 'NO_API_KEY', message: errors.apiKey };
  if (errors.model) return { ok: false, errorCode: 'INVALID_INPUT', message: errors.model };
  if (errors.baseUrl) return { ok: false, errorCode: 'INVALID_INPUT', message: errors.baseUrl };

  const provider = (deps.createProvider ?? createAIProvider)(config);
  const controller = new AbortController();
  const defaultTimeout = config.provider === 'ollama' ? OLLAMA_CONNECTION_TIMEOUT_MS : DEFAULT_CONNECTION_TIMEOUT_MS;
  const timeoutMs = deps.timeoutMs ?? defaultTimeout;
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const startedAt = Date.now();

  try {
    const reply = await provider.complete({
      system: 'Trả lời ngắn gọn bằng đúng từ OK.',
      user: 'OK',
      signal: controller.signal,
    });
    return {
      ok: true,
      model: reply.model || config.model,
      latencyMs: Math.max(1, Date.now() - startedAt),
    };
  } catch (error) {
    if (error instanceof ProviderError) {
      if (error.errorCode === 'ABORTED') {
        return {
          ok: false,
          errorCode: 'NETWORK',
          message: 'Hết thời gian chờ phản hồi từ nguồn AI. Kiểm tra mạng hoặc trạng thái Ollama.',
        };
      }
      return { ok: false, errorCode: error.errorCode, message: error.message };
    }
    return {
      ok: false,
      errorCode: 'NETWORK',
      message: 'Không kết nối được tới dịch vụ AI. Kiểm tra khóa API, mạng hoặc cấu hình CORS.',
    };
  } finally {
    clearTimeout(timer);
  }
}

/** Nhãn ngắn cho badge nguồn AI trên header Side Panel (phù hợp bề rộng 320px). */
export function providerBadgeLabel(config: AIConfig, activeModel?: string): string {
  const model = (activeModel || config.model).trim();
  switch (config.provider) {
    case 'gemini':
      return /flash/i.test(model) ? 'Gemini Flash' : 'Gemini';
    case 'groq':
      return 'Groq';
    case 'openrouter':
      return 'OpenRouter';
    case 'ollama':
      return 'Ollama';
  }
}
