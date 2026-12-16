const JAPANESE = /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}々]/u;
const KANJI = /[\p{Script=Han}々]/u;

export function containsJapanese(text: string): boolean {
  return JAPANESE.test(text);
}

/** Kiểm tra chuỗi có chứa chữ Hán hay không (dùng để quyết định bật furigana). */
export function containsKanji(text: string): boolean {
  return KANJI.test(text);
}
