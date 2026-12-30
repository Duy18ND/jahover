import type { GrammarCacheEntry, JahoverDb } from '../db/schema.ts';
import { parseGrammar, type GrammarResult } from './prompt.ts';

export const MAX_CACHE_ENTRIES = 500;

/** Hai lần bôi đen cùng một câu có thể lệch khoảng trắng hoặc dạng toàn/nửa độ rộng. */
export function normalizeSentence(sentence: string): string {
  return sentence.normalize('NFKC').replace(/\s+/g, ' ').trim();
}

/** SHA-256 của câu đã chuẩn hóa + model + phiên bản prompt (FR-16). */
export async function grammarCacheKey(sentence: string, model: string, promptVersion: string): Promise<string> {
  // Mảng JSON để ranh giới giữa ba phần không bị nhập nhằng.
  const input = JSON.stringify([normalizeSentence(sentence), model, promptVersion]);
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** Đọc cache và đánh dấu vừa dùng. */
export async function readGrammarCache(
  db: JahoverDb,
  hash: string,
  now = Date.now(),
): Promise<GrammarCacheEntry | null> {
  const entry = await db.grammar_cache.get(hash);
  if (!entry) return null;
  await db.grammar_cache.update(hash, { lastUsed: now });
  return { ...entry, lastUsed: now };
}

/** Ghi một mục rồi xóa các mục lâu không dùng nhất khi vượt giới hạn. */
export async function writeGrammarCache(
  db: JahoverDb,
  entry: GrammarCacheEntry,
  limit = MAX_CACHE_ENTRIES,
): Promise<void> {
  await db.transaction('rw', db.grammar_cache, async () => {
    await db.grammar_cache.put(entry);
    const excess = (await db.grammar_cache.count()) - limit;
    if (excess > 0) {
      const stale = await db.grammar_cache.orderBy('lastUsed').limit(excess).primaryKeys();
      await db.grammar_cache.bulkDelete(stale);
    }
  });
}

export interface GrammarHistoryItem {
  hash: string;
  sentence: string;
  result: GrammarResult;
  model: string;
  lastUsed: number;
}

/** Các câu đã phân tích gần nhất; bỏ bản ghi hỏng hoặc theo cấu trúc prompt cũ không còn hợp lệ. */
export async function listGrammarHistory(db: JahoverDb, limit = 50): Promise<GrammarHistoryItem[]> {
  const entries = await db.grammar_cache.orderBy('lastUsed').reverse().limit(limit * 2).toArray();
  const items: GrammarHistoryItem[] = [];
  for (const entry of entries) {
    if (items.length >= limit) break;
    let result: GrammarResult | null = null;
    try {
      result = parseGrammar(JSON.stringify(entry.result), entry.sentence);
    } catch {
      result = null;
    }
    if (result) {
      items.push({ hash: entry.hash, sentence: entry.sentence, result, model: entry.model, lastUsed: entry.lastUsed });
    }
  }
  return items;
}

export async function deleteGrammarHistoryEntry(db: JahoverDb, hash: string): Promise<void> {
  await db.grammar_cache.delete(hash);
}

/** Tìm không phân biệt hoa thường theo câu gốc và bản dịch tự nhiên. */
export function filterGrammarHistory(items: readonly GrammarHistoryItem[], query: string): GrammarHistoryItem[] {
  const needle = query.normalize('NFKC').trim().toLowerCase();
  if (!needle) return [...items];
  return items.filter(
    (item) =>
      item.sentence.normalize('NFKC').toLowerCase().includes(needle) ||
      item.result.natural.toLowerCase().includes(needle),
  );
}
