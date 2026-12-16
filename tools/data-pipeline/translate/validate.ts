import type { Item } from './items.ts';

const JAPANESE = /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u;
const MAX_GLOSS_LENGTH = 120;
const MAX_GLOSSES = 6;

const hasVietnameseMark = (text: string) => /[đĐ]|[\u0300-\u036f]/.test(text.normalize('NFD'));

export interface Checked {
  vi: string[][];
  /** Có lỗi thì không được lưu, phải dịch lại. */
  errors: string[];
  /** Đáng ngờ nhưng có thể đúng (ví dụ "ti vi"); hiện ở bảng chấm. */
  warnings: string[];
}

export function checkTranslation(item: Item, raw: unknown): Checked {
  const bad = (message: string): Checked => ({ vi: [], errors: [message], warnings: [] });
  if (!Array.isArray(raw) || raw.some((s) => !Array.isArray(s) || s.some((g) => typeof g !== 'string'))) {
    return bad('sai kiểu dữ liệu');
  }
  const vi = (raw as string[][]).map((sense) => [...new Set(sense.map((g) => g.normalize('NFC').trim()).filter(Boolean))]);
  if (vi.length !== item.senses.length) return bad(`có ${vi.length} nghĩa, cần ${item.senses.length}`);

  const errors: string[] = [];
  const warnings: string[] = [];
  vi.forEach((sense, i) => {
    const at = `nghĩa ${i + 1}`;
    if (!sense.length) errors.push(`${at}: trống`);
    if (sense.length > MAX_GLOSSES) errors.push(`${at}: quá ${MAX_GLOSSES} cách nói`);
    for (const gloss of sense) {
      if (JAPANESE.test(gloss)) errors.push(`${at}: còn chữ Nhật/Hán`);
      if (gloss.length > MAX_GLOSS_LENGTH) errors.push(`${at}: quá dài`);
    }
    if (sense.length && !sense.some(hasVietnameseMark)) warnings.push(`${at}: không có dấu tiếng Việt`);
    const english = new Set(item.senses[i]!.en.map((g) => g.toLowerCase()));
    if (sense.some((gloss) => english.has(gloss.toLowerCase()))) warnings.push(`${at}: giống hệt tiếng Anh`);
  });
  return { vi, errors, warnings };
}
