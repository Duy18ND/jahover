/** Chuyển số bộ thủ Khang Hy (1–214) sang ký tự khối Unicode Kangxi Radicals (U+2F00–U+2FD5). */
export function kangxiRadicalGlyph(radical: number): string | null {
  if (!Number.isInteger(radical) || radical < 1 || radical > 214) return null;
  return String.fromCodePoint(0x2eff + radical);
}

/** Định dạng khối lớp từ KANJIDIC2 (FR-11). Không có dữ liệu thì trả null, không suy đoán. */
export function formatKanjiGrade(grade?: number): string | null {
  if (grade === undefined) return null;
  if (grade >= 1 && grade <= 6) return `Lớp ${grade} (Jōyō)`;
  if (grade === 8) return 'Trung học (Jōyō)';
  if (grade === 9) return 'Jinmeiyō';
  if (grade === 10) return 'Jinmeiyō (biến thể)';
  return null;
}

/** Bỏ danh sách thành phần khi chỉ lặp lại duy nhất chính chữ Kanji đó. */
export function visibleComponents(literal: string, components: readonly string[]): string[] {
  if (components.length === 0) return [];
  if (components.length === 1 && components[0] === literal) return [];
  return [...components];
}
