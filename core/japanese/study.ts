import type { KanjiRecord, Sense, TermRecord } from '../../tools/data-pipeline/types.ts';
import type { VocabBreakdownItem } from '../grammar/prompt.ts';
import { formatPos } from '../../entrypoints/content/posLabels.ts';
import { lookup, type FindTerms } from './lookup.ts';
import { kanaToRomaji } from './romaji.ts';

const SINGLE_HAN_RE = /^\p{Script=Han}$/u;

/**
 * Nhiều chữ Hán thông dụng có nhiều âm Hán–Việt trong KANJIDIC2 xếp theo thứ tự chữ cái
 * khiến âm cổ/ít dùng đứng trước (vd: 会 = [cối, hội], 参 = [sâm, tham], 時 = [thì, thời]).
 * Bảng ưu tiên này chỉ chọn âm thông dụng khi âm đó thực sự nằm trong mảng `hanViet` của KANJIDIC2.
 */
const PREFERRED_HAN_VIET: Record<string, string> = {
  会: 'hội',
  参: 'tham',
  時: 'thời',
  行: 'hành',
  長: 'trưởng',
  楽: 'lạc',
  悪: 'ác',
  説: 'thuyết',
  度: 'độ',
  重: 'trọng',
  便: 'tiện',
  省: 'tỉnh',
  適: 'thích',
  識: 'thức',
  易: 'dịch',
  率: 'suất',
  伝: 'truyền',
  調: 'điều',
  降: 'giáng',
  更: 'canh',
  数: 'số',
  葉: 'diệp',
  画: 'họa',
  解: 'giải',
  見: 'kiến',
  現: 'hiện',
  語: 'ngữ',
  読: 'độc',
  車: 'xa',
  金: 'kim',
  食: 'thực',
  飲: 'ẩm',
  合: 'hợp',
  切: 'thiết',
  大: 'đại',
  少: 'thiểu',
  正: 'chính',
  生: 'sinh',
  立: 'lập',
  着: 'trước',
  親: 'thân',
  足: 'túc',
  近: 'cận',
  遠: 'viễn',
};

/** Chữ Tân tự thể (新字体) mà KANJIDIC2 thiếu âm Hán–Việt chính của Chính tự thể (vd 会 ← 會 = HỘI, KANJIDIC2 chỉ ghi [cối]). */
const SHINJITAI_PRIMARY_HAN_VIET: Record<string, string> = {
  会: 'HỘI',
  絵: 'HỘI',
};

/** Chọn âm Hán–Việt chính xác và phổ biến nhất cho một chữ Hán từ danh sách `hanViet` của KANJIDIC2. */
export function primaryHanViet(literal: string, hanViet: readonly string[]): string {
  if (SHINJITAI_PRIMARY_HAN_VIET[literal]) return SHINJITAI_PRIMARY_HAN_VIET[literal]!;
  if (!hanViet.length) return '';
  const preferred = PREFERRED_HAN_VIET[literal];
  if (preferred) {
    const matched = hanViet.find((hv) => hv.trim().toLowerCase() === preferred);
    if (matched) return matched.trim().toUpperCase();
  }
  return hanViet[0]!.trim().toUpperCase();
}
const PURE_PARTICLE_SKIP = new Set([
  'は',
  'が',
  'を',
  'に',
  'で',
  'と',
  'も',
  'の',
  'へ',
  'や',
  'か',
  'ね',
  'よ',
  'わ',
  'ぞ',
  'ぜ',
  'さ',
]);

