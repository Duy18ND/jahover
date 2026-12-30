import 'fake-indexeddb/auto';
import { performance } from 'node:perf_hooks';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { KanjiRecord, TermRecord } from '../tools/data-pipeline/types.ts';
import { createDb, type JahoverDb } from './db/schema.ts';
import { findTerms, isDictionaryReady, saveWord } from './db/query.ts';
import { MAX_GRAMMAR_SENTENCE, MAX_LOOKUP_INPUT, parseRuntimeMessage } from './messages.ts';
import { createMessageRouter } from './router.ts';
import type { Settings } from './settings.ts';

const RUNTIME_ID = 'jahover-ext-id';
const TRUSTED = { id: RUNTIME_ID };

let db: JahoverDb;
let seq = 0;

function openDb(): JahoverDb {
  db = createDb(`router-test-${seq++}`);
  return db;
}

afterEach(async () => {
  if (db) await db.delete();
});

const sampleTerm = (id: number, kanji: string[], kana: string[], pos: string[], priority = 50): TermRecord => ({
  id,
  kanji,
  kana,
  senses: [{ pos, en: [`meaning-${id}`] }],
  priority,
});

const SAMPLE_TERMS: TermRecord[] = [
  sampleTerm(1, ['食べる'], ['たべる'], ['v1'], 90),
  sampleTerm(2, ['行く'], ['いく', 'ゆく'], ['v5k-s'], 95),
  sampleTerm(3, ['締め切り'], ['しめきり'], ['n'], 70),
  sampleTerm(4, [], ['ガラス'], ['n'], 60),
  sampleTerm(5, ['Ｔシャツ'], ['ティーシャツ'], ['n'], 60),
  sampleTerm(6, ['ドラッグ＆ドロップ'], ['ドラッグアンドドロップ'], ['n'], 40),
];

const SAMPLE_KANJI: KanjiRecord = {
  literal: '食',
  hanViet: ['THỰC', 'TỰ'],
  on: ['ショク', 'ジキ'],
  kun: ['た.べる', 'く.う'],
  meaningsEn: ['eat', 'food'],
  strokes: 9,
  radical: 184,
  components: ['人', '良'],
  grade: 2,
  compounds: [{ id: 100, word: '食事', reading: 'しょくじ' }],
};

async function seedReady(target: JahoverDb, terms: TermRecord[] = SAMPLE_TERMS, kanji: KanjiRecord[] = [SAMPLE_KANJI]) {
  await target.terms.bulkPut(terms);
  await target.kanji.bulkPut(kanji);
  await target.meta.put({ key: 'dictVersion', value: 'test-v1' });
}

describe('parseRuntimeMessage — kiểm đầu vào', () => {
  it('từ chối dữ liệu không phải đối tượng phẳng hoặc thiếu type', () => {
    for (const bad of [null, undefined, 'LOOKUP', 123, [], {}, { type: 42 }, { type: 'UNKNOWN' }]) {
      const res = parseRuntimeMessage(bad);
      expect(res.ok).toBe(false);
      if (!res.ok) expect(res.errorCode).toBe('INVALID_INPUT');
    }
  });

  it('kiểm giới hạn LOOKUP, KANJI_GET, GRAMMAR_OPEN và WORD_SAVE', () => {
    expect(parseRuntimeMessage({ type: 'LOOKUP', text: '' }).ok).toBe(false);
    expect(parseRuntimeMessage({ type: 'LOOKUP', text: 'あ'.repeat(MAX_LOOKUP_INPUT + 1) }).ok).toBe(false);
    expect(parseRuntimeMessage({ type: 'KANJI_GET', literal: '食事' }).ok).toBe(false);
    // Ký tự Kanji surrogate pair (U+20BB7 𠮷) phải được tính là đúng 1 ký tự.
    expect(parseRuntimeMessage({ type: 'KANJI_GET', literal: '𠮷' }).ok).toBe(true);

    const tooLong = parseRuntimeMessage({ type: 'GRAMMAR_OPEN', sentence: 'あ'.repeat(MAX_GRAMMAR_SENTENCE + 1) });
    expect(tooLong).toMatchObject({ ok: false, errorCode: 'TEXT_TOO_LONG' });

    const xssUrl = parseRuntimeMessage({
      type: 'WORD_SAVE',
      term: '食べる',
      reading: 'たべる',
      meaning: 'ăn',
      sentence: '料理を食べる',
      url: 'javascript:alert(1)',
    });
    expect(xssUrl).toMatchObject({ ok: false, errorCode: 'INVALID_INPUT' });
  });
});

