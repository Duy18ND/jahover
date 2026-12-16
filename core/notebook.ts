import type { SavedWord } from './db/schema.ts';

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
    [word.term, word.reading, word.meaning, word.sentence, word.url, new Date(word.createdAt).toISOString()]
      .map(csvCell)
      .join(','),
  );
  return `\uFEFF${[CSV_COLUMNS.join(','), ...rows].join('\r\n')}\r\n`;
}

/** Ngày giờ theo múi giờ máy, dùng tabular-nums khi hiển thị. */
export function formatSavedAt(timestamp: number, locale = 'vi-VN'): string {
  return new Date(timestamp).toLocaleDateString(locale, { day: '2-digit', month: '2-digit', year: 'numeric' });
}
