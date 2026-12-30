import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { optionalOriginForConfig } from './aiConfig.ts';
import { createDb, type JahoverDb } from './db/schema.ts';
import { deleteGrammarHistoryEntry, filterGrammarHistory, listGrammarHistory } from './grammar/cache.ts';
import { parseRuntimeMessage } from './messages.ts';
import {
  exportNotebookJson,
  importNotebookWords,
  parseNotebookBackup,
  sanitizeSourceUrl,
  toCsv,
  describeImport,
} from './notebook.ts';
import { matchingDisabledHost, toggleHostDisabled } from './settings.ts';

const databases: JahoverDb[] = [];
const newDb = () => {
  const db = createDb(`storeready-${crypto.randomUUID()}`);
  databases.push(db);
  return db;
};
afterEach(async () => {
  await Promise.all(databases.splice(0).map((db) => db.delete()));
});

describe('toggleHostDisabled', () => {
  it('thêm tên miền khi chưa bị tắt và gỡ khi đã tắt', () => {
    expect(toggleHostDisabled([], 'ja.wikipedia.org')).toEqual(['ja.wikipedia.org']);
    expect(toggleHostDisabled(['nhk.or.jp'], 'nhk.or.jp')).toEqual([]);
  });
  it('gỡ đúng mục tên miền cha khi tab là tên miền con, không đụng mục khác', () => {
    expect(matchingDisabledHost(['wikipedia.org', 'nhk.or.jp'], 'ja.wikipedia.org')).toBe('wikipedia.org');
    expect(toggleHostDisabled(['wikipedia.org', 'nhk.or.jp'], 'ja.wikipedia.org')).toEqual(['nhk.or.jp']);
  });
  it('không thêm tên miền không hợp lệ và không sửa mảng gốc', () => {
    const input = ['a.com'];
    expect(toggleHostDisabled(input, '192.168.0.1:80/x')).toEqual(['a.com']);
    expect(toggleHostDisabled(input, 'b.com')).toEqual(['a.com', 'b.com']);
    expect(input).toEqual(['a.com']);
  });
});

describe('optionalOriginForConfig', () => {
  it('Ollama mặc định, localhost và 127.0.0.1 đúng cổng 11434', () => {
    expect(optionalOriginForConfig({ provider: 'ollama' })).toBe('http://localhost:11434/*');
    expect(optionalOriginForConfig({ provider: 'ollama', baseUrl: 'http://localhost:11434' })).toBe('http://localhost:11434/*');
    expect(optionalOriginForConfig({ provider: 'ollama', baseUrl: 'http://127.0.0.1:11434/v1' })).toBe('http://127.0.0.1:11434/*');
  });
  it('máy chủ/cổng tùy chỉnh hoặc URL hỏng trả null; Groq/OpenRouter giữ nguyên', () => {
    expect(optionalOriginForConfig({ provider: 'ollama', baseUrl: 'http://192.168.1.5:11434' })).toBeNull();
    expect(optionalOriginForConfig({ provider: 'ollama', baseUrl: 'http://localhost:9999' })).toBeNull();
    expect(optionalOriginForConfig({ provider: 'ollama', baseUrl: 'không phải url' })).toBeNull();
    expect(optionalOriginForConfig({ provider: 'groq' })).toBe('https://api.groq.com/*');
    expect(optionalOriginForConfig({ provider: 'gemini' })).toBeNull();
  });
});

describe('sanitizeSourceUrl', () => {
  it('bỏ query và hash, giữ origin + đường dẫn', () => {
    expect(sanitizeSourceUrl('https://ja.wikipedia.org/wiki/食事?token=abc#x')).toBe('https://ja.wikipedia.org/wiki/%E9%A3%9F%E4%BA%8B');
    expect(sanitizeSourceUrl('  http://a.com/p?q=1 ')).toBe('http://a.com/p');
  });
  it('rỗng, sai giao thức hoặc hỏng trả chuỗi rỗng', () => {
    expect(sanitizeSourceUrl('')).toBe('');
    expect(sanitizeSourceUrl('javascript:alert(1)')).toBe('');
    expect(sanitizeSourceUrl('chrome://settings')).toBe('');
    expect(sanitizeSourceUrl('abc')).toBe('');
  });
  it('được áp ở WORD_SAVE và khi xuất CSV cho từ cũ', () => {
    const parsed = parseRuntimeMessage({
      type: 'WORD_SAVE', term: '本', reading: 'ほん', meaning: 'sách', sentence: '', url: 'https://a.com/x?token=1#h',
    });
    expect(parsed.ok && parsed.message.type === 'WORD_SAVE' && parsed.message.url).toBe('https://a.com/x');
    const csv = toCsv([{ id: 1, term: '本', reading: 'ほん', meaning: 'sách', sentence: '', url: 'https://a.com/x?token=1', createdAt: 1 }]);
    expect(csv).not.toContain('token');
  });
});