describe('core/db/query', () => {
  it('findTerms tách chỉ mục kanji/kana, không bỏ sót dấu ＆ và loại trùng theo id', async () => {
    const database = openDb();
    await seedReady(database);

    const hits = await findTerms(database, ['行く', 'いく', 'ゆく', 'ガラス', 'ドラッグ＆ドロップ']);
    expect(hits.map((t) => t.id).sort((a, b) => a - b)).toEqual([2, 4, 6]);
  });

  it('isDictionaryReady trả false khi chưa nạp xong hoặc còn importCursor', async () => {
    const database = openDb();
    expect(await isDictionaryReady(database)).toBe(false);

    await database.meta.put({ key: 'dictVersion', value: 'v1' });
    await database.meta.put({ key: 'importCursor', value: { version: 'v2', next: 3 } });
    expect(await isDictionaryReady(database)).toBe(false);

    await database.meta.delete('importCursor');
    expect(await isDictionaryReady(database)).toBe(true);
  });

  it('saveWord thêm mới và cập nhật ngữ cảnh khi lưu trùng [term+reading] (FR-19)', async () => {
    const database = openDb();
    const first = await saveWord(
      database,
      { term: '食べる', reading: 'たべる', meaning: 'ăn', sentence: ' câu 1', url: 'https://a.example', },
      1000,
    );
    expect(first.updated).toBe(false);

    const second = await saveWord(
      database,
      { term: '食べる', reading: 'たべる', meaning: 'ăn (mới)', sentence: 'câu 2', url: 'https://b.example' },
      2000,
    );
    expect(second).toEqual({ id: first.id, updated: true });
    expect(await database.saved_words.count()).toBe(1);
    expect(await database.saved_words.get(first.id)).toMatchObject({
      meaning: 'ăn (mới)',
      sentence: 'câu 2',
      url: 'https://b.example',
      createdAt: 2000,
    });
  });
});

