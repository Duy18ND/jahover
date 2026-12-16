import type { TermRecord } from '../../tools/data-pipeline/types.ts';
import { deinflect } from './deinflect.ts';

export interface LookupEntry {
  term: TermRecord;
  /** Số đơn vị UTF-16 của chuỗi gốc đã khớp, dùng để tô sáng trên trang. */
  matchedLength: number;
  /** Cách viết trong từ điển đã khớp. */
  form: string;
  reasons: string[];
}

export interface LookupResult {
  entries: LookupEntry[];
  matchedLength: number;
}

/** Trả các mục có kanji hoặc kana nằm trong `forms`. Mỗi lần tra chỉ gọi một lần. */
export type FindTerms = (forms: string[]) => Promise<TermRecord[]>;

const MAX_CHARS = 20;
const MAX_ENTRIES = 5;
const WORD_CHAR = /^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ーＡ-Ｚａ-ｚ０-９・＆]$/u;
const CANNOT_START = /^[ー・＆]/;

/**
 * Đưa về cách viết của JMdict: katakana và chữ Latin toàn khổ (ガラス, Ｔシャツ), dấu đục ghép sẵn.
 * `ends[i]` là vị trí kết thúc của ký tự thứ i trong chuỗi gốc. Dừng ở dấu câu hoặc khoảng trắng.
 */
function normalize(source: string): { chars: string[]; ends: number[] } {
  const chars: string[] = [];
  const ends: number[] = [];
  const points = [...source];
  let offset = 0;
  for (let i = 0; i < points.length && chars.length < MAX_CHARS; i++) {
    let raw = points[i]!;
    if (/^[ﾞﾟ゙゚]$/.test(points[i + 1] ?? '')) raw += points[++i]!;
    offset += raw.length;
    let char = /^[･-ﾟ]/.test(raw) ? raw.normalize('NFKC') : raw.normalize('NFC');
    if (/^[A-Za-z0-9&]$/.test(char)) char = String.fromCharCode(char.charCodeAt(0) + 0xfee0);
    if (!WORD_CHAR.test(char)) break;
    chars.push(char);
    ends.push(offset);
  }
  return { chars, ends };
}

const toHiragana = (text: string) =>
  text.replace(/[ァ-ヶ]/g, (char) => String.fromCharCode(char.charCodeAt(0) - 0x60));

/** Từ thường viết bằng kana: khớp bằng kana đáng tin hơn so với từ thường viết bằng Kanji. */
const usuallyKana = (term: TermRecord) => !term.kanji.length || term.senses[0]?.misc?.includes('uk') === true;

/**
 * Độ thông dụng. Hạng của JMdict đếm trên báo nên thiếu nhiều từ cơ bản (行く không có hạng);
 * từ cơ bản lại có nhiều nghĩa, nên số nghĩa được cộng thêm để bù.
 */
const commonness = (term: TermRecord) => term.priority + 4 * Math.min(term.senses.length, 10);

/** Tìm các từ dài nhất bắt đầu ở đầu `text`, có khôi phục thể chia (FR-06). */
export async function lookup(text: string, find: FindTerms): Promise<LookupResult> {
  const { chars, ends } = normalize(text);
  if (!chars.length || CANNOT_START.test(chars[0]!)) return { entries: [], matchedLength: 0 };

  const attempts = new Map<string, { length: number; pos: readonly string[] | null; reasons: string[] }[]>();
  for (let count = chars.length; count > 0; count--) {
    const prefix = chars.slice(0, count).join('');
    // Động từ viết bằng katakana (タベル) chỉ có trong từ điển dưới dạng hiragana.
    for (const variant of new Set([prefix, toHiragana(prefix)])) {
      for (const { text: form, pos, reasons } of deinflect(variant)) {
        const list = attempts.get(form) ?? [];
        list.push({ length: ends[count - 1]!, pos, reasons });
        attempts.set(form, list);
      }
    }
  }

  const entries: LookupEntry[] = [];
  for (const term of await find([...attempts.keys()])) {
    const termPos = new Set(term.senses.flatMap((sense) => sense.pos));
    let best: LookupEntry | undefined;
    for (const form of [...term.kanji, ...term.kana]) {
      for (const { length, pos, reasons } of attempts.get(form) ?? []) {
        if (pos && !pos.some((type) => termPos.has(type))) continue;
        if (!best || length > best.matchedLength || (length === best.matchedLength && reasons.length < best.reasons.length)) {
          best = { term, matchedLength: length, form, reasons };
        }
      }
    }
    if (best) entries.push(best);
  }

  const natural = ({ term, form }: LookupEntry) => Number(term.kanji.includes(form) || usuallyKana(term));
  entries.sort(
    (a, b) =>
      b.matchedLength - a.matchedLength ||
      natural(b) - natural(a) ||
      commonness(b.term) - commonness(a.term) ||
      a.reasons.length - b.reasons.length ||
      a.term.id - b.term.id,
  );
  return { entries: entries.slice(0, MAX_ENTRIES), matchedLength: entries[0]?.matchedLength ?? 0 };
}
