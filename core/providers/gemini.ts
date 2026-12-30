import { errorFromResponse, readJson, send } from './http.ts';
import { ProviderError, type AIProvider, type CompletionRequest, type CompletionResult, type ProviderDeps } from './types.ts';

interface GeminiResponse {
  modelVersion?: string;
  candidates?: { finishReason?: string; content?: { parts?: { text?: string; thought?: boolean }[] } }[];
  promptFeedback?: { blockReason?: string };
}

/**
 * Chuỗi model Gemini dự phòng khi model chính bị hết quota ngày (429), quá tải (503) hoặc ngừng hỗ trợ (404).
 * Ưu tiên `gemini-flash-lite-latest` ngay sau model chính để tốc độ phản hồi cực nhanh (~1s) và hạn mức ngày cao.
 */
export const GEMINI_FALLBACK_MODELS = [
  'gemini-flash-latest',
  'gemini-flash-lite-latest',
  'gemini-3-flash-preview',
  'gemini-2.5-flash-lite',
] as const;

/** Nhớ tạm model vừa bị 429/404 trong phiên chạy thật để câu kế tiếp bỏ qua ngay trong 0 ms không phải chờ lỗi lặp lại. */
const COOLDOWN_MS_429 = 5 * 60_000;
const COOLDOWN_MS_404 = 30 * 60_000;
const liveModelCooldownUntil = new Map<string, number>();

/** Các model Gemini 2.5 / 3 hỗ trợ tắt `thinkingBudget` để giảm độ trễ từ ~5–8s xuống còn ~1–1.5s khi xuất JSON. */
const SUPPORTS_ZERO_THINKING_RE = /^gemini-(?:2\.5-flash|3-flash|3\.1-flash|flash-latest|flash-lite-latest)/i;

function shouldTryNextModel(status: number, errorCode: string): boolean {
  if (errorCode === 'NO_API_KEY' || errorCode === 'ABORTED') return false;
  return status === 429 || status === 503 || status === 404;
}

/**
 * Gemini generateContent (SRS 7.2). Key chỉ đi qua header `x-goog-api-key`, không bao giờ nằm trong URL.
 * Tối ưu tốc độ: tắt thinking token ẩn khi xuất JSON theo schema và nhớ cooldown khi một model hết quota 429.
 */
export function createGeminiProvider(
  config: { apiKey?: string; model: string; fallbackModels?: readonly string[] },
  deps: ProviderDeps = {},
): AIProvider {
  const isLiveFetch = !deps.fetch;
  const request = deps.fetch ?? fetch;
  const primaryModel = config.model.trim();
  const allCandidates = Array.from(
    new Set([primaryModel, ...(config.fallbackModels ?? GEMINI_FALLBACK_MODELS)].map((m) => m.trim()).filter(Boolean)),
  );

  return {
    id: 'gemini',
    async complete({ system, user, schema, signal }: CompletionRequest): Promise<CompletionResult> {
      const apiKey = config.apiKey?.trim();
      if (!apiKey) throw new ProviderError('NO_API_KEY', 'Chưa nhập khóa API Gemini. Mở Cài đặt để thêm khóa.');

      const now = Date.now();
      const orderedCandidates = isLiveFetch
        ? [
            ...allCandidates.filter((m) => (liveModelCooldownUntil.get(m) ?? 0) <= now),
            ...allCandidates.filter((m) => (liveModelCooldownUntil.get(m) ?? 0) > now),
          ]
        : allCandidates;

      let firstError: ProviderError | null = null;

      for (let i = 0; i < orderedCandidates.length; i++) {
        const candidateModel = orderedCandidates[i]!;
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(candidateModel)}:generateContent`;
        const useFastThinkingOff = Boolean(schema && SUPPORTS_ZERO_THINKING_RE.test(candidateModel));

        const buildBody = (withZeroThinking: boolean) => {
          const generationConfig = schema
            ? {
                responseMimeType: 'application/json',
                responseSchema: schema,
                ...(withZeroThinking ? { thinkingConfig: { thinkingBudget: 0 } } : {}),
              }
            : undefined;
          return JSON.stringify({
            systemInstruction: { parts: [{ text: system }] },
            contents: [{ role: 'user', parts: [{ text: user }] }],
            ...(generationConfig && { generationConfig }),
          });
        };

        let response = await send('Gemini', request, url, {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
          body: buildBody(useFastThinkingOff),
          signal,
        });

        // Nếu một model preview không nhận tham số thinkingConfig (HTTP 400 nhưng không phải lỗi API key), tự gọi lại không kèm thinkingConfig.
        if (!response.ok && response.status === 400 && useFastThinkingOff) {
          const probeErr = await errorFromResponse('Gemini', response, signal);
          if (probeErr.errorCode !== 'NO_API_KEY') {
            response = await send('Gemini', request, url, {
              method: 'POST',
              headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
              body: buildBody(false),
              signal,
            });
          }
        }

        if (!response.ok) {
          const err = await errorFromResponse('Gemini', response, signal);
          firstError ??= err;
          if (isLiveFetch) {
            if (response.status === 429) liveModelCooldownUntil.set(candidateModel, Date.now() + COOLDOWN_MS_429);
            else if (response.status === 404) liveModelCooldownUntil.set(candidateModel, Date.now() + COOLDOWN_MS_404);
          }
          if (i < orderedCandidates.length - 1 && shouldTryNextModel(response.status, err.errorCode)) {
            continue;
          }
          throw firstError;
        }

        if (isLiveFetch) {
          liveModelCooldownUntil.delete(candidateModel);
        }

        const data = (await readJson('Gemini', response, signal)) as GeminiResponse;
        const candidate = data.candidates?.[0];
        const text = candidate?.content?.parts
          ?.filter((part) => !part.thought)
          .map((part) => part.text ?? '')
          .join('');
        if (!text || (candidate?.finishReason && candidate.finishReason !== 'STOP')) {
          throw new ProviderError('BAD_AI_OUTPUT', 'Gemini không trả kết quả hoàn chỉnh (bị cắt hoặc bị chặn).');
        }
        return { text, model: data.modelVersion ?? candidateModel };
      }

      throw firstError ?? new ProviderError('NETWORK', 'Không gọi được Gemini lúc này.');
    },
  };
}
