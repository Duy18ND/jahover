import type { JahoverDb, SavedWord } from './db/schema.ts';

/** Bỏ `?query` và `#hash` (có thể chứa token/định danh); chỉ giữ origin + đường dẫn. URL không phải http(s) → ''. */
export function sanitizeSourceUrl(raw: string): string {
  const text = raw.trim();
  if (!text) return '';
  try {
    const parsed = new URL(text);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
    return `${parsed.origin}${parsed.pathname}`;
  } catch {
    return '';
  }
}

/** Tìm không phân biệt hoa thường trên chữ Nhật, cách đọc, nghĩa, câu ngữ cảnh và nguồn (FR-20). */
export function filterWords(words: readonly SavedWord[], query: string): SavedWord[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return [...words];
  return words.filter((word) =>
    [word.term, word.reading, word.meaning, word.sentence, word.url].some((field) =>
      field.toLowerCase().includes(needle),
    ),
  );
}

export const CSV_COLUMNS = ['Term', 'Reading', 'Meaning', 'Sentence', 'Source', 'SavedAt'] as const;

/**
 * Vô hiệu hóa ô có thể bị bảng tính hiểu là công thức (FR-21): bắt đầu bằng = + - @,
 * bản toàn độ rộng ＝＋－＠ (Excel tiếng Nhật cũng hiểu), hoặc tab/CR/LF (dùng để lách kiểm tra). Thêm dấu nháy đơn phía trước theo khuyến nghị OWASP.
 */
export function neutralizeCell(value: string): string {
  return /^[=+\-@＝＋－＠\t\r\n]/.test(value) ? `'${value}` : value;
}

function csvCell(value: string): string {
  return `"${neutralizeCell(value).replace(/"/g, '""')}"`;
}

/** UTF-8 có BOM để Excel/Anki đọc đúng tiếng Nhật và tiếng Việt; cột cố định, xuống dòng CRLF. */
export function toCsv(words: readonly SavedWord[]): string {
  const rows = words.map((word) =>
    [word.term, word.reading, word.meaning, word.sentence, sanitizeSourceUrl(word.url), new Date(word.createdAt).toISOString()]
      .map(csvCell)
      .join(','),
  );
  return `\uFEFF${[CSV_COLUMNS.join(','), ...rows].join('\r\n')}\r\n`;
}

/** Ngày giờ theo múi giờ máy, dùng tabular-nums khi hiển thị. */
export function formatSavedAt(timestamp: number, locale = 'vi-VN'): string {
  return new Date(timestamp).toLocaleDateString(locale, { day: '2-digit', month: '2-digit', year: 'numeric' });
}

export const BACKUP_APP = 'jahover';
export const BACKUP_FORMAT_VERSION = 1;
export const BACKUP_MAX_BYTES = 5 * 1024 * 1024;
export const BACKUP_MAX_WORDS = 20_000;

export type BackupWord = Omit<SavedWord, 'id'>;

export interface NotebookBackup {
  app: typeof BACKUP_APP;
  formatVersion: typeof BACKUP_FORMAT_VERSION;
  exportedAt: string;
  words: BackupWord[];
}

/** Chuỗi JSON sao lưu Sổ từ; URL luôn được lọc sạch, không xuất `id`. */
export function exportNotebookJson(words: readonly SavedWord[], now = Date.now()): string {
  const backup: NotebookBackup = {
    app: BACKUP_APP,
    formatVersion: BACKUP_FORMAT_VERSION,
    exportedAt: new Date(now).toISOString(),
    words: words.map((word) => ({
      term: word.term,
      reading: word.reading,
      meaning: word.meaning,
      sentence: word.sentence,
      url: sanitizeSourceUrl(word.url),
      createdAt: word.createdAt,
    })),
  };
  return JSON.stringify(backup, null, 2);
}

export type ParseBackupResult =
  | { ok: true; words: BackupWord[]; skippedInvalid: number }
  | { ok: false; error: string };

