import { describe, expect, it } from 'vitest';
import type { KanjiRecord, TermRecord } from '../../tools/data-pipeline/types.ts';
import {
  composePhraseOffline,
  deriveWordHanViet,
  extractUniqueKanji,
  mergeStudyVocabulary,
  primaryHanViet,
  scanSentenceVocabularyOffline,
} from './study.ts';

function fakeKanji(literal: string, hanViet: string, meaningsVi: string[] = []): KanjiRecord {
  return {
    literal,
    hanViet: [hanViet],
    on: [],
    kun: [],
    meaningsEn: [],
    meaningsVi,
    strokes: 8,
    radical: 72,
    components: [],
    compounds: [],
  };
}

const KANJI_MAP = new Map<string, KanjiRecord>([
  ['明', fakeKanji('明', 'MINH', ['sáng'])],
  ['日', fakeKanji('日', 'NHẬT', ['ngày'])],
  ['新', fakeKanji('新', 'TÂN', ['mới'])],
  ['商', fakeKanji('商', 'THƯƠNG', ['buôn bán'])],
  ['品', fakeKanji('品', 'PHẨM', ['vật phẩm'])],
  ['人', fakeKanji('人', 'NHÂN', ['người'])],
  ['食', fakeKanji('食', 'THỰC', ['ăn'])],
]);

describe('extractUniqueKanji & deriveWordHanViet', () => {
  it('trích chữ Hán duy nhất đúng thứ tự xuất hiện và bỏ qua kana / ký tự lặp 々', () => {
    expect(extractUniqueKanji('明日の新商品と明日の人々')).toEqual(['明', '日', '新', '商', '品', '人']);
  });

  it('ghép đúng Âm Hán–Việt viết hoa, kể cả từ có okurigana và dấu lặp 々', () => {
    expect(deriveWordHanViet('明日', KANJI_MAP)).toBe('MINH NHẬT');
    expect(deriveWordHanViet('新商品', KANJI_MAP)).toBe('TÂN THƯƠNG PHẨM');
    expect(deriveWordHanViet('人々', KANJI_MAP)).toBe('NHÂN NHÂN');
    expect(deriveWordHanViet('食べる', KANJI_MAP)).toBe('THỰC');
    expect(deriveWordHanViet('これから', KANJI_MAP)).toBe('');
    expect(primaryHanViet('会', ['cối', 'hội'])).toBe('HỘI');
    expect(primaryHanViet('会', ['cối'])).toBe('HỘI');
    expect(primaryHanViet('参', ['sâm', 'tham'])).toBe('THAM');
    expect(primaryHanViet('時', ['thì', 'thời'])).toBe('THỜI');
  });
});

describe('scanSentenceVocabularyOffline & mergeStudyVocabulary', () => {
  const TERMS: TermRecord[] = [
    { id: 1, kanji: ['明日'], kana: ['あした'], priority: 50, senses: [{ pos: ['n', 'adv'], en: ['tomorrow'], vi: ['ngày mai'] }] },
    { id: 2, kanji: ['食べる'], kana: ['たべる'], priority: 60, senses: [{ pos: ['v1', 'vt'], en: ['to eat'], vi: ['ăn'] }] },
  ];

  const find = async (forms: string[]) =>
    TERMS.filter((t) => forms.some((f) => t.kanji.includes(f) || t.kana.includes(f)));

  it('quét từ vựng offline kèm khôi phục thể chia, Romaji và Hán–Việt', async () => {
    const out = await scanSentenceVocabularyOffline('明日食べた。', find, KANJI_MAP);
    expect(out).toHaveLength(2);
    expect(out[0]).toMatchObject({
      surface: '明日',
      baseForm: '明日',
      reading: 'あした',
      romaji: 'ashita',
      hanViet: 'MINH NHẬT',
      meaning: 'ngày mai',
      source: 'dict',
    });
    expect(out[1]).toMatchObject({
      surface: '食べた',
      baseForm: '食べる',
      reading: 'たべる',
      romaji: 'taberu',
      hanViet: 'THỰC',
      meaning: 'ăn',
      source: 'dict',
    });
  });

  it('ưu tiên nghĩa ngữ cảnh của AI, đính kèm Hán–Việt offline và bù từ chữ Hán còn thiếu', async () => {
    const offline = await scanSentenceVocabularyOffline('明日食べた。', find, KANJI_MAP);
    const merged = mergeStudyVocabulary(
      [{ word: '食べた', baseForm: '食べる', reading: 'たべた', pos: 'Động từ nhóm 2 · quá khứ', meaning: 'đã ăn' }],
      offline,
      KANJI_MAP,
    );
    expect(merged).toHaveLength(2);
    expect(merged[0]).toMatchObject({
      surface: '食べた',
      baseForm: '食べる',
      romaji: 'tabeta',
      hanViet: 'THỰC',
      meaning: 'đã ăn',
      source: 'ai',
    });
    expect(merged[1]).toMatchObject({
      surface: '明日',
      hanViet: 'MINH NHẬT',
      source: 'dict',
    });
  });

  it('composePhraseOffline ghép đúng cụm から5 → から5 / kara5 / từ 5', async () => {
    const termsWithKara: TermRecord[] = [
      ...TERMS,
      { id: 3, kanji: [], kana: ['から'], priority: 80, senses: [{ pos: ['prt'], en: ['from'], vi: ['từ'] }] },
    ];
    const findKara = async (forms: string[]) =>
      termsWithKara.filter((t) => forms.some((f) => t.kanji.includes(f) || t.kana.includes(f)));
    const phrase = await composePhraseOffline('から5', findKara, KANJI_MAP);
    expect(phrase).toMatchObject({
      text: 'から5',
      reading: 'から5',
      romaji: 'kara5',
      glossVi: 'từ 5',
    });
  });

  it('giữ nguyên từ Katakana liền mạch và không gộp trợ từ Hiragana với Katakana hay kính ngữ お+Kanji', async () => {
    const trickyTerms: TermRecord[] = [
      { id: 10, kanji: [], kana: ['プレミア'], priority: 50, senses: [{ pos: ['n'], en: ['premiere'], vi: ['công chiếu'] }] },
      { id: 11, kanji: ['虎'], kana: ['とら'], priority: 50, senses: [{ pos: ['n'], en: ['tiger'], vi: ['con hổ'] }] },
      { id: 12, kanji: [], kana: ['ラジオ'], priority: 60, senses: [{ pos: ['n'], en: ['radio'], vi: ['đài phát thanh'] }] },
      { id: 13, kanji: ['鳰'], kana: ['にお'], priority: 20, senses: [{ pos: ['n'], en: ['little grebe'] }] },
      { id: 14, kanji: ['住まい'], kana: ['すまい'], priority: 50, senses: [{ pos: ['n'], en: ['residence'], vi: ['nơi cư trú'] }] },
    ];
    const findTricky = async (forms: string[]) =>
      trickyTerms.filter((t) => forms.some((f) => t.kanji.includes(f) || t.kana.includes(f)));

    const phrase = await composePhraseOffline('プレミアムとラジオにお住まい', findTricky, KANJI_MAP);
    expect(phrase.reading).toBe('プレミアムとラジオにおすまい');
    expect(phrase.romaji).toBe('puremiamu to rajio ni o sumai');
    expect(phrase.vocab.map((v) => v.baseForm)).toEqual(['ラジオ', '住まい']);
  });
});