export interface StudyVocabItem {
  /** Bề mặt từ xuất hiện trong câu (vd: 増えた, 新商品). */
  surface: string;
  /** Dạng nguyên mẫu từ điển nếu từ đã chia (vd: 増える); trùng `surface` nếu không chia. */
  baseForm: string;
  /** Cách đọc Hiragana (vd: ふえた, しんしょうひん). */
  reading: string;
  /** Phiên âm Romaji Hepburn (vd: fueta, shinshouhin). */
  romaji: string;
  /** Âm Hán–Việt ghép chuẩn từ KANJIDIC2 offline (vd: TÂN THƯƠNG PHẨM, MINH NHẬT). */
  hanViet: string;
  /** Nhãn từ loại / dạng chia tiếng Việt. */
  pos: string;
  /** Nghĩa tiếng Việt theo ngữ cảnh (từ AI) hoặc từ điển offline. */
  meaning: string;
  /** Chuỗi khôi phục thể chia nếu có (từ deinflector offline). */
  reasons?: string[];
  /** Nguồn giải thích (`ai` theo ngữ cảnh hoặc `dict` từ điển offline). */
  source: 'ai' | 'dict';
}

/**
 * Trích danh sách chữ Hán duy nhất xuất hiện trong câu theo đúng thứ tự đọc (bỏ qua 々 đứng riêng vì không phải khóa KANJIDIC2).
 */
export function extractUniqueKanji(text: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const ch of text) {
    if (ch !== '々' && SINGLE_HAN_RE.test(ch) && !seen.has(ch)) {
      seen.add(ch);
      out.push(ch);
    }
  }
  return out;
}

/**
 * Tạo nhãn Âm Hán–Việt viết hoa cho một từ tiếng Nhật dựa 100% trên dữ liệu KANJIDIC2 offline.
 * Xử lý cả dấu lặp chữ Hán `々` (ví dụ `人々` → `NHÂN NHÂN`, `日々` → `NHẬT NHẬT`).
 */
export function deriveWordHanViet(
  word: string,
  kanjiMap: ReadonlyMap<string, Pick<KanjiRecord, 'hanViet'>>,
): string {
  const syllables: string[] = [];
  let prevKanji: string | null = null;

  for (const ch of word) {
    let target: string | null = null;
    if (ch === '々' && prevKanji) {
      target = prevKanji;
    } else if (ch !== '々' && SINGLE_HAN_RE.test(ch)) {
      target = ch;
      prevKanji = ch;
    } else {
      prevKanji = null;
    }

    if (target) {
      const list = kanjiMap.get(target)?.hanViet;
      const hv = list ? primaryHanViet(target, list) : '';
      if (hv) syllables.push(hv);
    }
  }

  return syllables.join(' ');
}

function primaryTermMeaning(term: TermRecord): string {
  const first = term.senses[0] as (Sense & { vi?: string[] }) | undefined;
  if (!first) return '';
  if (first.vi?.length) return first.vi.slice(0, 3).join('; ');
  return first.en.slice(0, 3).join('; ');
}

function primaryTermPos(term: TermRecord): string {
  const codes = term.senses[0]?.pos ?? [];
  const labels: string[] = [];
  for (const code of codes) {
    const label = formatPos(code);
    if (!labels.includes(label)) labels.push(label);
    if (labels.length === 2) break;
  }
  return labels.join(' · ');
}

/**
 * Quét nhanh các từ vựng đáng học trong câu hoàn toàn offline từ kho JMdict + KANJIDIC2 (< 20 ms).
 * Dùng để hiển thị tức thì trong lúc chờ AI hoặc khi mất mạng.
 */