function textField(value: unknown, max: number, required: boolean): string | null {
  if (value === undefined || value === null) return required ? null : '';
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (required && !trimmed) return null;
  return trimmed.length > max ? null : trimmed;
}

/** Kiểm định chặt tệp sao lưu: sai chữ ký/định dạng → lỗi; mục hỏng chỉ bị đếm và bỏ qua. */
export function parseNotebookBackup(text: string, now = Date.now()): ParseBackupResult {
  if (text.length > BACKUP_MAX_BYTES) return { ok: false, error: 'Tệp sao lưu quá lớn (tối đa 5 MB).' };
  let data: unknown;
  try {
    data = JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch {
    return { ok: false, error: 'Tệp không phải JSON hợp lệ.' };
  }
  const root = typeof data === 'object' && data !== null ? (data as Record<string, unknown>) : null;
  if (!root || root.app !== BACKUP_APP) {
    return { ok: false, error: 'Đây không phải tệp sao lưu của JAHOVER.' };
  }
  if (root.formatVersion !== BACKUP_FORMAT_VERSION) {
    return { ok: false, error: 'Phiên bản định dạng sao lưu không được hỗ trợ.' };
  }
  if (!Array.isArray(root.words)) return { ok: false, error: 'Tệp sao lưu thiếu danh sách từ.' };
  if (root.words.length > BACKUP_MAX_WORDS) {
    return { ok: false, error: `Tệp có quá nhiều mục (tối đa ${BACKUP_MAX_WORDS.toLocaleString('vi-VN')}).` };
  }

  const words: BackupWord[] = [];
  let skippedInvalid = 0;
  for (const item of root.words) {
    const raw = typeof item === 'object' && item !== null ? (item as Record<string, unknown>) : null;
    const term = raw && textField(raw.term, 100, true);
    const reading = raw && textField(raw.reading, 200, false);
    const meaning = raw && textField(raw.meaning, 2000, false);
    const sentence = raw && textField(raw.sentence, 1000, false);
    const url = raw && textField(raw.url, 2048, false);
    const created = raw?.createdAt;
    const createdOk = created === undefined || (typeof created === 'number' && Number.isSafeInteger(created) && created > 0);
    if (!raw || term === null || reading === null || meaning === null || sentence === null || url === null || !createdOk) {
      skippedInvalid++;
      continue;
    }
    words.push({
      term: term as string,
      reading: reading as string,
      meaning: meaning as string,
      sentence: sentence as string,
      url: sanitizeSourceUrl(url as string),
      createdAt: typeof created === 'number' ? created : now,
    });
  }
  return { ok: true, words, skippedInvalid };
}

export interface ImportNotebookResult {
  added: number;
  updated: number;
  skippedDuplicate: number;
}

/** Gộp theo khóa [term+reading]: thêm mới; trùng thì giữ bản máy nếu mới hơn hoặc bằng, ngược lại cập nhật. */
export async function importNotebookWords(db: JahoverDb, words: readonly BackupWord[]): Promise<ImportNotebookResult> {
  const result: ImportNotebookResult = { added: 0, updated: 0, skippedDuplicate: 0 };
  await db.transaction('rw', db.saved_words, async () => {
    for (const incoming of words) {
      const existing = await db.saved_words.where('[term+reading]').equals([incoming.term, incoming.reading]).first();
      if (!existing) {
        await db.saved_words.add({ ...incoming } as SavedWord);
        result.added++;
      } else if (existing.createdAt >= incoming.createdAt) {
        result.skippedDuplicate++;
      } else {
        await db.saved_words.update(existing.id, { ...incoming });
        result.updated++;
      }
    }
  });
  return result;
}

/** Câu thông báo kết quả nhập cho thanh trạng thái. */
export function describeImport(result: ImportNotebookResult, skippedInvalid: number): string {
  const parts = [`Đã nhập ${result.added} từ mới`, `cập nhật ${result.updated} từ`, `bỏ qua ${result.skippedDuplicate} từ trùng`];
  if (skippedInvalid > 0) parts.push(`${skippedInvalid} mục lỗi bị loại`);
  return `${parts.join(', ')}.`;
}
