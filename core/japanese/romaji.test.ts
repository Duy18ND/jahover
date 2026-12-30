import { describe, expect, it } from 'vitest';
import { buildSentenceReading, buildSentenceRomaji, kanaToRomaji } from './romaji.ts';

describe('kanaToRomaji', () => {
  it.each([
    ['あした', 'ashita'],
    ['しんしょうひん', 'shinshouhin'],
    ['かいぎしつ', 'kaigishitsu'],
    ['いっかげつ', 'ikkagetsu'],
    ['まっちゃ', 'matcha'],
    ['ほんや', "hon'ya"],
    ['げんいん', "gen'in"],
    ['コーヒー', 'koohii'],
    ['パーティー', 'paatii'],
    ['ファイル', 'fairu'],
  ])('chuyển đúng %s → %s', (kana, expected) => {
    expect(kanaToRomaji(kana)).toBe(expected);
  });
});

describe('buildSentenceReading & buildSentenceRomaji', () => {
  const chunks = [
    { text: '明日の', reading: 'あしたの' },
    { text: '会議は、', reading: 'かいぎは' },
    { text: '「大会議室」へ', reading: 'だいかいぎしつへ' },
    { text: '変更します。', reading: 'へんこうします' },
  ];

  it('ghép phiên âm Hiragana cả câu có giữ dấu câu gốc và khoảng tách cụm', () => {
    expect(buildSentenceReading(chunks)).toBe('あしたの かいぎは、 「だいかいぎしつ」へ へんこうします。');
  });

  it('chuyển trợ từ は → wa, へ → e và tách trợ từ sau danh từ Hán tự nhưng giữ nguyên 母 (haha)', () => {
    expect(buildSentenceRomaji(chunks)).toBe('ashita no kaigi wa, "daikaigishitsu" e henkoushimasu.');
    expect(buildSentenceRomaji([{ text: '母は', reading: 'ははは' }])).toBe('haha wa');
  });
});
