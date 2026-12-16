import { SaxesParser } from 'saxes';
import type { Sense, TermRecord } from './types.ts';

const COMMON_TAGS = new Set(['news1', 'ichi1', 'spec1', 'spec2', 'gai1']);
const SEARCH_ONLY = new Set(['sK', 'sk']);
/** Mục giả của JMdict, chỉ ghi ngày tạo file. */
const DATE_ENTRY_ID = 9999999;

export function priorityOf(tags: string[]): number {
  if (!tags.some((tag) => COMMON_TAGS.has(tag))) return 0;
  const ranks = tags.filter((tag) => /^nf\d\d$/.test(tag)).map((tag) => Number(tag.slice(2)));
  return ranks.length ? 100 - Math.min(...ranks) : 50;
}

interface Draft {
  id: number;
  kanji: string[];
  kana: string[];
  senses: Sense[];
  tags: string[];
  hidden: string[];
  kanaRestr: Record<string, string[]>;
  noKanji: string[];
}

export function createJmdictParser(onEntry: (entry: TermRecord) => void) {
  const parser = new SaxesParser();
  let createdAt = '';
  let entry: Draft | null = null;
  let sense: Sense | null = null;
  let previousPos: string[] = [];
  let form = '';
  let text = '';

  // Giữ mã thực thể (v1, adj-i, ...) thay cho câu mô tả: deinflector cần mã.
  parser.on('doctype', (dtd) => {
    for (const [, name] of dtd.matchAll(/<!ENTITY\s+([\w-]+)\s/g)) parser.ENTITIES[name!] = name!;
  });
  parser.on('comment', (comment) => {
    createdAt ||= /JMdict created:\s*([\d-]+)/.exec(comment)?.[1] ?? '';
  });
  parser.on('text', (chunk) => {
    text += chunk;
  });
  parser.on('opentag', ({ name }) => {
    text = '';
    if (name === 'entry') {
      entry = { id: 0, kanji: [], kana: [], senses: [], tags: [], hidden: [], kanaRestr: {}, noKanji: [] };
      previousPos = [];
    } else if (name === 'sense') {
      sense = { pos: [], en: [] };
    } else if (name === 'k_ele' || name === 'r_ele') {
      form = '';
    }
  });
  parser.on('closetag', ({ name }) => {
    if (!entry) return;
    const value = text.trim();
    text = '';
    switch (name) {
      case 'ent_seq': entry.id = Number(value); break;
      case 'keb': form = value; entry.kanji.push(value); break;
      case 'reb': form = value; entry.kana.push(value); break;
      case 'ke_pri':
      case 're_pri': entry.tags.push(value); break;
      case 'ke_inf':
      case 're_inf': if (SEARCH_ONLY.has(value)) entry.hidden.push(form); break;
      case 're_restr': (entry.kanaRestr[form] ??= []).push(value); break;
      case 're_nokanji': entry.noKanji.push(form); break;
      case 'pos': sense?.pos.push(value); break;
      case 'gloss': if (value) sense?.en.push(value); break;
      case 'misc': if (sense) (sense.misc ??= []).push(value); break;
      case 'field': if (sense) (sense.field ??= []).push(value); break;
      case 's_inf': if (sense) (sense.info ??= []).push(value); break;
      case 'stagk': if (sense) (sense.onlyKanji ??= []).push(value); break;
      case 'stagr': if (sense) (sense.onlyKana ??= []).push(value); break;
      case 'sense':
        if (sense) {
          // pos áp dụng tiếp cho các nghĩa sau cho đến khi có pos mới.
          if (sense.pos.length) previousPos = sense.pos;
          else sense.pos = [...previousPos];
          entry.senses.push(sense);
          sense = null;
        }
        break;
      case 'entry': {
        const { tags, hidden, kanaRestr, noKanji, ...rest } = entry;
        entry = null;
        if (rest.id === DATE_ENTRY_ID) break;
        onEntry({
          ...rest,
          priority: priorityOf(tags),
          ...(hidden.length && { hidden }),
          ...(Object.keys(kanaRestr).length && { kanaRestr }),
          ...(noKanji.length && { noKanji }),
        });
        break;
      }
    }
  });

  return {
    write: (chunk: string) => void parser.write(chunk),
    close(): { createdAt: string } {
      parser.close();
      return { createdAt };
    },
  };
}
