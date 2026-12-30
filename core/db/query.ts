import type { KanjiRecord, TermRecord } from '../../tools/data-pipeline/types.ts';
import type { SaveWordPayload, SaveWordResult } from '../messages.ts';
import type { JahoverDb } from './schema.ts';

/**
 * Chuỗi thuần kana (không kèm Kanji, Latin hay dấu ＆).
 * Đã kiểm chứng trên toàn bộ 219.524 mục JMdict: không có mục `kanji` nào khớp mẫu này,
 * nên tách riêng hai nhóm giúp giảm một nửa số lần dò chỉ mục IndexedDB.
 */
const PURE_KANA = /^[\p{Script=Hiragana}\p{Script=Katakana}ー・]+$/u;

/** Từ điển sẵn sàng khi đã có dictVersion và không còn con trỏ nạp dở (FR-01). */
export async function isDictionaryReady(db: JahoverDb): Promise<boolean> {
  const [version, cursor] = await db.transaction('r', db.meta, () =>
    Promise.all([db.meta.get('dictVersion'), db.meta.get('importCursor')]),
  );
  return version !== undefined && cursor === undefined;
}

/**
 * Truy vấn một lượt theo chỉ mục multiEntry `kanji` và `kana` (SRS 5.2, NFR-01).
 * Dùng song song `.equals(form)` (IDBIndex.getAll) trong cùng một transaction đọc thay vì
 * `.anyOf()` (mở cursor quét dải rộng Hiragana–Katakana), giúp p95 giảm từ ~73 ms xuống ~2 ms.
 */
export async function findTerms(db: JahoverDb, forms: string[]): Promise<TermRecord[]> {
  if (!forms.length) return [];

  const hits = await db.transaction('r', db.terms, () =>
    Promise.all(
      forms.map((form) =>
        db.terms
          .where(PURE_KANA.test(form) ? 'kana' : 'kanji')
          .equals(form)
          .toArray(),
      ),
    ),
  );

  const unique = new Map<number, TermRecord>();
  for (const list of hits) {
    for (const term of list) unique.set(term.id, term);
  }
  return [...unique.values()];
}

/** Tra chi tiết một chữ Kanji theo khóa chính `literal` (FR-10). */
export async function getKanji(db: JahoverDb, literal: string): Promise<KanjiRecord | null> {
  return (await db.kanji.get(literal)) ?? null;
}

/** Tra hàng loạt chữ Kanji trong một lượt đọc IndexedDB duy nhất (phục vụ badge Hán–Việt & lưới Chữ Hán). */
export async function getKanjiBatch(db: JahoverDb, literals: readonly string[]): Promise<KanjiRecord[]> {
  if (!literals.length) return [];
  const unique = Array.from(new Set(literals));
  const rows = await db.kanji.bulkGet(unique);
  return rows.filter((row): row is KanjiRecord => row !== undefined);
}

/**
 * Lưu từ vào sổ từ cục bộ (FR-19).
 * Nếu trùng `[term+reading]` thì cập nhật nghĩa, câu ngữ cảnh, URL và thời điểm mới nhất.
 */
export async function saveWord(db: JahoverDb, input: SaveWordPayload, now = Date.now()): Promise<SaveWordResult> {
  return db.transaction('rw', db.saved_words, async () => {
    const existing = await db.saved_words
      .where('[term+reading]')
      .equals([input.term, input.reading])
      .first();

    if (existing) {
      await db.saved_words.update(existing.id, {
        meaning: input.meaning,
        sentence: input.sentence,
        url: input.url,
        createdAt: now,
      });
      return { id: existing.id, updated: true };
    }

    const id = await db.saved_words.add({
      term: input.term,
      reading: input.reading,
      meaning: input.meaning,
      sentence: input.sentence,
      url: input.url,
      createdAt: now,
    } as never);
    return { id, updated: false };
  });
}
