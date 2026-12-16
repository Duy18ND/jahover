import { SaxesParser } from 'saxes';
import type { Compound, KanjiRecord, TermRecord } from './types.ts';

/** KRADFILE mượn chữ JIS X 0208 thay cho bộ thủ không có trong bảng mã (xem RADKFILE). */
const PROXY_RADICALS: Record<string, string> = {
  化: '亻', 个: '𠆢', 并: '丷', 刈: '刂', 乞: '𠂉', 込: '辶', 尚: '⺌', 忙: '忄',
  扎: '扌', 汁: '氵', 犯: '犭', 艾: '艹', 邦: '⻏', 阡: '⻖', 老: '耂', 杰: '灬',
  礼: '礻', 疔: '疒', 禹: '禸', 初: '衤', 買: '罒', 滴: '啇',
};

export function parseKradfile(text: string): Map<string, string[]> {
  const result = new Map<string, string[]>();
  for (const line of text.split('\n')) {
    if (line.startsWith('#')) continue;
    const [literal, parts] = line.split(' : ');
    if (!literal || !parts) continue;
    result.set(literal, parts.trim().split(/\s+/).map((part) => PROXY_RADICALS[part] ?? part));
  }
  return result;
}

export function parseKanjidic(
  xml: string,
  components: Map<string, string[]>,
): { kanji: KanjiRecord[]; createdAt: string } {
  const parser = new SaxesParser();
  const kanji: KanjiRecord[] = [];
  let createdAt = '';
  let record: KanjiRecord | null = null;
  let attributes: Record<string, string> = {};
  let text = '';

  parser.on('text', (chunk) => {
    text += chunk;
  });
  parser.on('opentag', (tag) => {
    text = '';
    attributes = tag.attributes as Record<string, string>;
    if (tag.name === 'character') {
      record = { literal: '', hanViet: [], on: [], kun: [], meaningsEn: [], strokes: 0, radical: 0, components: [], compounds: [] };
    }
  });
  parser.on('closetag', ({ name }) => {
    const value = text.trim();
    text = '';
    if (name === 'date_of_creation') createdAt = value;
    if (!record) return;
    switch (name) {
      case 'literal': record.literal = value; break;
      case 'rad_value': if (attributes.rad_type === 'classical') record.radical = Number(value); break;
      case 'grade': record.grade = Number(value); break;
      case 'freq': record.freq = Number(value); break;
      // Giá trị đầu là số nét chuẩn, các giá trị sau là cách đếm sai thường gặp.
      case 'stroke_count': record.strokes ||= Number(value); break;
      case 'reading':
        if (attributes.r_type === 'ja_on') record.on.push(value);
        else if (attributes.r_type === 'ja_kun') record.kun.push(value);
        else if (attributes.r_type === 'vietnam') record.hanViet.push(value);
        break;
      case 'meaning': if (!attributes.m_lang) record.meaningsEn.push(value); break;
      case 'character':
        record.components = components.get(record.literal) ?? [];
        kanji.push(record);
        record = null;
        break;
    }
  });

  parser.write(xml).close();
  return { kanji, createdAt };
}

/** Tối đa `limit` từ ghép thông dụng cho mỗi Kanji (FR-10). */
export function buildCompounds(terms: TermRecord[], limit = 6): Map<string, Compound[]> {
  const result = new Map<string, Compound[]>();
  const common = terms.filter((term) => term.priority > 0).sort((a, b) => b.priority - a.priority || a.id - b.id);
  for (const term of common) {
    const word = term.kanji.find((form) => !term.hidden?.includes(form));
    if (!word || [...word].length < 2) continue;
    const reading = term.kana.find(
      (kana) => !term.hidden?.includes(kana) && !term.noKanji?.includes(kana) && (term.kanaRestr?.[kana]?.includes(word) ?? true),
    );
    if (!reading) continue;
    for (const char of new Set(word)) {
      if (!/\p{Script=Han}/u.test(char) || char === '々') continue;
      const list = result.get(char) ?? [];
      if (list.length < limit) result.set(char, [...list, { id: term.id, word, reading }]);
    }
  }
  return result;
}
