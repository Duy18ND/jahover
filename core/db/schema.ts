import Dexie, { type EntityTable, type Table } from 'dexie';
import type { KanjiRecord, TermRecord } from '../../tools/data-pipeline/types.ts';

export interface SavedWord {
  id: number;
  term: string;
  reading: string;
  meaning: string;
  sentence: string;
  url: string;
  createdAt: number;
}

export interface GrammarCacheEntry {
  hash: string;
  sentence: string;
  result: unknown;
  model: string;
  promptVersion: string;
  createdAt: number;
  lastUsed: number;
}

export type MetaEntry =
  | { key: 'dictVersion'; value: string }
  /** Đang nạp bản `version`; `next` là số file đã ghi xong. */
  | { key: 'importCursor'; value: { version: string; next: number } };

export type JahoverDb = Dexie & {
  terms: EntityTable<TermRecord, 'id'>;
  kanji: EntityTable<KanjiRecord, 'literal'>;
  saved_words: EntityTable<SavedWord, 'id'>;
  grammar_cache: EntityTable<GrammarCacheEntry, 'hash'>;
  meta: Table<MetaEntry, MetaEntry['key']>;
};

/** Lược đồ theo SRS 6.1. Đổi chỉ mục thì thêm version mới, không sửa version cũ. */
export function createDb(name = 'jahover'): JahoverDb {
  const db = new Dexie(name, { chromeTransactionDurability: 'relaxed' }) as JahoverDb;
  db.version(1).stores({
    terms: 'id, *kanji, *kana',
    kanji: 'literal',
    saved_words: '++id, &[term+reading], createdAt',
    grammar_cache: 'hash, lastUsed',
    meta: 'key',
  });
  return db;
}