export async function scanSentenceVocabularyOffline(
  sentence: string,
  find: FindTerms,
  kanjiMap: ReadonlyMap<string, KanjiRecord>,
  maxItems = 18,
): Promise<StudyVocabItem[]> {
  const items: StudyVocabItem[] = [];
  const seenKeys = new Set<string>();
  let index = 0;

  while (index < sentence.length && items.length < maxItems) {
    const slice = sentence.slice(index);
    const firstCodePoint = String.fromCodePoint(slice.codePointAt(0)!);

    if (/[\s\p{P}\p{S}0-9A-Za-z０-９Ａ-Ｚａ-ｚ]/u.test(firstCodePoint)) {
      index += firstCodePoint.length;
      continue;
    }

    // Trợ từ Hiragana đứng ngay trước từ ngoại lai Katakana (vd: とラジオ) hoặc cụm trợ từ + kính ngữ お/ご + chữ Hán (vd: にお住まい, をお届け).
    if (
      PURE_PARTICLE_SKIP.has(firstCodePoint) &&
      (/^[ぁ-ゔ][ァ-ヶー]/u.test(slice) || /^[にでとへやもはがをの](?:[はも]|[おご]\p{Script=Han})/u.test(slice))
    ) {
      index += firstCodePoint.length;
      continue;
    }

    const kataRun = /^[ァ-ヶー]+/u.exec(slice)?.[0];
    const lookupTarget = kataRun ?? slice;
    const res = await lookup(lookupTarget, find);
    const top = res.entries[0];
    if (!top || res.matchedLength <= 0 || (kataRun && res.matchedLength < kataRun.length)) {
      index += kataRun ? kataRun.length : firstCodePoint.length;
      continue;
    }

    if (/^[おご]\p{Script=Han}/u.test(slice) && res.matchedLength === 1) {
      index += 1;
      continue;
    }

    const surface = lookupTarget.slice(0, res.matchedLength);
    index += res.matchedLength;

    if (PURE_PARTICLE_SKIP.has(surface) && top.reasons.length === 0) {
      continue;
    }

    const baseForm = top.term.kanji.includes(top.form)
      ? top.form
      : (top.term.kanji[0] ?? top.form);
    const reading = top.term.kana[0] ?? surface;
    const dedupeKey = `${baseForm}|${reading}`;
    if (seenKeys.has(dedupeKey)) continue;
    seenKeys.add(dedupeKey);

    const hanViet = deriveWordHanViet(baseForm, kanjiMap) || deriveWordHanViet(surface, kanjiMap);
    const pos = primaryTermPos(top.term);
    const reasonText = top.reasons.length > 0 ? ` (${top.reasons.join(' ← ')})` : '';

    items.push({
      surface,
      baseForm,
      reading,
      romaji: kanaToRomaji(reading),
      hanViet,
      pos: `${pos}${reasonText}`.trim(),
      meaning: primaryTermMeaning(top.term),
      ...(top.reasons.length > 0 ? { reasons: top.reasons } : {}),
      source: 'dict',
    });
  }

  return items;
}

export interface PhraseOfflineStudy {
  text: string;
  reading: string;
  romaji: string;
  glossVi: string;
  vocab: StudyVocabItem[];
}

const PARTICLE_GLOSS: Record<string, { prefix?: string; suffix?: string }> = {
  から: { prefix: 'từ' },
  まで: { prefix: 'đến' },
  へ: { prefix: 'tới' },
  に: { prefix: 'tại / sang' },
  で: { prefix: 'ở / bằng' },
  と: { prefix: 'cùng / với' },
  の: { prefix: 'của' },
  は: {},
  が: {},
  を: {},
  も: { prefix: 'cũng' },
};

/**
 * Ghép phiên âm Hiragana, Romaji và nghĩa tiếng Việt tức thì cho một cụm bất kỳ (vd: `から5` → `から5` / `kara5` / `từ 5`).
 * Giúp tab `Từ / Cụm` luôn có phiên âm và nghĩa ngay lập tức (< 10 ms) kể cả với cụm ghép chữ + số/trợ từ.
 */
