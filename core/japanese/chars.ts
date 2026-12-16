const JAPANESE = /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}々]/u;

export function containsJapanese(text: string): boolean {
  return JAPANESE.test(text);
}
