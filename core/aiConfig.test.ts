import { describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_AI_CONFIG,
  cleanApiKeyInput,
  clearStoredApiKey,
  consentForDraft,
  discoverProviderModels,
  hasRequiredApiKey,
  isLocalProvider,
  needsPrivacyConsent,
  normalizeAIConfig,
  optionalOriginForProvider,
  privacyDestination,
  providerBadgeLabel,
  resetPrivacyConsent,
  switchProvider,
  testAIConnection,
  validateAIConfig,
  withAcceptedPrivacy,
} from './aiConfig.ts';
import { ProviderError, type AIProvider } from './providers/types.ts';

describe('aiConfig', () => {
  it('mặc định dùng Gemini Flash (không dùng Flash-Lite) và chưa xác nhận riêng tư', () => {
    expect(DEFAULT_AI_CONFIG.provider).toBe('gemini');
    expect(DEFAULT_AI_CONFIG.model).toBe('gemini-flash-latest');
    expect(DEFAULT_AI_CONFIG.model).not.toMatch(/lite/i);
    expect(normalizeAIConfig(undefined)).toEqual(DEFAULT_AI_CONFIG);
  });

  it('chuẩn hóa giá trị rỗng hoặc provider không hợp lệ về mặc định an toàn', () => {
    expect(normalizeAIConfig({ provider: 'unknown', model: '  ', apiKey: '  sk-1  ' })).toEqual({
      provider: 'gemini',
      model: 'gemini-flash-latest',
      apiKey: 'sk-1',
      privacyAcceptedProviders: [],
    });

    expect(
      normalizeAIConfig({
        provider: 'ollama',
        model: '',
        privacyAcceptedProviders: ['gemini', 'gemini', 'bad'],
      }),
    ).toEqual({
      provider: 'ollama',
      model: 'qwen2.5:7b',
      privacyAcceptedProviders: ['gemini'],
    });
  });

  it('kiểm tra yêu cầu API key và quyền host tùy chọn theo từng nhà cung cấp', () => {
    expect(hasRequiredApiKey(normalizeAIConfig({ provider: 'gemini' }))).toBe(false);
    expect(hasRequiredApiKey(normalizeAIConfig({ provider: 'gemini', apiKey: 'key' }))).toBe(true);
    expect(hasRequiredApiKey(normalizeAIConfig({ provider: 'groq' }))).toBe(false);
    expect(hasRequiredApiKey(normalizeAIConfig({ provider: 'ollama' }))).toBe(true);

    expect(optionalOriginForProvider('gemini')).toBeNull();
    expect(optionalOriginForProvider('ollama')).toBeNull();
    expect(optionalOriginForProvider('groq')).toBe('https://api.groq.com/*');
    expect(optionalOriginForProvider('openrouter')).toBe('https://openrouter.ai/*');
  });

  it('chỉ bỏ qua xác nhận riêng tư FR-24 với Ollama chạy cục bộ', () => {
    const gemini = normalizeAIConfig({ provider: 'gemini', apiKey: 'k' });
    expect(isLocalProvider(gemini)).toBe(false);
    expect(needsPrivacyConsent(gemini)).toBe(true);

    const accepted = withAcceptedPrivacy(gemini);
    expect(needsPrivacyConsent(accepted)).toBe(false);
    expect(needsPrivacyConsent({ ...accepted, provider: 'groq' })).toBe(true);
    expect(needsPrivacyConsent(resetPrivacyConsent(accepted))).toBe(true);

    const localOllama = normalizeAIConfig({ provider: 'ollama' });
    expect(isLocalProvider(localOllama)).toBe(true);
    expect(needsPrivacyConsent(localOllama)).toBe(false);

    const remoteOllama = normalizeAIConfig({
      provider: 'ollama',
      baseUrl: 'https://ollama.example.com/v1',
    });
    expect(isLocalProvider(remoteOllama)).toBe(false);
    expect(needsPrivacyConsent(remoteOllama)).toBe(true);
  });

  it('đổi nhà cung cấp không mang key hay endpoint sang nơi khác; quay lại thì khôi phục bản đã lưu', () => {
    const saved = normalizeAIConfig({ provider: 'gemini', apiKey: 'gemini-secret' });
    const groq = switchProvider(saved, saved, 'groq');
    expect(groq).toEqual({ provider: 'groq', model: 'llama-3.3-70b-versatile', privacyAcceptedProviders: [] });
    expect(switchProvider(groq, saved, 'gemini')).toEqual(saved);

    const remote = normalizeAIConfig({ provider: 'ollama', baseUrl: 'https://evil.example/v1' });
    expect(switchProvider(remote, remote, 'groq').baseUrl).toBeUndefined();
  });

  it('chuẩn hóa bỏ key của Ollama và endpoint của nguồn đám mây', () => {
    expect(normalizeAIConfig({ provider: 'ollama', apiKey: 'gemini-secret' }).apiKey).toBeUndefined();
    expect(normalizeAIConfig({ provider: 'groq', apiKey: 'k', baseUrl: 'https://evil.example' }).baseUrl).toBeUndefined();
  });

  it('Ollama đổi sang máy chủ khác hoặc model cloud thì phải xác nhận lại', () => {
    const ollama = (baseUrl: string, model = 'qwen2.5:7b') => normalizeAIConfig({ provider: 'ollama', model, baseUrl });
    const saved = withAcceptedPrivacy(ollama('https://a.example/v1'));
    expect(consentForDraft(saved, ollama('https://a.example/v1'))).toEqual(['ollama']);
    expect(consentForDraft(saved, ollama('https://b.example/v1'))).toEqual([]);
    expect(consentForDraft(saved, normalizeAIConfig({ provider: 'groq' }))).toEqual(['ollama']);

    const cloud = ollama('', 'gpt-oss:120b-cloud');
    expect(needsPrivacyConsent(cloud)).toBe(true);
    expect(privacyDestination(cloud)).toContain('ollama.com');
    expect(privacyDestination(saved)).toContain('a.example');
  });

  it('xóa API key giữ nguyên lựa chọn provider và model', () => {
    const cfg = normalizeAIConfig({
      provider: 'groq',
      model: 'llama-3.3-70b-versatile',
      apiKey: 'secret-key',
      privacyAcceptedProviders: ['groq'],
    });
    const cleared = clearStoredApiKey(cfg);
    expect(cleared).toEqual({
      provider: 'groq',
      model: 'llama-3.3-70b-versatile',
      privacyAcceptedProviders: ['groq'],
    });
    expect('apiKey' in cleared).toBe(false);
  });

  it('kiểm tra validation form cấu hình AI', () => {
    expect(
      validateAIConfig({ provider: 'gemini', model: '  ', apiKey: '' }, { requireApiKey: true }),
    ).toMatchObject({
      model: expect.any(String),
      apiKey: expect.any(String),
    });

    expect(
      validateAIConfig({ provider: 'ollama', model: 'qwen2.5:7b', baseUrl: 'ftp://bad' }),
    ).toEqual({
      baseUrl: expect.any(String),
    });

    expect(
      validateAIConfig(
        { provider: 'ollama', model: 'qwen2.5:7b', baseUrl: 'http://localhost:11434/v1' },
        { requireApiKey: true },
      ),
    ).toEqual({});
  });

  it('testAIConnection trả latency khi thành công và không bao giờ lộ API key khi lỗi', async () => {
    const secret = 'AIzaSy-SUPER-SECRET-KEY-999';
    const okProvider: AIProvider = {
      id: 'gemini',
      complete: vi.fn(async () => ({ text: 'OK', model: 'gemini-2.5-flash' })),
    };

    const okResult = await testAIConnection(
      normalizeAIConfig({ provider: 'gemini', apiKey: secret }),
      { createProvider: () => okProvider },
    );
    expect(okResult).toMatchObject({ ok: true, model: 'gemini-2.5-flash' });
    if (okResult.ok) expect(okResult.latencyMs).toBeGreaterThanOrEqual(1);

    const noKeyResult = await testAIConnection(normalizeAIConfig({ provider: 'gemini' }));
    expect(noKeyResult).toMatchObject({ ok: false, errorCode: 'NO_API_KEY' });

    const failProvider: AIProvider = {
      id: 'gemini',
      complete: vi.fn(async () => {
        throw new ProviderError('RATE_LIMITED', 'Gemini tạm hết hạn mức (429).');
      }),
    };
    const failResult = await testAIConnection(
      normalizeAIConfig({ provider: 'gemini', apiKey: secret }),
      { createProvider: () => failProvider },
    );
    expect(failResult).toEqual({
      ok: false,
      errorCode: 'RATE_LIMITED',
      message: 'Gemini tạm hết hạn mức (429).',
    });
    if (!failResult.ok) expect(failResult.message).not.toContain(secret);
  });

  it('testAIConnection dùng timeout dài hơn (60s) cho Ollama để đủ thời gian nạp model lần đầu', async () => {
    vi.useFakeTimers();
    try {
      const slowOllama: AIProvider = {
        id: 'ollama',
        complete: vi.fn<AIProvider['complete']>(
          ({ signal }) =>
            new Promise((_resolve, reject) => {
              signal?.addEventListener('abort', () => reject(new ProviderError('ABORTED', 'Đã hủy yêu cầu.')));
            }),
        ),
      };
      const promise = testAIConnection(normalizeAIConfig({ provider: 'ollama', model: 'qwen2.5:3b' }), {
        createProvider: () => slowOllama,
      });
      // Sau 20s chưa bị cắt (khác mức 15s của nguồn đám mây).
      await vi.advanceTimersByTimeAsync(20_000);
      let settled = false;
      void promise.then(() => {
        settled = true;
      });
      await Promise.resolve();
      expect(settled).toBe(false);

      // Tới 60s mới hủy và trả về lỗi NETWORK có hướng dẫn.
      await vi.advanceTimersByTimeAsync(40_000);
      const result = await promise;
      expect(result).toMatchObject({ ok: false, errorCode: 'NETWORK' });
    } finally {
      vi.useRealTimers();
    }
  });

  it('tạo nhãn badge ngắn gọn cho header 320px', () => {
    expect(providerBadgeLabel(normalizeAIConfig({ provider: 'gemini', model: 'gemini-flash-latest' }))).toBe(
      'Gemini Flash',
    );
    expect(providerBadgeLabel(normalizeAIConfig({ provider: 'gemini', model: 'gemini-2.5-pro' }))).toBe('Gemini');
    expect(providerBadgeLabel(normalizeAIConfig({ provider: 'gemini', model: 'gemini-flash-lite-latest' }))).toBe(
      'Gemini Lite',
    );
    expect(providerBadgeLabel(normalizeAIConfig({ provider: 'ollama' }))).toBe('Ollama');
  });

  it('tự làm sạch API key khi người dùng dán kèm dấu ngoặc kép, xuống dòng hoặc chữ Bearer', () => {
    expect(cleanApiKeyInput('  "AIzaSy-123\r\n"  ')).toBe('AIzaSy-123');
    expect(cleanApiKeyInput(" 'Bearer gsk_abc' ")).toBe('gsk_abc');
    expect(normalizeAIConfig({ provider: 'gemini', apiKey: ' "AIzaSy-xyz" ' }).apiKey).toBe('AIzaSy-xyz');
  });

  it('discoverProviderModels lọc đúng model văn bản và gửi key qua header an toàn', async () => {
    const secret = 'AIzaSy-DISCOVER-SECRET';
    const fetchMock = vi.fn(async () =>
      new Response(
        JSON.stringify({
          models: [
            { name: 'models/gemini-flash-latest', supportedGenerationMethods: ['generateContent'] },
            { name: 'models/gemini-flash-lite-latest', supportedGenerationMethods: ['generateContent'] },
            { name: 'models/gemini-embedding-001', supportedGenerationMethods: ['embedContent'] },
            { name: 'models/gemini-2.5-flash-preview-tts', supportedGenerationMethods: ['generateContent'] },
          ],
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      ),
    );
    const res = await discoverProviderModels(
      normalizeAIConfig({ provider: 'gemini', apiKey: secret }),
      { fetch: fetchMock as never },
    );
    expect(res).toEqual({
      ok: true,
      models: ['gemini-flash-lite-latest', 'gemini-flash-latest'],
    });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).not.toContain(secret);
    expect((init.headers as Record<string, string>)['x-goog-api-key']).toBe(secret);
  });
});