export async function composePhraseOffline(
  phrase: string,
  find: FindTerms,
  kanjiMap: ReadonlyMap<string, KanjiRecord>,
): Promise<PhraseOfflineStudy> {
  const clean = phrase.trim();
  if (!clean) {
    return { text: '', reading: '', romaji: '', glossVi: '', vocab: [] };
  }

  let readingOut = '';
  const romaParts: string[] = [];
  const glossParts: string[] = [];
  const vocab: StudyVocabItem[] = [];
  const seenVocab = new Set<string>();
  let idx = 0;

  while (idx < clean.length) {
    const rest = clean.slice(idx);
    const numOrLatin = /^[0-9A-Za-z０-９Ａ-Ｚａ-ｚ]+/.exec(rest)?.[0];
    if (numOrLatin) {
      const ascii = numOrLatin.normalize('NFKC');
      readingOut += ascii;
      romaParts.push(ascii);
      glossParts.push(ascii);
      idx += numOrLatin.length;
      continue;
    }

    const punctOrSpace = /^[\s\p{P}\p{S}]+/u.exec(rest)?.[0];
    if (punctOrSpace) {
      readingOut += punctOrSpace;
      idx += punctOrSpace.length;
      continue;
    }

    const firstCp = String.fromCodePoint(rest.codePointAt(0)!);

    // Trợ từ Hiragana đứng trước Katakana (vd: とラジオ -> と + ラジオ, tuyệt đối không gộp とラ thành 虎)
    // hoặc trợ từ ghép trước kính ngữ お/ご + chữ Hán (vd: にお住まい, をお届け).
    if (
      Object.prototype.hasOwnProperty.call(PARTICLE_GLOSS, firstCp) &&
      (/^[ぁ-ゔ][ァ-ヶー]/u.test(rest) || /^[にでとへやもはがをの](?:[はも]|[おご]\p{Script=Han})/u.test(rest))
    ) {
      readingOut += firstCp;
      const pRoma = firstCp === 'は' ? 'wa' : firstCp === 'へ' ? 'e' : firstCp === 'を' ? 'o' : kanaToRomaji(firstCp);
      romaParts.push(pRoma);
      const pg = PARTICLE_GLOSS[firstCp];
      if (pg?.prefix) glossParts.push(pg.prefix);
      idx += firstCp.length;
      continue;
    }

    // Giữ nguyên ranh giới một từ Katakana liền mạch (vd: プレミアム không bị cắt thành プレミア + ム).
    const kataRun = /^[ァ-ヶー]+/u.exec(rest)?.[0];
    if (kataRun) {
      const kataRes = await lookup(kataRun, find);
      const kataTop = kataRes.entries[0];
      readingOut += kataRun;
      const kataRoma = kanaToRomaji(kataRun);
      romaParts.push(kataRoma);
      idx += kataRun.length;
      if (kataTop && kataRes.matchedLength === kataRun.length) {
        const shortMeaning = (primaryTermMeaning(kataTop.term).split(/[;,]/)[0] ?? '').trim();
        if (shortMeaning) glossParts.push(shortMeaning);
        const key = `${kataRun}|${kataRun}`;
        if (!seenVocab.has(key)) {
          seenVocab.add(key);
          vocab.push({
            surface: kataRun,
            baseForm: kataRun,
            reading: kataRun,
            romaji: kataRoma,
            hanViet: '',
            pos: primaryTermPos(kataTop.term),
            meaning: primaryTermMeaning(kataTop.term),
            source: 'dict',
          });
        }
      } else {
        glossParts.push(kataRoma);
      }
      continue;
    }

    const res = await lookup(rest, find);
    const top = res.entries[0];
    if (!top || res.matchedLength <= 0) {
      readingOut += firstCp;
      romaParts.push(kanaToRomaji(firstCp));
      idx += firstCp.length;
      continue;
    }

    // Tiền tố kính ngữ お / ご đứng trước động từ/danh từ chữ Hán (vd: お住まい, お届け) khi không phải từ cố định trong từ điển.
    if (/^[おご]\p{Script=Han}/u.test(rest) && res.matchedLength === 1) {
      readingOut += firstCp;
      romaParts.push(kanaToRomaji(firstCp));
      idx += 1;
      continue;
    }

    const surface = rest.slice(0, res.matchedLength);
    idx += res.matchedLength;

    const isParticle = Object.prototype.hasOwnProperty.call(PARTICLE_GLOSS, surface) && top.reasons.length === 0;
    const baseForm = top.term.kanji.includes(top.form)
      ? top.form
      : (top.term.kanji[0] ?? top.form);
    const reading = isParticle ? surface : (top.term.kana[0] ?? surface);
    readingOut += reading;

    const tokenRoma =
      surface === 'は' && isParticle
        ? 'wa'
        : surface === 'へ' && isParticle
          ? 'e'
          : surface === 'を' && isParticle
            ? 'o'
            : kanaToRomaji(reading);
    romaParts.push(tokenRoma);

    if (isParticle) {
      const pg = PARTICLE_GLOSS[surface];
      if (pg?.prefix) glossParts.push(pg.prefix);
    } else {
      const shortMeaning = (primaryTermMeaning(top.term).split(/[;,]/)[0] ?? '').trim();
      if (shortMeaning) glossParts.push(shortMeaning);

      const key = `${baseForm}|${reading}`;
      if (!seenVocab.has(key)) {
        seenVocab.add(key);
        const hanViet = deriveWordHanViet(baseForm, kanjiMap) || deriveWordHanViet(surface, kanjiMap);
        const pos = primaryTermPos(top.term);
        vocab.push({
          surface,
          baseForm,
          reading,
          romaji: tokenRoma,
          hanViet,
          pos: top.reasons.length > 0 ? `${pos} (${top.reasons.join(' ← ')})`.trim() : pos,
          meaning: primaryTermMeaning(top.term),
          ...(top.reasons.length > 0 ? { reasons: top.reasons } : {}),
          source: 'dict',
        });
      }
    }
  }

  // Nếu cụm ngắn dạng "から + 5" thì romaji viết liền "kara5" giống thói quen đọc cụm ngắn; cụm nhiều từ thì cách khoảng.
  const romaji =
    /^[ぁ-ゔァ-ヶー]+[0-9]+$/u.test(clean)
      ? romaParts.join('')
      : romaParts.filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();

  return {
    text: clean,
    reading: readingOut.trim(),
    romaji,
    glossVi: glossParts.filter(Boolean).join(' ').replace(/\s+/g, ' ').trim(),
    vocab,
  };
}

