import { errorFromResponse, readJson, send } from './http.ts';
import {
  ProviderError,
  type AIProvider,
  type CompletionRequest,
  type CompletionResult,
  type ProviderDeps,
  type ProviderId,
} from './types.ts';

interface ChatResponse {
  model?: string;
  choices?: { finish_reason?: string; message?: { content?: string | null } }[];
}

export const DEFAULT_BASE_URLS: Record<Exclude<ProviderId, 'gemini'>, string> = {
  groq: 'https://api.groq.com/openai/v1',
  openrouter: 'https://openrouter.ai/api/v1',
  ollama: 'http://localhost:11434/v1',
};

const LABELS: Record<Exclude<ProviderId, 'gemini'>, string> = {
  groq: 'Groq',
  openrouter: 'OpenRouter',
  ollama: 'Ollama',
};

/** POST {baseUrl}/chat/completions cho Groq, OpenRouter, Ollama (SRS 7.2). */
export function createOpenAICompatProvider(
  config: { id: Exclude<ProviderId, 'gemini'>; model: string; apiKey?: string; baseUrl?: string },
  deps: ProviderDeps = {},
): AIProvider {
  const request = deps.fetch ?? fetch;
  const label = LABELS[config.id];
  // Chỉ Ollama được đổi địa chỉ: key của Groq, OpenRouter không bao giờ đi nơi khác.
  const customUrl = config.id === 'ollama' ? config.baseUrl?.trim() : undefined;
  const baseUrl = (customUrl || DEFAULT_BASE_URLS[config.id]).replace(/\/+$/, '');

  return {
    id: config.id,
    async complete({ system, user, schema, signal }: CompletionRequest): Promise<CompletionResult> {
      // Ollama không cần key nên cũng không gửi key; hai nguồn còn lại bắt buộc.
      const apiKey = config.id === 'ollama' ? undefined : config.apiKey?.trim();
      if (config.id !== 'ollama' && !apiKey) {
        throw new ProviderError('NO_API_KEY', `Chưa nhập khóa API ${label}. Mở Cài đặt để thêm khóa.`);
      }

      const response = await send(label, request, `${baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          ...(apiKey && { authorization: `Bearer ${apiKey}` }),
        },
        body: JSON.stringify({
          model: config.model,
          stream: false,
          messages: [
            // Nhúng lược đồ vào lời nhắc: không phải endpoint nào cũng hỗ trợ response_format theo schema.
            { role: 'system', content: schema ? `${system}\n\nChỉ trả về JSON hợp lệ theo lược đồ:\n${JSON.stringify(schema)}` : system },
            { role: 'user', content: user },
          ],
          ...(schema && { response_format: { type: 'json_object' } }),
        }),
        signal,
      });

      if (!response.ok) throw await errorFromResponse(label, response, signal);
      const data = (await readJson(label, response, signal)) as ChatResponse;
      const choice = data.choices?.[0];
      const text = choice?.message?.content ?? '';
      if (!text || choice?.finish_reason === 'length') {
        throw new ProviderError('BAD_AI_OUTPUT', `${label} không trả kết quả hoàn chỉnh (rỗng hoặc bị cắt).`);
      }
      return { text, model: data.model ?? config.model };
    },
  };
}