describe('sao lưu & khôi phục JSON', () => {
  const words = [
    { id: 1, term: '食べる', reading: 'たべる', meaning: 'ăn', sentence: '朝ごはんを食べる。', url: 'https://a.com/p?x=1', createdAt: 1000 },
  ];

  it('xuất rồi đọc lại khớp, URL sạch, không có id', () => {
    const json = exportNotebookJson(words, Date.UTC(2026, 11, 17));
    expect(json).not.toContain('x=1');
    expect(json).not.toContain('"id"');
    const parsed = parseNotebookBackup(json);
    expect(parsed).toEqual({
      ok: true,
      skippedInvalid: 0,
      words: [{ term: '食べる', reading: 'たべる', meaning: 'ăn', sentence: '朝ごはんを食べる。', url: 'https://a.com/p', createdAt: 1000 }],
    });
  });

  it('báo lỗi rõ khi sai JSON, sai chữ ký, sai phiên bản, thiếu words, quá nhiều mục hoặc quá lớn', () => {
    expect(parseNotebookBackup('{không').ok).toBe(false);
    expect(parseNotebookBackup(JSON.stringify({ app: 'khác', formatVersion: 1, words: [] })).ok).toBe(false);
    expect(parseNotebookBackup(JSON.stringify({ app: 'jahover', formatVersion: 2, words: [] })).ok).toBe(false);
    expect(parseNotebookBackup(JSON.stringify({ app: 'jahover', formatVersion: 1 })).ok).toBe(false);
    const many = { app: 'jahover', formatVersion: 1, words: new Array(20_001).fill({ term: 'a' }) };
    expect(parseNotebookBackup(JSON.stringify(many)).ok).toBe(false);
    expect(parseNotebookBackup('x'.repeat(5 * 1024 * 1024 + 1)).ok).toBe(false);
  });

  it('mục hỏng bị đếm và bỏ qua, mục tốt vẫn nhập; createdAt thiếu lấy giờ hiện tại', () => {
    const text = JSON.stringify({
      app: 'jahover',
      formatVersion: 1,
      words: [{ term: '本' }, { term: '' }, { term: 'x'.repeat(101) }, 5, { term: '犬', createdAt: -3 }, { term: '猫', meaning: 7 }],
    });
    const parsed = parseNotebookBackup(text, 555);
    expect(parsed.ok && parsed.skippedInvalid).toBe(5);
    expect(parsed.ok && parsed.words).toEqual([
      { term: '本', reading: '', meaning: '', sentence: '', url: '', createdAt: 555 },
    ]);
  });

  it('nhập gộp theo [term+reading]: thêm mới, giữ bản mới hơn, cập nhật khi bản nhập mới hơn', async () => {
    const db = newDb();
    await db.saved_words.add({ term: '本', reading: 'ほん', meaning: 'cũ', sentence: '', url: '', createdAt: 100 } as never);
    await db.saved_words.add({ term: '犬', reading: 'いぬ', meaning: 'giữ', sentence: '', url: '', createdAt: 900 } as never);
    const incoming = (term: string, reading: string, meaning: string, createdAt: number) => ({ term, reading, meaning, sentence: '', url: '', createdAt });
    const result = await importNotebookWords(db, [
      incoming('本', 'ほん', 'mới', 500),
      incoming('犬', 'いぬ', 'bỏ', 100),
      incoming('猫', 'ねこ', 'mèo', 300),
    ]);
    expect(result).toEqual({ added: 1, updated: 1, skippedDuplicate: 1 });
    const stored = await db.saved_words.toArray();
    expect(stored.find((w) => w.term === '本')?.meaning).toBe('mới');
    expect(stored.find((w) => w.term === '犬')?.meaning).toBe('giữ');
    expect(stored).toHaveLength(3);
    expect(describeImport(result, 2)).toBe('Đã nhập 1 từ mới, cập nhật 1 từ, bỏ qua 1 từ trùng, 2 mục lỗi bị loại.');
  });
});

describe('lịch sử câu ngữ pháp', () => {
  const sentence = '本を読みます。';
  const good = {
    natural: 'Tôi đọc sách.',
    literal: 'Đọc sách.',
    chunks: [{ text: '本を', reading: 'ほんを', role: 'Bổ ngữ' }, { text: '読みます。', reading: 'よみます', role: 'Vị ngữ' }],
    particles: [{ particle: 'を', function: 'tân ngữ' }],
    patterns: [],
    nuance: 'Lịch sự.',
  };
  const entry = (hash: string, lastUsed: number, result: unknown, text = sentence) => ({
    hash, sentence: text, result, model: 'm', promptVersion: 'v', createdAt: lastUsed, lastUsed,
  });

  it('liệt kê mới nhất trước, bỏ bản ghi hỏng, xóa từng mục và lọc', async () => {
    const db = newDb();
    await db.grammar_cache.bulkPut([
      entry('a', 100, good),
      entry('b', 300, { rác: true }),
      entry('c', 200, { ...good, natural: 'Câu khác về mèo' }, sentence),
    ]);
    const items = await listGrammarHistory(db);
    expect(items.map((item) => item.hash)).toEqual(['c', 'a']);
    expect(filterGrammarHistory(items, 'MÈO').map((item) => item.hash)).toEqual(['c']);
    expect(filterGrammarHistory(items, '本を').map((item) => item.hash)).toEqual(['c', 'a']);
    expect(filterGrammarHistory(items, '  ')).toHaveLength(2);
    await deleteGrammarHistoryEntry(db, 'c');
    expect((await listGrammarHistory(db)).map((item) => item.hash)).toEqual(['a']);
  });
});
