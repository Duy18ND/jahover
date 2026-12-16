import { createHash } from 'node:crypto';
import type { KanjiRecord, TermRecord } from '../types.ts';

export interface Item {
  /** `t:<ent_seq>` hoặc `k:<chữ>`. */
  key: string;
  word: string;
  reading: string;
  hanViet?: string;
  senses: { en: string[]; pos?: string[]; misc?: string[]; field?: string[]; info?: string[] }[];
}

export interface Translation {
  key: string;
  /** Hash của dữ liệu nguồn và phiên bản prompt; khác đi thì phải dịch lại. */
  source: string;
  model: string;
  /** vi[i] ứng với senses[i]. */
  vi: string[][];
}

const JINMEIYO_MAX_GRADE = 10;

function termItem(term: TermRecord): Item {
  const visible = (forms: string[]) => forms.filter((form) => !term.hidden?.includes(form));
  return {
    key: `t:${term.id}`,
    word: visible(term.kanji)[0] ?? visible(term.kana)[0]!,
    reading: visible(term.kana)[0]!,
    senses: term.senses.map(({ en, pos, misc, field, info }) => ({ en, pos, misc, field, info })),
  };
}

function kanjiItem(kanji: KanjiRecord): Item {
  return {
    key: `k:${kanji.literal}`,
    word: kanji.literal,
    reading: [...kanji.on, ...kanji.kun].join('、'),
    hanViet: kanji.hanViet.join(', '),
    senses: [{ en: kanji.meaningsEn }],
  };
}

/** Phạm vi dịch của SRS 6.3: từ thông dụng, Kanji jōyō và jinmeiyō. */
export function selectItems(terms: TermRecord[], kanji: KanjiRecord[]): { terms: Item[]; kanji: Item[] } {
  return {
    terms: terms.filter((term) => term.priority > 0).map(termItem),
    kanji: kanji
      .filter((k) => k.grade !== undefined && k.grade <= JINMEIYO_MAX_GRADE && k.meaningsEn.length > 0)
      .map(kanjiItem),
  };
}

export const hash = (text: string) => createHash('sha256').update(text).digest('hex').slice(0, 16);

/** Mẫu ngẫu nhiên đơn giản nhưng lặp lại được: cùng seed cho cùng mẫu. */
export function sample(items: Item[], size: number, seed: string): Item[] {
  return items
    .map((item) => ({ item, rank: hash(`${seed}|${item.key}`) }))
    .sort((a, b) => (a.rank < b.rank ? -1 : 1))
    .slice(0, size)
    .map(({ item }) => item);
}
