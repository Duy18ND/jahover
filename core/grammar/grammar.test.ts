import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createDb, type JahoverDb } from '../db/schema.ts';
import { createMessageRouter } from '../router.ts';
import { ProviderError, type AIProvider, type CompletionRequest } from '../providers/types.ts';
import { createGrammarAnalyzer, type GrammarPrompt } from './analyze.ts';
import { grammarCacheKey, readGrammarCache, writeGrammarCache } from './cache.ts';
import { connectGrammarPanel, createGrammarHandlers, requestKey } from './requests.ts';
import { createGrammarSession, type GrammarState } from './session.ts';

const databases: JahoverDb[] = [];
const newDb = () => {
  const db = createDb(`grammar-${crypto.randomUUID()}`);
  databases.push(db);
  return db;
};
afterEach(async () => {
  await Promise.all(databases.splice(0).map((db) => db.delete()));
});

const prompt: GrammarPrompt<{ natural: string }> = {
  version: '1',
  system: 'phân tích',
  user: (sentence) => sentence,
  schema: { type: 'object' },
  parse: (text) => (text.startsWith('{') ? JSON.parse(text) : null),
};

/** Nguồn AI giả trả lần lượt từng câu trong `replies`. */
function fakeProvider(...replies: string[]) {
  const complete = vi.fn(async (_: CompletionRequest) => ({ text: replies.shift() ?? '{"natural":"ok"}', model: 'm' }));
  return { provider: { id: 'gemini', complete } as AIProvider, complete };
}

/** Nguồn AI treo đến khi bị hủy hoặc được cho trả lời. */
function hangingProvider() {
  const calls: { signal: AbortSignal; reply: () => void }[] = [];
  const provider: AIProvider = {
    id: 'gemini',
    complete: ({ signal }) =>
      new Promise((resolve, reject) => {
        calls.push({ signal: signal!, reply: () => resolve({ text: '{"natural":"xong"}', model: 'm' }) });
        signal!.addEventListener('abort', () => reject(new ProviderError('ABORTED', 'Đã hủy yêu cầu.')));
      }),
  };
  return { provider, calls };
}

function fakeStore() {
  const data: Record<string, unknown> = {};
  const listeners = new Set<(changes: Record<string, { newValue?: unknown }>) => void>();
  const emit = (changes: Record<string, { newValue?: unknown }>) => listeners.forEach((listener) => listener(changes));
  return {
    data,
    listeners,
    async get(key: string | null) {
      return key === null ? { ...data } : key in data ? { [key]: data[key] } : {};
    },
    async set(items: Record<string, unknown>) {
      for (const [key, newValue] of Object.entries(items)) {
        data[key] = newValue;
        emit({ [key]: { newValue } });
      }
    },
    async remove(key: string) {
      delete data[key];
      emit({ [key]: {} });
    },
    onChanged: {
      addListener: (listener: Parameters<typeof listeners.add>[0]) => void listeners.add(listener),
      removeListener: (listener: Parameters<typeof listeners.add>[0]) => void listeners.delete(listener),
    },
  };
}

const request = (sentence: string, requestId: string = sentence) => ({ requestId, sentence, windowId: 1, createdAt: 0 });
const signal = () => new AbortController().signal;

describe('cache ngữ pháp (FR-16)', () => {
  it('câu lặp không gọi AI lần hai, kể cả lệch khoảng trắng', async () => {
    const { provider, complete } = fakeProvider();
    const analyze = createGrammarAnalyzer({ db: newDb(), provider, model: 'm', prompt });

    expect(await analyze('雨が降っている。', signal())).toMatchObject({ kind: 'structured', cached: false });
    expect(await analyze('  雨が降っている。\n', signal())).toMatchObject({
      kind: 'structured',
      cached: true,
      result: { natural: 'ok' },
    });
    expect(complete).toHaveBeenCalledTimes(1);
  });

  it('khóa đổi theo câu, model và phiên bản prompt', async () => {
    const keys = await Promise.all([
      grammarCacheKey('猫だ', 'm', '1'),
      grammarCacheKey('犬だ', 'm', '1'),
      grammarCacheKey('猫だ', 'n', '1'),
      grammarCacheKey('猫だ', 'm', '2'),
    ]);
    expect(new Set(keys).size).toBe(4);
    expect(keys[0]).toMatch(/^[0-9a-f]{64}$/);
  });

  it('vượt giới hạn thì xóa mục lâu không dùng nhất', async () => {
    const db = newDb();
    const entry = (hash: string, lastUsed: number) => ({
      hash, sentence: hash, result: {}, model: 'm', promptVersion: '1', createdAt: 0, lastUsed,
    });
    await writeGrammarCache(db, entry('a', 1), 2);
    await writeGrammarCache(db, entry('b', 2), 2);
    await readGrammarCache(db, 'a', 3);
    await writeGrammarCache(db, entry('c', 4), 2);

    expect((await db.grammar_cache.toCollection().primaryKeys()).sort()).toEqual(['a', 'c']);
  });

  it('JSON sai thì thử lại một lần', async () => {
    const { provider, complete } = fakeProvider('không phải JSON', '{"natural":"được"}');
    const analyze = createGrammarAnalyzer({ db: newDb(), provider, model: 'm', prompt });

    expect(await analyze('猫だ', signal())).toMatchObject({ kind: 'structured', result: { natural: 'được' } });
    expect(complete).toHaveBeenCalledTimes(2);
  });

  it('sai cả hai lần thì trả văn bản thô và không lưu cache', async () => {
    const db = newDb();
    const { provider } = fakeProvider('sai 1', 'sai 2');
    const analyze = createGrammarAnalyzer({ db, provider, model: 'm', prompt });

    expect(await analyze('猫だ', signal())).toEqual({ kind: 'raw', text: 'sai 2', model: 'm' });
    expect(await db.grammar_cache.count()).toBe(0);
  });
});

