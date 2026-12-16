import type { ErrorCode } from '../messages.ts';

/** Yêu cầu hoàn thành văn bản một lượt; `schema` là JSON Schema khi cần đầu ra có cấu trúc. */
export interface CompletionRequest {
  system: string;
  user: string;
  schema?: Record<string, unknown>;
  signal?: AbortSignal;
}

export interface CompletionResult {
  text: string;
  model: string;
}

/** Giao diện chung cho mọi nguồn AI (Gemini, Groq, OpenRouter, Ollama). FR-13, FR-18. */
export interface AIProvider {
  readonly id: ProviderId;
  complete(request: CompletionRequest): Promise<CompletionResult>;
}

export type ProviderId = 'gemini' | 'groq' | 'openrouter' | 'ollama';

export interface ProviderConfig {
  provider: ProviderId;
  model: string;
  /** Ollama không cần key. */
  apiKey?: string;
  /** Chỉ dùng cho nhóm tương thích OpenAI; bỏ trống thì dùng địa chỉ mặc định. */
  baseUrl?: string;
}

export interface ProviderDeps {
  fetch?: typeof fetch;
}

/** Lỗi có mã chuẩn của SRS Chương 7; `message` an toàn để hiện cho người dùng, không chứa key. */
export class ProviderError extends Error {
  readonly errorCode: ErrorCode;
  constructor(errorCode: ErrorCode, message: string) {
    super(message);
    this.name = 'ProviderError';
    this.errorCode = errorCode;
  }
}

export interface TranslationProvider {
  /** Dịch ja → vi. Không bao giờ tự chạy khi người dùng chưa yêu cầu (FR-13). */
  translate(text: string, signal?: AbortSignal): Promise<{ text: string; source: string }>;
}
