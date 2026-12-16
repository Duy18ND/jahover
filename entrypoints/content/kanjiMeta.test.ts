import { describe, expect, it } from 'vitest';
import { formatKanjiGrade, kangxiRadicalGlyph, visibleComponents } from './kanjiMeta.ts';

describe('kanjiMeta — định dạng trường Kanji (FR-10, FR-11)', () => {
  it('ánh xạ chính xác số bộ thủ Khang Hy 1–214 và bỏ qua giá trị ngoài miền', () => {
    expect(kangxiRadicalGlyph(1)).toBe('\u2F00');   // ⼀
    expect(kangxiRadicalGlyph(149)).toBe('\u2F94'); // ⾔
    expect(kangxiRadicalGlyph(184)).toBe('\u2FB7'); // ⾷
    expect(kangxiRadicalGlyph(212)).toBe('\u2FD3'); // ⿓
    expect(kangxiRadicalGlyph(214)).toBe('\u2FD5'); // ⿕
    expect(kangxiRadicalGlyph(0)).toBeNull();
    expect(kangxiRadicalGlyph(215)).toBeNull();
    expect(kangxiRadicalGlyph(1.5)).toBeNull();
  });

  it('định dạng đúng khối lớp KANJIDIC2 và trả null khi thiếu dữ liệu', () => {
    expect(formatKanjiGrade(1)).toBe('Lớp 1 (Jōyō)');
    expect(formatKanjiGrade(6)).toBe('Lớp 6 (Jōyō)');
    expect(formatKanjiGrade(8)).toBe('Trung học (Jōyō)');
    expect(formatKanjiGrade(9)).toBe('Jinmeiyō');
    expect(formatKanjiGrade(10)).toBe('Jinmeiyō (biến thể)');
    expect(formatKanjiGrade(undefined)).toBeNull();
    expect(formatKanjiGrade(7)).toBeNull();
  });

  it('ẩn thành phần khi chỉ chứa chính chữ Kanji gốc', () => {
    expect(visibleComponents('食', ['食'])).toEqual([]);
    expect(visibleComponents('語', ['言', '口', '五'])).toEqual(['言', '口', '五']);
    expect(visibleComponents('龍', [])).toEqual([]);
  });
});