describe('createMessageRouter — định tuyến và bảo mật', () => {
  it('bỏ qua hoàn toàn thông điệp từ sender.id lạ', () => {
    const router = createMessageRouter({
      runtimeId: RUNTIME_ID,
      db: openDb(),
      ensureDictionary: vi.fn(async () => {}),
      getSettings: vi.fn(async () => undefined),
    });

    expect(router.handle({ type: 'LOOKUP', text: '食べる' }, { id: 'other-extension' })).toBeNull();
    expect(router.handle({ type: 'LOOKUP', text: '食べる' }, {})).toBeNull();
  });

  it('trả DICT_NOT_READY và kích hoạt ensureDictionary khi từ điển chưa sẵn sàng', async () => {
    const ensureDictionary = vi.fn(async () => {});
    const router = createMessageRouter({
      runtimeId: RUNTIME_ID,
      db: openDb(),
      ensureDictionary,
      getSettings: vi.fn(async () => undefined),
    });

    const lookupReply = await router.handle({ type: 'LOOKUP', text: '食べられなかった' }, TRUSTED);
    expect(lookupReply).toMatchObject({ success: false, data: null, errorCode: 'DICT_NOT_READY' });
    expect(ensureDictionary).toHaveBeenCalledTimes(1);

    const kanjiReply = await router.handle({ type: 'KANJI_GET', literal: '食' }, TRUSTED);
    expect(kanjiReply).toMatchObject({ success: false, data: null, errorCode: 'DICT_NOT_READY' });
  });

  it('xử lý LOOKUP (kèm khôi phục thể), KANJI_GET, WORD_SAVE và SETTINGS_GET theo đúng phong bì', async () => {
    const database = openDb();
    await seedReady(database);

    const stored: Partial<Settings> & { apiKey?: string } = {
      enabled: true,
      modifier: 'alt',
      disabledHosts: ['docs.google.com'],
      // Giả lập có trường nhạy cảm nằm chung: SETTINGS_GET tuyệt đối không được trả ra.
      apiKey: 'secret-should-never-leak',
    };

    const router = createMessageRouter({
      runtimeId: RUNTIME_ID,
      db: database,
      ensureDictionary: vi.fn(async () => {}),
      getSettings: vi.fn(async () => stored),
    });

    const lookupRes = await router.handle({ type: 'LOOKUP', text: '食べられなかったのです' }, TRUSTED);
    expect(lookupRes?.success).toBe(true);
    if (lookupRes?.success) {
      const data = lookupRes.data as { entries: { term: TermRecord; matchedLength: number }[]; matchedLength: number };
      expect(data.matchedLength).toBe(8);
      expect(data.entries[0]?.term.id).toBe(1);
    }

    const kanjiRes = await router.handle({ type: 'KANJI_GET', literal: '食' }, TRUSTED);
    expect(kanjiRes).toEqual({ success: true, data: SAMPLE_KANJI, message: '' });

    const missingKanji = await router.handle({ type: 'KANJI_GET', literal: '龍' }, TRUSTED);
    expect(missingKanji).toEqual({ success: true, data: null, message: '' });

    const batchKanji = await router.handle({ type: 'KANJI_BATCH', literals: ['食', '龍', '食'] }, TRUSTED);
    expect(batchKanji).toEqual({ success: true, data: [SAMPLE_KANJI], message: '' });

    const invalidBatch = await router.handle({ type: 'KANJI_BATCH', literals: ['食べ'] }, TRUSTED);
    expect(invalidBatch).toMatchObject({ success: false, errorCode: 'INVALID_INPUT' });

    const saveRes = await router.handle(
      {
        type: 'WORD_SAVE',
        term: '食べる',
        reading: 'たべる',
        meaning: 'ăn',
        sentence: '料理を食べる',
        url: 'https://www3.nhk.or.jp/news/easy/',
      },
      TRUSTED,
    );
    expect(saveRes).toMatchObject({ success: true, data: { updated: false }, message: '' });

    const settingsRes = await router.handle({ type: 'SETTINGS_GET', host: 'sub.docs.google.com' }, TRUSTED);
    expect(settingsRes).toEqual({
      success: true,
      data: { enabled: false, modifier: 'alt' },
      message: '',
    });
    expect(JSON.stringify(settingsRes)).not.toContain('secret-should-never-leak');
  });

  it('định tuyến GRAMMAR_OPEN / GRAMMAR_CANCEL và chặn câu trên 500 ký tự', async () => {
    const onGrammarOpen = vi.fn(async () => ({ success: true as const, data: { requestId: 'req-1' }, message: '' }));
    const onGrammarCancel = vi.fn(async () => ({ success: true as const, data: { cancelled: true }, message: '' }));
    const router = createMessageRouter({
      runtimeId: RUNTIME_ID,
      db: openDb(),
      ensureDictionary: vi.fn(async () => {}),
      getSettings: vi.fn(async () => undefined),
      onGrammarOpen,
      onGrammarCancel,
    });

    const tooLong = await router.handle({ type: 'GRAMMAR_OPEN', sentence: '漢'.repeat(501) }, TRUSTED);
    expect(tooLong).toMatchObject({ success: false, data: null, errorCode: 'TEXT_TOO_LONG' });
    expect(onGrammarOpen).not.toHaveBeenCalled();

    const opened = await router.handle({ type: 'GRAMMAR_OPEN', sentence: '締め切りが近いので休めない。' }, TRUSTED);
    expect(opened).toEqual({ success: true, data: { requestId: 'req-1' }, message: '' });

    const cancelled = await router.handle({ type: 'GRAMMAR_CANCEL', requestId: 'req-1' }, TRUSTED);
    expect(cancelled).toEqual({ success: true, data: { cancelled: true }, message: '' });
  });

  it('hiệu năng LOOKUP qua router đạt p95 dưới 50 ms trên kho 5.000 mục (NFR-01)', async () => {
    const database = openDb();
    const bulk: TermRecord[] = [...SAMPLE_TERMS];
    for (let i = 100; i < 5100; i++) {
      bulk.push(sampleTerm(i, [`単語${i}`], [`たんご${i}`], ['n'], i % 50));
    }
    await seedReady(database, bulk);

    const router = createMessageRouter({
      runtimeId: RUNTIME_ID,
      db: database,
      ensureDictionary: vi.fn(async () => {}),
      getSettings: vi.fn(async () => undefined),
    });

    // Làm ấm SW (xác nhận dictReadyCache như trạng thái SW đang thức ở NFR-01).
    await router.handle({ type: 'LOOKUP', text: '食べる' }, TRUSTED);

    const queries = [
      '食べられなかったのです',
      '行ってきます',
      '締め切りが近い',
      'ガラスの靴',
      'Ｔシャツを着る',
      'ドラッグ＆ドロップする',
      '単語4200の意味',
      '単語999の例文',
      '食べさせられたくなかった',
      '未知の表現ですが確認',
    ];

    const timings: number[] = [];
    for (let i = 0; i < 100; i++) {
      const text = queries[i % queries.length]!;
      const start = performance.now();
      const res = await router.handle({ type: 'LOOKUP', text }, TRUSTED);
      timings.push(performance.now() - start);
      expect(res?.success).toBe(true);
    }

    timings.sort((a, b) => a - b);
    const p95 = timings[Math.floor(timings.length * 0.95) - 1]!;
    expect(p95).toBeLessThan(50);
  });
});
