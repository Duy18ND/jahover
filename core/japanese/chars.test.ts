import { describe, expect, it } from 'vitest';
import { containsJapanese } from './chars';

describe('containsJapanese', () => {
  it.each(['たべる', 'カタカナ', 'ｱｲｳ', '漢字', '人々', 'abc 日本'])('nhận %s', (text) => {
    expect(containsJapanese(text)).toBe(true);
  });

  it.each(['', 'hello', 'Tiếng Việt', '123 !?'])('bỏ qua "%s"', (text) => {
    expect(containsJapanese(text)).toBe(false);
  });
});
