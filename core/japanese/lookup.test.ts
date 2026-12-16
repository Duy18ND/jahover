import { describe, expect, it, vi } from 'vitest';
import type { TermRecord } from '../../tools/data-pipeline/types.ts';
import { lookup, type FindTerms } from './lookup.ts';

let nextId = 1;
const word = (kanji: string, kana: string, pos: string, priority = 50): TermRecord => ({
  id: nextId++,
  kanji: kanji ? [kanji] : [],
  kana: kana.split('/'),
  senses: [{ pos: pos.split('/'), en: [] }],
  priority,
});
/** Từ có chữ Kanji nhưng thường viết bằng kana. */
const uk = (...args: Parameters<typeof word>): TermRecord => {
  const term = word(...args);
  term.senses[0]!.misc = ['uk'];
  return term;
};

const TERMS = [
  word('食べる', 'たべる', 'v1'), word('起きる', 'おきる', 'v1'), word('忘れる', 'わすれる', 'v1'),
  word('買う', 'かう', 'v5u'), word('言う', 'いう', 'v5u'), word('書く', 'かく', 'v5k'), word('泳ぐ', 'およぐ', 'v5g'),
  word('話す', 'はなす', 'v5s'), word('待つ', 'まつ', 'v5t'), word('死ぬ', 'しぬ', 'v5n'), word('遊ぶ', 'あそぶ', 'v5b'),
  word('読む', 'よむ', 'v5m'), word('帰る', 'かえる', 'v5r'), word('知る', 'しる', 'v5r'), word('行く', 'いく/ゆく', 'v5k-s'),
  word('問う', 'とう', 'v5u-s'), uk('有る', 'ある', 'v5r-i'), uk('為る', 'する', 'vs-i'), word('来る', 'くる', 'vk'),
  word('勉強', 'べんきょう', 'n/vs'), word('愛する', 'あいする', 'vs-s'), word('論ずる', 'ろんずる', 'vz'),
  uk('呉れる', 'くれる', 'v1-s'), uk('下さる', 'くださる', 'v5aru'), word('', 'いらっしゃる', 'v5aru'), uk('御座る', 'ござる', 'v5aru'),
  word('高い', 'たかい', 'adj-i'), word('寒い', 'さむい', 'adj-i'), word('良い', 'よい', 'adj-i'), uk('無い', 'ない', 'adj-i'),
  word('静か', 'しずか', 'adj-na'), word('学校', 'がっこう', 'n'), word('時々', 'ときどき', 'adv'), word('', 'ガラス', 'n'),
  word('Ｔシャツ', 'ティーシャツ', 'n'), word('着る', 'きる', 'v1'), word('切る', 'きる', 'v5r'),
];

const find: FindTerms = async (forms) => TERMS.filter((t) => [...t.kanji, ...t.kana].some((f) => forms.includes(f)));

// Mỗi dòng là "dạng từ điển: các dạng chia". Phải khớp cả chuỗi, không chỉ phần đầu.
const CONJUGATIONS = `
食べる: 食べる 食べ 食べない 食べなかった 食べなくて 食べなければ 食べないで 食べず 食べずに 食べぬ 食べます 食べました 食べません 食べませんでした 食べましょう 食べて 食べた 食べたら 食べたり 食べれば 食べよう 食べろ 食べよ 食べるな 食べられる 食べられない 食べられなかった 食べれる 食べさせる 食べさせられる 食べさせられたくなかった 食べたい 食べたくない 食べたかった 食べたがる 食べている 食べていた 食べてる 食べてた 食べていません 食べてしまった 食べちゃった 食べておく 食べとく 食べてみたい 食べてください 食べなさい 食べながら 食べすぎる 食べ過ぎた 食べやすい 食べにくかった 食べそう 食べなきゃ 食べなくちゃ 食べねえ 食べまい 食べてから 食べても 食べては 食べてほしい 食べないでください 食べてくれました
起きる: 起きた 起きて 起きられない
忘れる: 忘れちゃう 忘れないで 忘れました
買う: 買わない 買います 買って 買った 買えば 買おう 買え 買える 買われる 買わせる 買わされた
言う: 言ってる 言われて 言わなければ 言わん 言わず
書く: 書かない 書きます 書いて 書いた 書けば 書こう 書け 書ける 書けなかった 書かれる 書かせる 書かされる 書かせてください 書いてある 書いといた 書きつつ
泳ぐ: 泳がない 泳いで 泳いだ 泳いでいる 泳げる 泳ごう
話す: 話さない 話して 話した 話せる 話せば 話そう 話しています 話される
待つ: 待たない 待って 待った 待てば 待とう 待ってください 待っとけ 待たされる
死ぬ: 死なない 死んで 死んだ 死んじゃった 死のう
遊ぶ: 遊ばない 遊んで 遊んだ 遊びたい 遊べる 遊んでいます
読む: 読まない 読んで 読んだ 読んだら 読んだり 読める 読もう 読んでおいた 読んでいく 読んできた 読んでった 読んじまった
帰る: 帰らない 帰って 帰った 帰れ 帰ろう 帰っていらっしゃる
知る: 知らない 知らん 知っている 知ってます 知らなきゃ 知っておられる
行く: 行かない 行って 行った 行ってきます 行こう 行ける 行きたい 行ったら
問う: 問うて 問うた 問わない
来る: 来ない 来た 来て 来ます 来られる 来れば 来い 来させる 来なかった
勉強: 勉強する 勉強した 勉強して 勉強しない 勉強している 勉強します 勉強しなければ 勉強せず 勉強しよう 勉強しろ 勉強すれば 勉強させる 勉強される 勉強できる 勉強できなかった 勉強したい
愛する: 愛して 愛している 愛された
論ずる: 論じて 論じない 論ずれば
くれる: くれ くれた くれない
くださる: くださって くださった くださいます くださらない
いらっしゃる: いらっしゃいます いらっしゃいませ いらっしゃって
ござる: ございます ございました ございません
ある: あります あった ありません あれば あって あろう
する: しない した している される させる せず しよう
くる: こない きた きて こよう こられる
いく: いかない いって いった
高い: 高くない 高くて 高かった 高ければ 高く 高さ 高すぎる 高そう 高くなかった 高くありません 高くありませんでした 高かったら 高かろう
寒い: 寒がる 寒がっている
よい: よくない よかった よければ
ない: なかった なくて なければ なさそう なさすぎる
`
  .trim()
  .split('\n')
  .flatMap((line) => {
    const [dictionary, forms] = line.split(': ');
    return forms!.split(' ').map((form) => [form, dictionary!] as const);
  });

