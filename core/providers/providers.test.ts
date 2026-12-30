import { describe, expect, it, vi } from 'vitest';
import { createAIProvider, createAITranslationProvider, ProviderError, type ProviderConfig } from './index.ts';

const SECRET = 'sk-test-SECRET-123';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

const geminiOk = (text = '{"ok":true}') =>
  json({ modelVersion: 'gemini-x', candidates: [{ finishReason: 'STOP', content: { parts: [{ text }] } }] });
const chatOk = (content = '{"ok":true}') =>
  json({ model: 'm-x', choices: [{ finish_reason: 'stop', message: { content } }] });

async function codeOf(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof ProviderError) return error.errorCode;
    throw error;
  }
  return 'NO_ERROR';
}

const req = { system: 'sys', user: 'usr' };
const configs: ProviderConfig[] = [
  { provider: 'gemini', model: 'gemini-flash', apiKey: SECRET },
  { provider: 'groq', model: 'qwen', apiKey: SECRET },
  { provider: 'openrouter', model: 'qwen', apiKey: SECRET },
  { provider: 'ollama', model: 'qwen2.5:7b' },
];

describe('Gemini provider', () => {
  it('gửi key qua header, không đặt trong URL, kèm lược đồ JSON', async () => {
    const fetchMock = vi.fn(async () => geminiOk());
    const ai = createAIProvider(configs[0]!, { fetch: fetchMock as never });
    const out = await ai.complete({ ...req, schema: { type: 'object' } });

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).not.toContain(SECRET);
    expect(url).toContain('generativelanguage.googleapis.com');
    expect((init.headers as Record<string, string>)['x-goog-api-key']).toBe(SECRET);
    expect(JSON.parse(init.body as string).generationConfig).toEqual({
      responseMimeType: 'application/json',
      responseSchema: { type: 'object' },
    });
    expect(out).toEqual({ text: '{"ok":true}', model: 'gemini-x' });
  });

  it('thiếu key thì báo NO_API_KEY mà không gọi mạng', async () => {
    const fetchMock = vi.fn();
    const ai = createAIProvider({ provider: 'gemini', model: 'm', apiKey: '  ' }, { fetch: fetchMock as never });
    expect(await codeOf(ai.complete(req))).toBe('NO_API_KEY');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('phản hồi bị cắt hoặc bị chặn là BAD_AI_OUTPUT', async () => {
    const cut = vi.fn(async () =>
      json({ candidates: [{ finishReason: 'MAX_TOKENS', content: { parts: [{ text: '{"a"' }] } }] }),
    );
    expect(await codeOf(createAIProvider(configs[0]!, { fetch: cut as never }).complete(req))).toBe('BAD_AI_OUTPUT');
    const blocked = vi.fn(async () => json({ promptFeedback: { blockReason: 'SAFETY' } }));
    expect(await codeOf(createAIProvider(configs[0]!, { fetch: blocked as never }).complete(req))).toBe('BAD_AI_OUTPUT');
  });

  it('tự động chuyển sang model Gemini dự phòng khi model chính bị 429, 503 hoặc 404', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(json({ error: { code: 429, status: 'RESOURCE_EXHAUSTED', message: 'Quota exceeded' } }, 429))
      .mockResolvedValueOnce(json({ error: { code: 503, message: 'Overloaded' } }, 503))
      .mockResolvedValueOnce(
        json({
          modelVersion: 'gemini-flash-lite-latest',
          candidates: [{ finishReason: 'STOP', content: { parts: [{ text: 'OK' }] } }],
        }),
      );
    const ai = createAIProvider({ provider: 'gemini', model: 'gemini-flash-latest', apiKey: SECRET }, { fetch: fetchMock as never });
    const out = await ai.complete(req);
    expect(out).toEqual({ text: 'OK', model: 'gemini-flash-lite-latest' });
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('HTTP 400 kèm API_KEY_INVALID báo đúng NO_API_KEY ngay lập tức và không thử model dự phòng, không lộ key', async () => {
    const fetchMock = vi.fn(async () =>
      json(
        {
          error: {
            code: 400,
            message: `API key not valid: ${SECRET}`,
            status: 'INVALID_ARGUMENT',
            details: [{ reason: 'API_KEY_INVALID' }],
          },
        },
        400,
      ),
    );
    const ai = createAIProvider({ provider: 'gemini', model: 'gemini-flash-latest', apiKey: SECRET }, { fetch: fetchMock as never });
    const err = await ai.complete(req).catch((e: Error) => e);
    expect(err).toBeInstanceOf(ProviderError);
    expect((err as ProviderError).errorCode).toBe('NO_API_KEY');
    expect((err as Error).message).not.toContain(SECRET);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('tắt thinkingBudget=0 trên model Gemini Flash 2.5/3/latest khi xuất JSON schema để phản hồi nhanh, tự thử lại nếu model preview trả HTTP 400', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(json({ error: { code: 400, message: 'Unknown name thinkingConfig' } }, 400))
      .mockResolvedValueOnce(geminiOk('{"fast":true}'));
    const ai = createAIProvider(
      { provider: 'gemini', model: 'gemini-flash-latest', apiKey: SECRET },
      { fetch: fetchMock as never },
    );
    const out = await ai.complete({ ...req, schema: { type: 'object' } });
    expect(out.text).toBe('{"fast":true}');
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const firstBody = JSON.parse((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body as string);
    const secondBody = JSON.parse((fetchMock.mock.calls[1] as unknown as [string, RequestInit])[1].body as string);
    expect(firstBody.generationConfig.thinkingConfig).toEqual({ thinkingBudget: 0 });
    expect(secondBody.generationConfig.thinkingConfig).toBeUndefined();
  });
});

describe('Nhóm tương thích OpenAI', () => {
  it('Groq/OpenRouter gửi Bearer key tới đúng địa chỉ mặc định', async () => {
    for (const [config, host] of [
      [configs[1]!, 'api.groq.com'],
      [configs[2]!, 'openrouter.ai'],
    ] as const) {
      const fetchMock = vi.fn(async () => chatOk());
      await createAIProvider(config, { fetch: fetchMock as never }).complete({ ...req, schema: { type: 'object' } });
      const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
      expect(url).toBe(`https://${host}/${host === 'api.groq.com' ? 'openai/v1' : 'api/v1'}/chat/completions`);
      expect(url).not.toContain(SECRET);
      expect((init.headers as Record<string, string>).authorization).toBe(`Bearer ${SECRET}`);
      expect(JSON.parse(init.body as string).response_format).toEqual({ type: 'json_object' });
    }
  });

  it('Ollama không cần key và dùng endpoint tùy chỉnh, bỏ dấu / cuối', async () => {
    const fetchMock = vi.fn(async () => chatOk('xin chào'));
    const ai = createAIProvider({ ...configs[3]!, baseUrl: 'http://127.0.0.1:11434/v1/' }, { fetch: fetchMock as never });
    expect((await ai.complete(req)).text).toBe('xin chào');
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('http://127.0.0.1:11434/v1/chat/completions');
    expect((init.headers as Record<string, string>).authorization).toBeUndefined();
  });

  it('không gửi key tới Ollama, và key Groq chỉ tới đúng máy chủ Groq dù cấu hình còn endpoint cũ', async () => {
    const fetchMock = vi.fn(async () => chatOk());
    const deps = { fetch: fetchMock as never };
    await createAIProvider({ ...configs[3]!, apiKey: SECRET, baseUrl: 'https://other.example/v1' }, deps).complete(req);
    await createAIProvider({ ...configs[1]!, baseUrl: 'https://other.example/v1' }, deps).complete(req);
    const calls = fetchMock.mock.calls as unknown as [string, RequestInit][];
    expect(JSON.stringify(calls[0])).not.toContain(SECRET);
    expect(new URL(calls[1]![0]).host).toBe('api.groq.com');
  });

  it('Groq và OpenRouter thiếu key thì NO_API_KEY', async () => {
    for (const provider of ['groq', 'openrouter'] as const) {
      const ai = createAIProvider({ provider, model: 'm' }, { fetch: vi.fn() as never });
      expect(await codeOf(ai.complete(req))).toBe('NO_API_KEY');
    }
  });

  it('nội dung rỗng hoặc bị cắt (length) là BAD_AI_OUTPUT', async () => {
    const empty = vi.fn(async () => chatOk(''));
    expect(await codeOf(createAIProvider(configs[3]!, { fetch: empty as never }).complete(req))).toBe('BAD_AI_OUTPUT');
    const cut = vi.fn(async () => json({ choices: [{ finish_reason: 'length', message: { content: 'abc' } }] }));
    expect(await codeOf(createAIProvider(configs[3]!, { fetch: cut as never }).complete(req))).toBe('BAD_AI_OUTPUT');
  });
});

describe.each(configs)('Mã lỗi chung — $provider', (config) => {
  const run = (impl: () => Promise<Response>) =>
    createAIProvider(config, { fetch: vi.fn(impl) as never }).complete(req);

  it.each([
    [401, 'NO_API_KEY'],
    [403, 'NO_API_KEY'],
    [429, 'RATE_LIMITED'],
    [500, 'NETWORK'],
    [503, 'NETWORK'],
    [404, 'NETWORK'],
  ])('HTTP %i → %s', async (status, code) => {
    expect(await codeOf(run(async () => json({ error: { message: SECRET } }, status)))).toBe(code);
  });

  it('mất mạng → NETWORK, không lộ key trong thông báo', async () => {
    const promise = run(async () => {
      throw new TypeError(`Failed to fetch ${SECRET}`);
    });
    await expect(promise).rejects.toMatchObject({ errorCode: 'NETWORK' });
    await promise.catch((error: Error) => expect(error.message).not.toContain(SECRET));
  });

  it('bị hủy → ABORTED', async () => {
    const controller = new AbortController();
    controller.abort();
    const fetchMock = vi.fn(async () => {
      throw new DOMException('aborted', 'AbortError');
    });
    const ai = createAIProvider(config, { fetch: fetchMock as never });
    expect(await codeOf(ai.complete({ ...req, signal: controller.signal }))).toBe('ABORTED');
  });

  it('thân phản hồi không phải JSON → BAD_AI_OUTPUT', async () => {
    expect(await codeOf(run(async () => new Response('<html>', { status: 200 })))).toBe('BAD_AI_OUTPUT');
  });

  it('thông báo lỗi HTTP không chứa nội dung phản hồi thô', async () => {
    const err = await run(async () => json({ error: { message: SECRET } }, 401)).catch((e: Error) => e);
    expect((err as Error).message).not.toContain(SECRET);
  });
});

describe('createAITranslationProvider', () => {
  it('dịch ja → vi, cắt khoảng trắng và ghi nguồn kèm tên model', async () => {
    const fetchMock = vi.fn(async () => geminiOk('  Xin chào  '));
    const translator = createAITranslationProvider(createAIProvider(configs[0]!, { fetch: fetchMock as never }));
    expect(await translator.translate('こんにちは')).toEqual({ text: 'Xin chào', source: 'AI · gemini-x' });
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(init.body as string).contents[0].parts[0].text).toBe('こんにちは');
  });
});
