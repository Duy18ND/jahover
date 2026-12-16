import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { DataMeta, TermRecord } from '../../tools/data-pipeline/types.ts';
import { createDictionaryLoader, importDictionary, type DictionarySource, type DictionaryStatus } from './import.ts';
import { createDb, type JahoverDb } from './schema.ts';

const term = (id: number, word: string): TermRecord => ({ id, kanji: [word], kana: [`よみ${id}`], senses: [], priority: 0 });

function source(version: string, data: Record<string, unknown[]>) {
  const meta: DataMeta = {
    dictVersion: version, license: '', sources: [], counts: {},
    files: { terms: Object.keys(data).filter((f) => f.startsWith('t')), kanji: Object.keys(data).filter((f) => f.startsWith('k')) },
  };
  return { meta: vi.fn(async () => meta), chunk: vi.fn(async (file: string) => data[file]!) } satisfies DictionarySource;
}

const V1 = { 't-0': [term(1, '食べる')], 't-1': [term(2, '学校')], 'k-0': [{ literal: '食' }] };

let db: JahoverDb;
let counter = 0;
const open = () => (db = createDb(`test-${counter++}`));
afterEach(() => db.delete());

describe('importDictionary', () => {
  it('nạp đủ, báo tiến trình và tra được theo chỉ mục multiEntry', async () => {
    const statuses: DictionaryStatus[] = [];
    await importDictionary(open(), source('v1', V1), (s) => void statuses.push(s));
    expect(await db.terms.where('kanji').equals('学校').primaryKeys()).toEqual([2]);
    expect(await db.terms.where('kana').equals('よみ1').count()).toBe(1);
    expect(await db.kanji.count()).toBe(1);
    expect(await db.meta.toArray()).toEqual([{ key: 'dictVersion', value: 'v1' }]);
    expect(statuses.at(0)).toEqual({ state: 'importing', done: 0, total: 3 });
    expect(statuses.at(-1)).toEqual({ state: 'ready', version: 'v1' });
  });

  it('bị ngắt giữa chừng thì chạy tiếp từ file còn dở', async () => {
    const broken = source('v1', V1);
    broken.chunk.mockImplementationOnce(async () => V1['t-0']).mockImplementationOnce(async () => {
      throw new Error('SW bị tắt');
    });
    await expect(importDictionary(open(), broken)).rejects.toThrow('SW bị tắt');
    expect(await db.meta.get('dictVersion')).toBeUndefined();

    const resumed = source('v1', V1);
    await importDictionary(db, resumed);
    expect(resumed.chunk.mock.calls.map(([file]) => file)).toEqual(['t-1', 'k-0']);
    expect(await db.terms.count()).toBe(2);
  });

  it('cùng phiên bản thì không đọc file nào', async () => {
    await importDictionary(open(), source('v1', V1));
    const again = source('v1', V1);
    await importDictionary(db, again);
    expect(again.chunk).not.toHaveBeenCalled();
  });

  it('phiên bản mới thay terms và kanji, giữ sổ từ', async () => {
    await importDictionary(open(), source('v1', V1));
    await db.saved_words.add({ term: '学校', reading: 'がっこう', meaning: 'trường', sentence: '', url: '', createdAt: 1 } as never);
    await importDictionary(db, source('v2', { 't-0': [term(9, '新')] }));
    expect(await db.terms.toCollection().primaryKeys()).toEqual([9]);
    expect(await db.kanji.count()).toBe(0);
    expect(await db.saved_words.count()).toBe(1);
  });

  it('bản mới đến khi bản cũ còn nạp dở thì bỏ dữ liệu dở', async () => {
    const broken = source('v1', V1);
    broken.chunk.mockImplementationOnce(async () => V1['t-0']).mockImplementationOnce(async () => {
      throw new Error('ngắt');
    });
    await expect(importDictionary(open(), broken)).rejects.toThrow();
    await importDictionary(db, source('v2', { 't-0': [term(9, '新')] }));
    expect(await db.terms.toCollection().primaryKeys()).toEqual([9]);
  });
});

describe('createDictionaryLoader', () => {
  it('gọi đồng thời chỉ nạp một lần; lỗi được báo và lần sau thử lại', async () => {
    const statuses: DictionaryStatus[] = [];
    const src = source('v1', V1);
    src.meta.mockRejectedValueOnce(new Error('thiếu file'));
    const ensure = createDictionaryLoader(open(), src, (s) => void statuses.push(s));

    await Promise.all([ensure(), ensure()]);
    expect(statuses).toEqual([{ state: 'error', message: 'thiếu file' }]);

    await Promise.all([ensure(), ensure()]);
    expect(src.meta).toHaveBeenCalledTimes(2);
    expect(await db.terms.count()).toBe(2);
  });
});
