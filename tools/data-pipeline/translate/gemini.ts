import type { Item } from './items.ts';
import { RESPONSE_SCHEMA, SYSTEM_PROMPT } from './prompt.ts';

/** Lỗi mà gọi lại ngay không giải quyết được: key sai, hết hạn mức ngày, sai tên model. */
export class FatalError extends Error {}

export interface Reply {
  model: string;
  rows: { key?: unknown; senses?: unknown }[];
}

const MAX_ATTEMPTS = 5;
/** Phải chờ lâu hơn mức này thì coi như hết hạn mức ngày. */
const MAX_WAIT_MS = 120_000;

interface GeminiResponse {
  modelVersion?: string;
  candidates?: { finishReason?: string; content?: { parts?: { text?: string; thought?: boolean }[] } }[];
  error?: { message?: string; details?: { retryDelay?: string; violations?: { quotaId?: string }[] }[] };
}

export function createGemini(options: {
  apiKey: string;
  model: string;
  fetch?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
}) {
  const { apiKey, model } = options;
  const request = options.fetch ?? fetch;
  const sleep = options.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

  return async function translate(items: Item[]): Promise<Reply> {
    const body = JSON.stringify({
      systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
      contents: [{ role: 'user', parts: [{ text: JSON.stringify(items) }] }],
      generationConfig: { responseMimeType: 'application/json', responseSchema: RESPONSE_SCHEMA },
    });

    let lastError = '';
    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
      let wait = 2_000 * 2 ** attempt;
      try {
        const response = await request(url, {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
          body,
          signal: AbortSignal.timeout(300_000),
        });
        const data = (await response.json()) as GeminiResponse;
        if (response.ok) {
          const candidate = data.candidates?.[0];
          const text = candidate?.content?.parts?.filter((part) => !part.thought).map((part) => part.text ?? '').join('');
          // Bị cắt hoặc bị chặn: trả rỗng để bên gọi chia lô nhỏ hơn.
          if (candidate?.finishReason !== 'STOP' || !text) return { model, rows: [] };
          const rows: unknown = JSON.parse(text);
          return { model: data.modelVersion ?? model, rows: Array.isArray(rows) ? rows : [] };
        }
        lastError = `Gemini trả ${response.status}: ${data.error?.message ?? ''}`;
        if (response.status < 500 && response.status !== 429) throw new FatalError(lastError);
        const details = data.error?.details ?? [];
        if (details.some((d) => d.violations?.some((v) => v.quotaId?.includes('PerDay')))) throw new FatalError(`Hết hạn mức ngày. ${lastError}`);
        const asked = Number.parseFloat(details.find((d) => d.retryDelay)?.retryDelay ?? '') * 1_000;
        if (asked > MAX_WAIT_MS) throw new FatalError(`Hết hạn mức. ${lastError}`);
        if (asked) wait = Math.max(wait, asked);
      } catch (error) {
        if (error instanceof FatalError) throw error;
        if (error instanceof SyntaxError) lastError = 'Gemini trả JSON hỏng';
        else lastError = error instanceof Error ? error.message : String(error);
      }
      if (attempt < MAX_ATTEMPTS - 1) await sleep(wait);
    }
    throw new FatalError(`Bỏ cuộc sau ${MAX_ATTEMPTS} lần thử. ${lastError}`);
  };
}
