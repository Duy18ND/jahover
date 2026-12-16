import { errorFromStatus, readJson, send } from './http.ts';
import { ProviderError, type AIProvider, type CompletionRequest, type CompletionResult, type ProviderDeps } from './types.ts';

interface GeminiResponse {
  modelVersion?: string;
  candidates?: { finishReason?: string; content?: { parts?: { text?: string; thought?: boolean }[] } }[];
  promptFeedback?: { blockReason?: string };
}

/**
 * Gemini generateContent (SRS 7.2). Key chỉ đi qua header `x-goog-api-key`, không bao giờ nằm trong URL.
 * Có `schema` thì yêu cầu đầu ra JSON theo lược đồ.
 */
export function createGeminiProvider(
  config: { apiKey?: string; model: string },
  deps: ProviderDeps = {},
): AIProvider {
  const request = deps.fetch ?? fetch;
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(config.model)}:generateContent`;

  return {
    id: 'gemini',
    async complete({ system, user, schema, signal }: CompletionRequest): Promise<CompletionResult> {
      const apiKey = config.apiKey?.trim();
      if (!apiKey) throw new ProviderError('NO_API_KEY', 'Chưa nhập khóa API Gemini. Mở Cài đặt để thêm khóa.');

      const generationConfig = schema
        ? { responseMimeType: 'application/json', responseSchema: schema }
        : undefined;
      const response = await send('Gemini', request, url, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: [{ role: 'user', parts: [{ text: user }] }],
          ...(generationConfig && { generationConfig }),
        }),
        signal,
      });

      if (!response.ok) throw errorFromStatus('Gemini', response.status);
      const data = (await readJson('Gemini', response, signal)) as GeminiResponse;
      const candidate = data.candidates?.[0];
      const text = candidate?.content?.parts
        ?.filter((part) => !part.thought)
        .map((part) => part.text ?? '')
        .join('');
      if (!text || (candidate?.finishReason && candidate.finishReason !== 'STOP')) {
        throw new ProviderError('BAD_AI_OUTPUT', 'Gemini không trả kết quả hoàn chỉnh (bị cắt hoặc bị chặn).');
      }
      return { text, model: data.modelVersion ?? config.model };
    },
  };
}
