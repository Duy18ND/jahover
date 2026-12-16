import { describe, expect, it } from 'vitest';
import { containsJapanese, containsKanji } from './chars';

describe('containsJapanese', () => {
  it.each(['たべる', 'カタカナ', 'ｱｲｳ', '漢字', '人々', 'abc 日本'])('nhận %s', (text) => {
    expect(containsJapanese(text)).toBe(true);
  });

  it.each(['', 'hello', 'Tiếng Việt', '123 !?'])('bỏ qua "%s"', (text) => {
    expect(containsJapanese(text)).toBe(false);
  });
});

describe('containsKanji', () => {
  it.each(['漢字', '食べる', '締め切りが', '人々', '休む'])('nhận chữ Hán trong %s', (text) => {
    expect(containsKanji(text)).toBe(true);
  });

  it.each(['', 'たべる', 'カタカナ', 'ので、', 'hello 123', '！？'])('bỏ qua "%s"', (text) => {
    expect(containsKanji(text)).toBe(false);
  });
});
