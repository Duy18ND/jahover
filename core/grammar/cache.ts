import type { GrammarCacheEntry, JahoverDb } from '../db/schema.ts';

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
