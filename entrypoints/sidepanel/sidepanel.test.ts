import 'fake-indexeddb/auto';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { normalizeAIConfig, type AIConfig } from '../../core/aiConfig.ts';
import { createDb, type JahoverDb } from '../../core/db/schema.ts';
import type { GrammarResult } from '../../core/grammar/prompt.ts';
import { requestKey, type GrammarRequest } from '../../core/grammar/requests.ts';
import { ProviderError, type AIProvider, type CompletionRequest } from '../../core/providers/types.ts';
import { createSidePanelController, type SidePanelState } from './controller.ts';
import { SidePanelView, type SidePanelViewProps } from './SidePanelView.tsx';

const databases: JahoverDb[] = [];
const newDb = () => {
  const db = createDb(`sidepanel-${crypto.randomUUID()}`);
  databases.push(db);
  return db;
};

afterEach(async () => {
  await Promise.all(databases.splice(0).map((db) => db.delete()));
});

const SAMPLE_SENTENCE = '先生に褒められて、嬉しかったです。';
const SAMPLE_RESULT: GrammarResult = {
  natural: 'Được thầy cô khen nên tôi rất vui.',
  literal: '(Tôi) được giáo viên khen, và đã vui.',
  chunks: [
    { text: '先生に', reading: 'せんせいに', role: 'Bổ ngữ' },
    { text: '褒められて、', reading: 'ほめられて', role: 'Vị ngữ' },
    { text: '嬉しかったです。', reading: 'うれしかったです', role: 'Vị ngữ' },
  ],
  particles: [{ particle: 'に', function: 'chỉ người thực hiện hành động khen trong câu bị động' }],
  patterns: [
    {
      pattern: '～られる（受身）',
      jlpt: 'N4',
      meaning: 'được, bị (ai đó làm gì)',
      explanation: '褒める chuyển thành 褒められる.',
    },
  ],
  nuance: 'Câu lịch sự mức thông thường (です), mang sắc thái tích cực.',
};

function fakeStore() {
  const data: Record<string, unknown> = {};
  const listeners = new Set<(changes: Record<string, { newValue?: unknown }>) => void>();
  const emit = (changes: Record<string, { newValue?: unknown }>) =>
    listeners.forEach((listener) => listener(changes));

  return {
    data,
    async get(key: string) {
      return key in data ? { [key]: data[key] } : {};
    },
    async set(key: string, newValue: unknown) {
      data[key] = newValue;
      emit({ [key]: { newValue } });
    },
    async remove(key: string) {
      delete data[key];
      emit({ [key]: {} });
    },
    onChanged: {
      addListener: (listener: (changes: Record<string, { newValue?: unknown }>) => void) =>
        void listeners.add(listener),
      removeListener: (listener: (changes: Record<string, { newValue?: unknown }>) => void) =>
        void listeners.delete(listener),
    },
  };
}

const makeRequest = (sentence: string, requestId: string = crypto.randomUUID(), windowId = 1): GrammarRequest => ({
  requestId,
  sentence,
  windowId,
  createdAt: Date.now(),
});

function renderView(
  state: SidePanelState,
  overrides: Partial<Omit<SidePanelViewProps, 'state'>> = {},
): string {
  const props: SidePanelViewProps = {
    state,
    config: normalizeAIConfig({ provider: 'gemini', model: 'gemini-2.5-flash', apiKey: 'test-key' }),
    hasJaVoice: true,
    onSpeak: () => {},
    onAcceptPrivacy: () => {},
    onCancel: () => {},
    onRetry: () => {},
    onReanalyze: () => {},
    onDismissAborted: () => {},
    onOpenSettings: () => {},
    ...overrides,
  };
  return renderToStaticMarkup(createElement(SidePanelView, props));
}