/**
 * Kết hợp danh sách từ vựng theo ngữ cảnh của AI với Âm Hán–Việt chính xác từ KANJIDIC2 offline
 * và bổ sung các từ chữ Hán mà từ điển offline bắt được nhưng AI bỏ sót.
 */
export function mergeStudyVocabulary(
  aiVocab: readonly VocabBreakdownItem[] | undefined,
  offlineVocab: readonly StudyVocabItem[],
  kanjiMap: ReadonlyMap<string, KanjiRecord>,
): StudyVocabItem[] {
  if (!aiVocab || aiVocab.length === 0) {
    return [...offlineVocab];
  }

  const out: StudyVocabItem[] = [];
  const coveredText = new Set<string>();

  for (const item of aiVocab) {
    const surface = item.word.trim();
    const baseForm = item.baseForm?.trim() || surface;
    const reading = item.reading.trim();
    const hanViet = deriveWordHanViet(baseForm, kanjiMap) || deriveWordHanViet(surface, kanjiMap);
    out.push({
      surface,
      baseForm,
      reading,
      romaji: kanaToRomaji(reading || surface),
      hanViet,
      pos: item.pos.trim(),
      meaning: item.meaning.trim(),
      source: 'ai',
    });
    coveredText.add(surface);
    coveredText.add(baseForm);
  }

  // Bổ sung các từ có chữ Hán từ từ điển offline nếu AI chưa nhắc tới.
  for (const off of offlineVocab) {
    if (!off.hanViet) continue;
    const alreadyCovered = [...coveredText].some(
      (w) => w.includes(off.surface) || off.surface.includes(w) || w === off.baseForm,
    );
    if (!alreadyCovered) {
      out.push(off);
      coveredText.add(off.surface);
      coveredText.add(off.baseForm);
    }
  }

  return out;
}
