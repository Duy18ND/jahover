import type { KanjiRecord, TermRecord } from '../types.ts';
import { selectItems, type Translation } from './items.ts';
import { sourceHash } from './prompt.ts';

export function parseTranslations(jsonl: string): Map<string, Translation> {
  const store = new Map<string, Translation>();
  // Dòng sau đè dòng trước: mục dịch lại được nối vào cuối file.
  for (const line of jsonl.split('\n')) {
    if (!line.trim()) continue;
    const row = JSON.parse(line) as Translation;
    store.set(row.key, row);
  }
  return store;
}

/**
 * Ghi nghĩa tiếng Việt vào bản ghi từ điển trước khi đóng gói (T010).
 * Bản dịch của dữ liệu nguồn cũ (JMdict đã đổi) hoặc prompt cũ bị bỏ qua để khỏi gán nhầm nghĩa.
 * Trả về số mục đã ghép.
 */
export function applyTranslations(terms: TermRecord[], kanji: KanjiRecord[], store: Map<string, Translation>): number {
  const items = selectItems(terms, kanji);
  const fresh = new Map(
    [...items.terms, ...items.kanji].flatMap((item) => {
      const row = store.get(item.key);
      return row?.source === sourceHash(item) ? [[item.key, row.vi] as const] : [];
    }),
  );
  for (const term of terms) {
    fresh.get(`t:${term.id}`)?.forEach((vi, i) => (term.senses[i]!.vi = vi));
  }
  for (const record of kanji) {
    const vi = fresh.get(`k:${record.literal}`)?.[0];
    if (vi) record.meaningsVi = vi;
  }
  return fresh.size;
}