describe('khôi phục thể chia', () => {
  it('có ít nhất 100 ca (NFR-10)', () => {
    expect(new Set(CONJUGATIONS.map(([form]) => form)).size).toBeGreaterThanOrEqual(100);
  });

  it.each(CONJUGATIONS)('%s → %s', async (form, dictionary) => {
    const { entries } = await lookup(`${form}。`, find);
    const whole = entries.filter((entry) => entry.matchedLength === form.length);
    expect(whole.map((entry) => entry.form)).toContain(dictionary);
  });

  it.each([
    ['食べられなかった', ['bị động / khả năng', 'phủ định', 'quá khứ']],
    ['食べさせられたくなかった', ['sai khiến', 'bị động / khả năng', 'muốn', 'phủ định', 'quá khứ']],
    ['食べませんでした', ['lịch sự', 'phủ định', 'quá khứ']],
    ['読んでいた', ['đang / trạng thái', 'quá khứ']],
    ['勉強しました', ['động từ する', 'lịch sự', 'quá khứ']],
    ['食べ', ['gốc ます']],
    ['食べる', []],
  ])('giải thích %s từ trong ra ngoài', async (form, reasons) => {
    expect((await lookup(form, find)).entries[0]?.reasons).toEqual(reasons);
  });

  it.each([
    ['行いた', '行く không có dạng 行いた'],
    ['学校ない', 'danh từ không chia như động từ'],
    ['静かった', 'tính từ な không chia như tính từ い'],
    ['学校した', 'danh từ này không đi với する'],
    ['買いた', 'nhóm う không chia như nhóm く'],
  ])('không khớp trọn %s: %s', async (form) => {
    expect((await lookup(form, find)).matchedLength).toBeLessThan(form.length);
  });

  it('phân biệt hai động từ cùng cách đọc theo cách chia', async () => {
    const whole = async (form: string) =>
      (await lookup(form, find)).entries.filter((e) => e.matchedLength === form.length).map((e) => e.term.kanji[0]);
    expect(await whole('きって')).toEqual(['切る']);
    expect(await whole('きた')).toEqual(['来る', '着る']);
  });
});

describe('so khớp dài nhất', () => {
  it.each([
    ['dừng ở dấu câu', '学校、勉強', '学校', 2],
    ['bỏ phần văn bản phía sau', '学校に行きました', '学校', 2],
    ['dấu lặp 々', '時々雨', '時々', 2],
    ['katakana nửa khổ, độ dài tính theo chuỗi gốc', 'ｶﾞﾗｽの', 'ガラス', 4],
    ['dấu đục rời', 'がっこう', 'がっこう', 5],
    ['chữ Latin nửa khổ', 'Tシャツを', 'Ｔシャツ', 4],
    ['động từ viết bằng katakana', 'タベタイ', 'たべる', 4],
  ])('%s', async (_, text, form, length) => {
    expect((await lookup(text, find)).entries[0]).toMatchObject({ form, matchedLength: length });
  });

  it.each(['', '。学校', 'ーん', ' 学校', '!?'])('không có kết quả cho "%s"', async (text) => {
    expect(await lookup(text, find)).toEqual({ entries: [], matchedLength: 0 });
  });

  it('truy vấn từ điển đúng một lần và quét tối đa 20 ký tự', async () => {
    const spy = vi.fn(find);
    await lookup('学'.repeat(40), spy);
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy.mock.calls[0]![0]).toContain('学'.repeat(20));
    expect(spy.mock.calls[0]![0]).not.toContain('学'.repeat(21));
  });

  it('tối đa 5 mục: dài hơn trước, rồi từ thường viết kana, rồi độ thông dụng', async () => {
    const terms = [
      word('起', 'き', 'n', 99), word('木', 'き', 'n', 98), uk('黄', 'き', 'n', 0), word('', 'きの', 'n', 0),
      word('期', 'き', 'n', 96), word('気', 'き', 'n', 97), word('器', 'き', 'n', 95),
    ];
    const { entries, matchedLength } = await lookup('きの', async () => terms);
    expect(entries.map((e) => e.term.kanji[0] ?? e.form)).toEqual(['きの', '黄', '起', '木', '気']);
    expect(matchedLength).toBe(2);
  });

  it('từ cơ bản nhiều nghĩa đứng trên từ hiếm có hạng báo chí cao hơn', async () => {
    const naru = uk('成る', 'なる', 'v5r', 66);
    naru.senses = Array.from({ length: 11 }, () => naru.senses[0]!);
    const { entries } = await lookup('なった', async () => [uk('生る', 'なる', 'v5r', 93), naru]);
    expect(entries.map((e) => e.term.kanji[0])).toEqual(['成る', '生る']);
  });
});
