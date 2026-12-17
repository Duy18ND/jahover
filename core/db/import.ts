import type { DataMeta, KanjiRecord, TermRecord } from '../../tools/data-pipeline/types.ts';
import type { JahoverDb } from './schema.ts';

export interface DictionarySource {
  meta(): Promise<DataMeta>;
  chunk(file: string): Promise<unknown[]>;
}

export type DictionaryStatus =
  | { state: 'importing'; done: number; total: number }
  | { state: 'ready'; version: string }
  | { state: 'error'; message: string };

type Report = (status: DictionaryStatus) => void | Promise<void>;

/**
 * Nạp dữ liệu đóng gói vào IndexedDB theo từng file (FR-01, FR-02).
 * Mỗi file và con trỏ được ghi trong cùng một transaction, nên bị tắt giữa chừng
 * thì lần sau chạy tiếp đúng file còn dở. Không đụng tới sổ từ và cache ngữ pháp.
 */
export async function importDictionary(db: JahoverDb, source: DictionarySource, report: Report = () => {}): Promise<void> {
  const { dictVersion: version, files } = await source.meta();
  if ((await db.meta.get('dictVersion'))?.value === version) {
    await report({ state: 'ready', version });
    return;
  }

  const cursor = (await db.meta.get('importCursor'))?.value as { version: string; next: number } | undefined;
  let next = cursor?.version === version ? cursor.next : 0;
  if (next === 0) {
    await db.transaction('rw', db.terms, db.kanji, db.meta, async () => {
      await db.terms.clear();
      await db.kanji.clear();
      await db.meta.delete('dictVersion');
      await db.meta.put({ key: 'importCursor', value: { version, next: 0 } });
    });
  }

  const chunks = [
    ...files.terms.map((file) => ({ file, table: 'terms' as const })),
    ...files.kanji.map((file) => ({ file, table: 'kanji' as const })),
  ];
  await report({ state: 'importing', done: next, total: chunks.length });

  for (; next < chunks.length; next++) {
    const { file, table } = chunks[next]!;
    // Đọc file trước khi mở transaction: chờ fetch bên trong sẽ làm transaction tự đóng.
    const records = await source.chunk(file);
    await db.transaction('rw', table === 'terms' ? db.terms : db.kanji, db.meta, async () => {
      if (table === 'terms') await db.terms.bulkPut(records as TermRecord[]);
      else await db.kanji.bulkPut(records as KanjiRecord[]);
      await db.meta.put({ key: 'importCursor', value: { version, next: next + 1 } });
    });
    await report({ state: 'importing', done: next + 1, total: chunks.length });
  }

  await db.transaction('rw', db.meta, async () => {
    await db.meta.put({ key: 'dictVersion', value: version });
    await db.meta.delete('importCursor');
  });
  await report({ state: 'ready', version });
}

/** Trả về hàm `ensure`: nhiều nơi gọi cùng lúc chỉ tạo một lần nạp; lỗi thì lần sau thử lại. */
export function createDictionaryLoader(db: JahoverDb, source: DictionarySource, report: Report = () => {}) {
  let running: Promise<void> | null = null;
  return function ensure(): Promise<void> {
    running ??= importDictionary(db, source, report)
      .catch((error: unknown) => report({ state: 'error', message: error instanceof Error ? error.message : String(error) }))
      .finally(() => {
        running = null;
      });
    return running;
  };
}