describe('createSidePanelController', () => {
  it('chặn gửi lần đầu bằng thẻ xác nhận FR-24, đồng ý xong mới gọi AI và dùng cache ở lần sau', async () => {
    const db = newDb();
    const store = fakeStore();
    const states: SidePanelState[] = [];
    const savedConfigs: AIConfig[] = [];
    const complete = vi.fn(async (_: CompletionRequest) => ({
      text: JSON.stringify(SAMPLE_RESULT),
      model: 'gemini-2.5-flash',
    }));

    const controller = createSidePanelController({
      db,
      windowId: 1,
      store,
      initialConfig: normalizeAIConfig({ provider: 'gemini', apiKey: 'k' }),
      saveConfig: async (next) => {
        savedConfigs.push(next);
      },
      onState: (next) => states.push(next),
      createProvider: () => ({ id: 'gemini', complete }),
      page: new EventTarget(),
    });

    await store.set(requestKey(1), makeRequest(SAMPLE_SENTENCE, 'req-1'));
    expect(states.at(-1)).toEqual({ status: 'consent', requestId: 'req-1', sentence: SAMPLE_SENTENCE });
    expect(complete).not.toHaveBeenCalled();

    await controller.acceptPrivacy();
    expect(savedConfigs[0]?.privacyAcceptedProviders).toEqual(['gemini']);

    await vi.waitFor(() =>
      expect(states.at(-1)).toMatchObject({
        status: 'done',
        sentence: SAMPLE_SENTENCE,
        outcome: { kind: 'structured', cached: false },
      }),
    );
    expect(complete).toHaveBeenCalledTimes(1);

    // Gửi lại cùng câu: trả về từ cache, không gọi AI lần hai.
    await store.set(requestKey(1), makeRequest(`  ${SAMPLE_SENTENCE} `, 'req-2'));
    await vi.waitFor(() =>
      expect(states.at(-1)).toMatchObject({
        status: 'done',
        requestId: 'req-2',
        outcome: { kind: 'structured', cached: true },
      }),
    );
    expect(complete).toHaveBeenCalledTimes(1);

    // Bấm Phân tích lại: bỏ qua cache cũ và gọi lại AI.
    await controller.reanalyze();
    await vi.waitFor(() =>
      expect(states.at(-1)).toMatchObject({
        status: 'done',
        outcome: { kind: 'structured', cached: false },
      }),
    );
    expect(complete).toHaveBeenCalledTimes(2);

    controller.dispose();
  });

  it('Ollama cục bộ không cần thẻ xác nhận riêng tư và chạy trực tiếp', async () => {
    const store = fakeStore();
    const states: SidePanelState[] = [];
    const complete = vi.fn(async () => ({ text: JSON.stringify(SAMPLE_RESULT), model: 'qwen2.5:7b' }));

    const controller = createSidePanelController({
      db: newDb(),
      windowId: 2,
      store,
      initialConfig: normalizeAIConfig({ provider: 'ollama' }),
      saveConfig: async () => {},
      onState: (next) => states.push(next),
      createProvider: () => ({ id: 'ollama', complete }),
      page: new EventTarget(),
    });

    await store.set(requestKey(2), makeRequest(SAMPLE_SENTENCE, 'req-ollama', 2));
    await vi.waitFor(() => expect(states.at(-1)).toMatchObject({ status: 'done' }));
    expect(states.some((s) => s.status === 'consent')).toBe(false);
    expect(complete).toHaveBeenCalledTimes(1);

    controller.dispose();
  });

  it('thiếu API key đi thẳng tới lỗi NO_API_KEY và cập nhật cấu hình sống cho phép thử lại', async () => {
    const store = fakeStore();
    const states: SidePanelState[] = [];
    const controller = createSidePanelController({
      db: newDb(),
      windowId: 3,
      store,
      initialConfig: normalizeAIConfig({ provider: 'gemini' }),
      saveConfig: async () => {},
      onState: (next) => states.push(next),
      createProvider: (cfg): AIProvider => ({
        id: cfg.provider,
        async complete() {
          if (!cfg.apiKey) throw new ProviderError('NO_API_KEY', 'Chưa nhập khóa API.');
          return { text: JSON.stringify(SAMPLE_RESULT), model: cfg.model };
        },
      }),
      page: new EventTarget(),
    });

    await store.set(requestKey(3), makeRequest(SAMPLE_SENTENCE, 'req-nokey', 3));
    await vi.waitFor(() =>
      expect(states.at(-1)).toMatchObject({ status: 'error', errorCode: 'NO_API_KEY' }),
    );

    // Người dùng nhập key ở Cài đặt và đã đồng ý -> bấm Thử lại thành công.
    controller.updateConfig(
      normalizeAIConfig({ provider: 'gemini', apiKey: 'new-key', privacyAcceptedProviders: ['gemini'] }),
    );
    controller.retry();
    await vi.waitFor(() =>
      expect(states.at(-1)).toMatchObject({
        status: 'done',
        outcome: { kind: 'structured', cached: false },
      }),
    );

    controller.dispose();
  });

  it('hủy bởi người dùng ngắt AbortSignal, hiện trạng thái aborted và đóng về idle', async () => {
    const store = fakeStore();
    const states: SidePanelState[] = [];
    let activeSignal: AbortSignal | undefined;

    const controller = createSidePanelController({
      db: newDb(),
      windowId: 4,
      store,
      initialConfig: normalizeAIConfig({ provider: 'ollama' }),
      saveConfig: async () => {},
      onState: (next) => states.push(next),
      createProvider: () => ({
        id: 'ollama',
        complete: ({ signal }) => {
          activeSignal = signal;
          return new Promise((_resolve, reject) => {
            signal?.addEventListener('abort', () => reject(new ProviderError('ABORTED', 'Đã hủy.')));
          });
        },
      }),
      page: new EventTarget(),
    });

    await store.set(requestKey(4), makeRequest(SAMPLE_SENTENCE, 'req-abort', 4));
    await vi.waitFor(() => expect(activeSignal).toBeDefined());

    controller.cancelByUser();
    expect(activeSignal?.aborted).toBe(true);
    expect(states.at(-1)).toEqual({ status: 'aborted', requestId: 'req-abort', sentence: SAMPLE_SENTENCE });

    controller.dismissAborted();
    expect(states.at(-1)).toEqual({ status: 'idle' });

    controller.dispose();
  });

  it('AI trả sai JSON cả 2 lần thì chuyển sang văn bản thô (raw) không lưu cache', async () => {
    const db = newDb();
    const store = fakeStore();
    const states: SidePanelState[] = [];
    const complete = vi.fn(async () => ({ text: 'Văn bản thô không phải JSON', model: 'qwen2.5:7b' }));

    const controller = createSidePanelController({
      db,
      windowId: 5,
      store,
      initialConfig: normalizeAIConfig({ provider: 'ollama' }),
      saveConfig: async () => {},
      onState: (next) => states.push(next),
      createProvider: () => ({ id: 'ollama', complete }),
      page: new EventTarget(),
    });

    await store.set(requestKey(5), makeRequest(SAMPLE_SENTENCE, 'req-raw', 5));
    await vi.waitFor(() =>
      expect(states.at(-1)).toMatchObject({
        status: 'done',
        outcome: { kind: 'raw', text: 'Văn bản thô không phải JSON' },
      }),
    );
    expect(complete).toHaveBeenCalledTimes(2);
    expect(await db.grammar_cache.count()).toBe(0);

    controller.dispose();
  });
});

