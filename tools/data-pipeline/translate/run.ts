import type { Reply } from './gemini.ts';
import type { Item, Translation } from './items.ts';
import { sourceHash } from './prompt.ts';
import { checkTranslation } from './validate.ts';

/** Lô lỗi được dịch lại với kích thước nhỏ dần. */
const RETRY_SIZES = [5, 1];

export async function translateItems(options: {
  items: Item[];
  batchSize: number;
  translate: (items: Item[]) => Promise<Reply>;
  /** Được gọi ngay sau mỗi lô để dừng giữa chừng không mất kết quả. */
  save: (translations: Translation[]) => Promise<void>;
  onProgress?: (done: number, total: number) => void;
}): Promise<{ failed: { key: string; errors: string[] }[] }> {
  const { items, batchSize, translate, save, onProgress } = options;
  let pending = items;
  let done = 0;
  const errors = new Map<string, string[]>();

  for (const size of [batchSize, ...RETRY_SIZES]) {
    const rejected: Item[] = [];
    for (let start = 0; start < pending.length; start += size) {
      const batch = pending.slice(start, start + size);
      const { model, rows } = await translate(batch);
      const byKey = new Map(rows.map((row) => [row.key, row.senses]));
      const accepted: Translation[] = [];
      for (const item of batch) {
        const checked = byKey.has(item.key)
          ? checkTranslation(item, byKey.get(item.key))
          : { vi: [], errors: ['model bỏ sót mục này'] };
        if (checked.errors.length) {
          errors.set(item.key, checked.errors);
          rejected.push(item);
        } else {
          accepted.push({ key: item.key, source: sourceHash(item), model, vi: checked.vi });
        }
      }
      if (accepted.length) await save(accepted);
      done += accepted.length;
      onProgress?.(done, items.length);
    }
    pending = rejected;
    if (!pending.length) break;
  }
  return { failed: pending.map(({ key }) => ({ key, errors: errors.get(key)! })) };
}