describe('hủy yêu cầu (FR-17)', () => {
  const setup = () => {
    const { provider, calls } = hangingProvider();
    const states: GrammarState<{ natural: string }>[] = [];
    const analyze = createGrammarAnalyzer({ db: newDb(), provider, model: 'm', prompt });
    return { calls, states, session: createGrammarSession(analyze, (state) => states.push(state)) };
  };

  it('chọn câu mới thì hủy câu đang chạy', async () => {
    const { calls, states, session } = setup();
    session.start(request('一'));
    await vi.waitFor(() => expect(calls).toHaveLength(1));
    session.start(request('二'));
    await vi.waitFor(() => expect(calls).toHaveLength(2));
    expect(calls[0]!.signal.aborted).toBe(true);

    calls[1]!.reply();
    await vi.waitFor(() => expect(states.at(-1)).toMatchObject({ status: 'done', requestId: '二' }));
    expect(states.map((state) => state.status)).toEqual(['loading', 'loading', 'done']);
  });

  it('bấm lại câu đang chạy không gọi thêm', async () => {
    const { calls, states, session } = setup();
    session.start(request('一', 'r1'));
    await vi.waitFor(() => expect(calls).toHaveLength(1));
    session.start(request('一', 'r2'));
    calls[0]!.reply();

    await vi.waitFor(() => expect(states.at(-1)).toMatchObject({ status: 'done', requestId: 'r2' }));
    expect(calls).toHaveLength(1);
  });

  it('lỗi của nguồn AI giữ nguyên mã lỗi', async () => {
    const states: GrammarState<unknown>[] = [];
    const session = createGrammarSession(
      async () => {
        throw new ProviderError('RATE_LIMITED', 'Hết hạn mức.');
      },
      (state) => states.push(state),
    );
    session.start(request('一'));
    await vi.waitFor(() => expect(states.at(-1)).toMatchObject({ status: 'error', errorCode: 'RATE_LIMITED' }));
  });

  it('GRAMMAR_CANCEL và đóng panel đều hủy yêu cầu', async () => {
    const { calls, states, session } = setup();
    const store = fakeStore();
    const page = new EventTarget();
    const handlers = createGrammarHandlers({ openPanel: async () => {}, store });
    connectGrammarPanel({ windowId: 1, store, session, page });

    const opened = await handlers.onGrammarOpen('一', { tab: { windowId: 1 } });
    await vi.waitFor(() => expect(calls).toHaveLength(1));
    expect(await handlers.onGrammarCancel(opened.data!.requestId)).toMatchObject({ data: { cancelled: true } });
    expect(calls[0]!.signal.aborted).toBe(true);
    expect(states.at(-1)).toEqual({ status: 'idle' });

    await handlers.onGrammarOpen('二', { tab: { windowId: 1 } });
    await vi.waitFor(() => expect(calls).toHaveLength(2));
    page.dispatchEvent(new Event('pagehide'));
    expect(calls[1]!.signal.aborted).toBe(true);
  });
});

describe('mở Side Panel (FR-14)', () => {
  it('gọi openPanel ngay trong lượt xử lý thông điệp, trước mọi await', async () => {
    const openPanel = vi.fn(async (_: number) => {});
    const store = fakeStore();
    const router = createMessageRouter({
      runtimeId: 'ext',
      db: newDb(),
      ensureDictionary: async () => {},
      getSettings: async () => undefined,
      ...createGrammarHandlers({ openPanel, store }),
    });

    const reply = router.handle({ type: 'GRAMMAR_OPEN', sentence: '猫だ' }, { id: 'ext', tab: { windowId: 7 } });
    expect(openPanel).toHaveBeenCalledWith(7);

    const response = await reply!;
    expect(response.success).toBe(true);
    expect(store.data[requestKey(7)]).toMatchObject({ sentence: '猫だ', windowId: 7 });
  });

  it('mở thất bại thì báo lỗi và không để lại yêu cầu chờ', async () => {
    const store = fakeStore();
    const handlers = createGrammarHandlers({
      openPanel: async () => {
        throw new Error('no gesture');
      },
      store,
    });

    expect(await handlers.onGrammarOpen('猫だ', { tab: { windowId: 1 } })).toMatchObject({ errorCode: 'INTERNAL' });
    expect(store.data).toEqual({});
  });

  it('panel mở sau vẫn nhận yêu cầu đang chờ, cửa sổ khác thì không', async () => {
    const store = fakeStore();
    await store.set({ [requestKey(1)]: request('一') });
    const own = { start: vi.fn(), cancel: vi.fn() };
    const other = { start: vi.fn(), cancel: vi.fn() };
    connectGrammarPanel({ windowId: 1, store, session: own, page: new EventTarget() });
    const stop = connectGrammarPanel({ windowId: 2, store, session: other, page: new EventTarget() });

    await vi.waitFor(() => expect(own.start).toHaveBeenCalledTimes(1));
    expect(other.start).not.toHaveBeenCalled();
    stop();
    expect(store.listeners.size).toBe(1);
  });
});