describe('SidePanelView', () => {
  it('hiển thị trạng thái trống (idle) và chân trang miễn trừ AI', () => {
    const html = renderView({ status: 'idle' });
    expect(html).toContain('Chọn một câu tiếng Nhật để phân tích');
    expect(html).toContain('Sẵn sàng');
    expect(html).toContain('Phân tích do AI tạo và có thể sai sót');
  });

  it('hiển thị thẻ xác nhận riêng tư FR-24 với tên nhà cung cấp và model', () => {
    const html = renderView({ status: 'consent', requestId: '1', sentence: SAMPLE_SENTENCE });
    expect(html).toContain('Xác nhận gửi dữ liệu lần đầu');
    expect(html).toContain('Google Gemini API (gemini-2.5-flash)');
    expect(html).toContain('Đồng ý &amp; Tiếp tục');
    expect(html).toContain('Đổi sang Ollama cục bộ');
    expect(html).toContain(`lang="ja"`);
  });

  it('hiển thị trạng thái đang tải kèm câu gốc, nút Hủy yêu cầu và skeleton', () => {
    const html = renderView({ status: 'loading', requestId: '1', sentence: SAMPLE_SENTENCE });
    expect(html).toContain('Đang phân tích');
    expect(html).toContain('Hủy yêu cầu');
    expect(html).toContain('jh-skeleton');
    expect(html).toContain(SAMPLE_SENTENCE);
  });

  it('chỉ bật furigana (<ruby><rt>) khi cụm có chữ Hán và reading khác rỗng', () => {
    const result: GrammarResult = {
      ...SAMPLE_RESULT,
      chunks: [
        { text: '先生に', reading: 'せんせいに', role: 'Bổ ngữ' },
        { text: 'ので、', reading: 'ので', role: 'Liên kết' },
        { text: 'カタカナ', reading: 'かたかな', role: 'Khác' },
        { text: '漢字', reading: '', role: 'Chủ đề' },
      ],
    };

    const html = renderView({
      status: 'done',
      requestId: '1',
      sentence: '先生にので、カタカナ漢字',
      outcome: { kind: 'structured', result, model: 'gemini-2.5-flash', cached: true },
    });

    // Cụm có chữ Hán + reading khác rỗng -> có <ruby><rt>
    expect(html).toContain('<ruby lang="ja">先生に<rt>せんせいに</rt></ruby>');
    // Cụm thuần kana hoặc reading rỗng -> không có <ruby> / <rt>
    expect(html).not.toContain('<ruby lang="ja">ので、');
    expect(html).not.toContain('<rt>ので</rt>');
    expect(html).not.toContain('<ruby lang="ja">カタカナ');
    expect(html).not.toContain('<rt>かたかな</rt>');
    expect(html).not.toContain('<ruby lang="ja">漢字');
    // Badge Từ cache + nút Phân tích lại + nhãn JLPT tham khảo
    expect(html).toContain('Từ cache');
    expect(html).toContain('aria-label="Phân tích lại"');
    expect(html).toContain('N4 · tham khảo');
  });

  it('ẩn nút phát âm khi máy không có giọng tiếng Nhật (FR-09)', () => {
    const state: SidePanelState = {
      status: 'done',
      requestId: '1',
      sentence: SAMPLE_SENTENCE,
      outcome: { kind: 'structured', result: SAMPLE_RESULT, model: 'gemini-2.5-flash', cached: false },
    };

    expect(renderView(state, { hasJaVoice: true })).toContain('aria-label="Phát âm câu gốc"');
    expect(renderView(state, { hasJaVoice: false })).not.toContain('aria-label="Phát âm câu gốc"');
  });

  it('đầu ra AI chỉ render dạng văn bản thuần, không chèn HTML/script (NFR-06)', () => {
    const xss = '<script>alert(1)</script><img src=x onerror=alert(2)>';
    const malicious: GrammarResult = {
      natural: `Dịch ${xss}`,
      literal: `Sát ${xss}`,
      chunks: [{ text: `漢字${xss}`, reading: 'かんじ', role: 'Chủ đề' }],
      particles: [{ particle: 'は', function: `Chức năng ${xss}` }],
      patterns: [{ pattern: `～${xss}`, meaning: `Nghĩa ${xss}`, explanation: `Giải thích ${xss}` }],
      nuance: `Sắc thái ${xss}`,
    };

    const structuredHtml = renderView({
      status: 'done',
      requestId: '1',
      sentence: '漢字は',
      outcome: { kind: 'structured', result: malicious, model: 'gemini-2.5-flash', cached: false },
    });
    expect(structuredHtml).not.toContain('<script>');
    expect(structuredHtml).not.toContain('<img ');
    expect(structuredHtml).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');

    const rawHtml = renderView({
      status: 'done',
      requestId: '2',
      sentence: '漢字は',
      outcome: { kind: 'raw', text: xss, model: 'gemini-2.5-flash' },
    });
    expect(rawHtml).toContain('BAD_AI_OUTPUT');
    expect(rawHtml).toContain('<pre ');
    expect(rawHtml).not.toContain('<script>');
    expect(rawHtml).not.toContain('<img ');
    expect(rawHtml).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
  });

  it('hiển thị đúng thông điệp và hành động cho từng mã lỗi SRS', () => {
    const noKey = renderView({
      status: 'error',
      requestId: '1',
      sentence: SAMPLE_SENTENCE,
      errorCode: 'NO_API_KEY',
      message: 'Chưa nhập khóa API Gemini.',
    });
    expect(noKey).toContain('Chưa cấu hình khóa API');
    expect(noKey).toContain('Mở Cài đặt AI');

    const networkOllama = renderView(
      {
        status: 'error',
        requestId: '2',
        sentence: SAMPLE_SENTENCE,
        errorCode: 'NETWORK',
        message: 'Không kết nối được Ollama.',
      },
      { config: normalizeAIConfig({ provider: 'ollama' }) },
    );
    expect(networkOllama).toContain('OLLAMA_ORIGINS');

    const aborted = renderView({ status: 'aborted', requestId: '3', sentence: SAMPLE_SENTENCE });
    expect(aborted).toContain('Đã hủy yêu cầu phân tích');
    expect(aborted).toContain('ABORTED');
    expect(aborted).toContain('Phân tích lại');
  });

  it('hiển thị đầy đủ Hiragana, Romaji, Giải thích từ vựng kèm Hán–Việt, Lưới Chữ Hán và Cách ghép ngữ pháp', () => {
    const richResult: GrammarResult = {
      ...SAMPLE_RESULT,
      vocabulary: [
        { word: '先生', baseForm: '先生', reading: 'せんせい', pos: 'Danh từ', meaning: 'thầy cô, giáo viên' },
        { word: '褒められて', baseForm: '褒める', reading: 'ほめられて', pos: 'Động từ nhóm 2 · bị động', meaning: 'được khen' },
      ],
      patterns: [
        {
          pattern: '～られる（受身）',
          jlpt: 'N4',
          meaning: 'được, bị (ai đó làm gì)',
          formation: 'Động từ nhóm 2 bỏ る + られる',
          explanation: '褒める chuyển thành 褒められる.',
          example: '母に褒められた。 — Tôi được mẹ khen.',
        },
      ],
    };

    const html = renderView(
      {
        status: 'done',
        requestId: 'deep-1',
        sentence: SAMPLE_SENTENCE,
        outcome: { kind: 'structured', result: richResult, model: 'gemini-flash-lite-latest', cached: false },
      },
      {
        sentenceKanji: [
          {
            literal: '先',
            hanViet: ['tiên'],
            on: ['セン'],
            kun: ['さき'],
            meaningsEn: ['before'],
            meaningsVi: ['trước'],
            strokes: 6,
            radical: 10,
            components: [],
            compounds: [],
          },
          {
            literal: '生',
            hanViet: ['sinh'],
            on: ['セイ'],
            kun: ['い.きる'],
            meaningsEn: ['life'],
            meaningsVi: ['sống, sinh'],
            strokes: 5,
            radical: 100,
            components: [],
            compounds: [],
          },
        ],
      },
    );

    expect(html).toContain('せんせいに ほめられて、 うれしかったです。');
    expect(html).toContain('sensei ni homerarete, ureshikattadesu.');
    expect(html).toContain('TIÊN SINH');
    expect(html).toContain('Giải thích từ vựng');
    expect(html).toContain('Chi tiết Chữ Hán');
    expect(html).toContain('Cách ghép:');
    expect(html).toContain('Động từ nhóm 2 bỏ る + られる');
    expect(html).toContain('Ví dụ:');
    expect(html).not.toContain('[object Object]');
  });
});
