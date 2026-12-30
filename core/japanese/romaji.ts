/**
 * Chuyển đổi Hiragana / Katakana sang Romaji chuẩn Hepburn (100% tất định, không tốn token AI).
 * Hỗ trợ âm ghép (拗音), âm ngắt (促音 っ/ッ), âm mũi (撥音 ん/ン), trường âm (ー) và trợ từ cuối cụm.
 */

const DIGRAPHS: Record<string, string> = {
  きゃ: 'kya',
  きゅ: 'kyu',
  きょ: 'kyo',
  ぎゃ: 'gya',
  ぎゅ: 'gyu',
  ぎょ: 'gyo',
  しゃ: 'sha',
  しゅ: 'shu',
  しょ: 'sho',
  しぇ: 'she',
  じゃ: 'ja',
  じゅ: 'ju',
  じょ: 'jo',
  じぇ: 'je',
  ちゃ: 'cha',
  ちゅ: 'chu',
  ちょ: 'cho',
  ちぇ: 'che',
  ぢゃ: 'ja',
  ぢゅ: 'ju',
  ぢょ: 'jo',
  にゃ: 'nya',
  にゅ: 'nyu',
  にょ: 'nyo',
  ひゃ: 'hya',
  ひゅ: 'hyu',
  ひょ: 'hyo',
  びゃ: 'bya',
  びゅ: 'byu',
  びょ: 'byo',
  ぴゃ: 'pya',
  ぴゅ: 'pyu',
  ぴょ: 'pyo',
  みゃ: 'mya',
  みゅ: 'myu',
  みょ: 'myo',
  りゃ: 'rya',
  りゅ: 'ryu',
  りょ: 'ryo',
  ふぁ: 'fa',
  ふぃ: 'fi',
  ふぇ: 'fe',
  ふぉ: 'fo',
  てぃ: 'ti',
  でぃ: 'di',
  とぅ: 'tu',
  どぅ: 'du',
  うぃ: 'wi',
  うぇ: 'we',
  うぉ: 'wo',
  ゔぁ: 'va',
  ゔぃ: 'vi',
  ゔぇ: 've',
  ゔぉ: 'vo',
  つぁ: 'tsa',
  つぃ: 'tsi',
  つぇ: 'tse',
  つぉ: 'tso',
};

const MONOGRAPHS: Record<string, string> = {
  あ: 'a',
  い: 'i',
  う: 'u',
  え: 'e',
  お: 'o',
  か: 'ka',
  き: 'ki',
  く: 'ku',
  け: 'ke',
  こ: 'ko',
  さ: 'sa',
  し: 'shi',
  す: 'su',
  せ: 'se',
  そ: 'so',
  た: 'ta',
  ち: 'chi',
  つ: 'tsu',
  て: 'te',
  と: 'to',
  な: 'na',
  に: 'ni',
  ぬ: 'nu',
  ね: 'ne',
  の: 'no',
  は: 'ha',
  ひ: 'hi',
  ふ: 'fu',
  へ: 'he',
  ほ: 'ho',
  ま: 'ma',
  み: 'mi',
  む: 'mu',
  め: 'me',
  も: 'mo',
  や: 'ya',
  ゆ: 'yu',
  よ: 'yo',
  ら: 'ra',
  り: 'ri',
  る: 'ru',
  れ: 're',
  ろ: 'ro',
  わ: 'wa',
  ゐ: 'wi',
  ゑ: 'we',
  を: 'o',
  ゔ: 'vu',
  が: 'ga',
  ぎ: 'gi',
  ぐ: 'gu',
  げ: 'ge',
  ご: 'go',
  ざ: 'za',
  じ: 'ji',
  ず: 'zu',
  ぜ: 'ze',
  ぞ: 'zo',
  だ: 'da',
  ぢ: 'ji',
  づ: 'zu',
  で: 'de',
  ど: 'do',
  ば: 'ba',
  び: 'bi',
  ぶ: 'bu',
  べ: 'be',
  ぼ: 'bo',
  ぱ: 'pa',
  ぴ: 'pi',
  ぷ: 'pu',
  ぺ: 'pe',
  ぽ: 'po',
  ぁ: 'a',
  ぃ: 'i',
  ぅ: 'u',
  ぇ: 'e',
  ぉ: 'o',
  ゃ: 'ya',
  ゅ: 'yu',
  ょ: 'yo',
  ゎ: 'wa',
};

const PUNCT_MAP: Record<string, string> = {
  '。': '. ',
  '、': ', ',
  '！': '! ',
  '？': '? ',
  '・': ' · ',
  '「': '"',
  '」': '"',
  '『': '"',
  '』': '"',
  '（': '(',
  '）': ')',
};

function katakanaToHiragana(input: string): string {
  return input
    .normalize('NFKC')
    .replace(/ヴ/g, 'ゔ')
    .replace(/[ァ-ヶ]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0x60));
}

function peekSyllable(hira: string, index: number): { roma: string; step: number } | null {
  const two = hira.slice(index, index + 2);
  if (two.length === 2 && DIGRAPHS[two]) {
    return { roma: DIGRAPHS[two]!, step: 2 };
  }
  const one = hira[index];
  if (one && MONOGRAPHS[one]) {
    return { roma: MONOGRAPHS[one]!, step: 1 };
  }
  return null;
}

/** Chuyển một chuỗi Hiragana/Katakana sang Romaji chuẩn Hepburn. */
export function kanaToRomaji(input: string): string {
  if (!input) return '';
  const hira = katakanaToHiragana(input);
  let out = '';
  let i = 0;

  while (i < hira.length) {
    const ch = hira[i]!;

    if (ch === 'っ') {
      const next = peekSyllable(hira, i + 1);
      if (next && next.roma.length > 0 && !/^[aeiou]/.test(next.roma)) {
        out += next.roma.startsWith('ch') ? 't' : next.roma[0];
      }
      i += 1;
      continue;
    }

    if (ch === 'ん') {
      const next = peekSyllable(hira, i + 1);
      out += next && /^[aeiouy]/.test(next.roma) ? "n'" : 'n';
      i += 1;
      continue;
    }

    if (ch === 'ー') {
      const lastVowel = /[aeiou]$/.exec(out)?.[0];
      if (lastVowel) out += lastVowel;
      i += 1;
      continue;
    }

    const syl = peekSyllable(hira, i);
    if (syl) {
      out += syl.roma;
      i += syl.step;
      continue;
    }

    if (PUNCT_MAP[ch]) {
      out += PUNCT_MAP[ch];
    } else {
      out += ch;
    }
    i += 1;
  }

  return out.replace(/\s+/g, ' ').trim();
}

const TRAILING_PUNCT_RE = /[\p{P}\p{S}\s]+$/u;
const LEADING_PUNCT_RE = /^[\p{P}\p{S}\s]+/u;
const MID_CLOSE_QUOTE_RE = /^(.+?)([」』）】"']+)([ぁ-ゔァ-ヶー]+)$/u;

function extractAffixPunct(text: string): {
  leading: string;
  core: string;
  midClose: string;
  postQuoteKana: string;
  trailing: string;
} {
  const leading = LEADING_PUNCT_RE.exec(text)?.[0] ?? '';
  const rest = text.slice(leading.length);
  const trailing = TRAILING_PUNCT_RE.exec(rest)?.[0] ?? '';
  const core = rest.slice(0, rest.length - trailing.length);
  const mid = MID_CLOSE_QUOTE_RE.exec(core);
  if (mid) {
    return {
      leading,
      core,
      midClose: mid[2]!,
      postQuoteKana: katakanaToHiragana(mid[3]!),
      trailing,
    };
  }
  return { leading, core, midClose: '', postQuoteKana: '', trailing };
}

/**
 * Ghép phiên âm Hiragana cho cả câu từ danh sách cụm `chunks`, giữ lại dấu câu gốc (kể cả dấu ngoặc giữa từ và trợ từ như 「大会議室」へ) và tách khoảng nhẹ giữa các cụm.
 */
export function buildSentenceReading(chunks: readonly { text: string; reading: string }[]): string {
  if (!chunks.length) return '';
  const parts: string[] = [];
  for (const chunk of chunks) {
    const kana = chunk.reading.trim();
    if (!kana) {
      parts.push(katakanaToHiragana(chunk.text.trim()));
      continue;
    }
    const { leading, midClose, postQuoteKana, trailing } = extractAffixPunct(chunk.text);
    if (midClose && postQuoteKana && kana.endsWith(postQuoteKana)) {
      const stem = kana.slice(0, kana.length - postQuoteKana.length);
      parts.push(`${leading}${stem}${midClose}${postQuoteKana}${trailing}`);
    } else {
      parts.push(`${leading}${kana}${trailing}`);
    }
  }
  return parts.join(' ').replace(/\s+/g, ' ').trim();
}

/**
 * Chuyển một cụm bunsetsu sang Romaji, xử lý chính xác trợ từ `は` (`wa`) và `へ` (`e`) ở cuối cụm
 * mà không làm sai các từ vựng như `母 (はは -> haha)` hay `部屋 (へや -> heya)`.
 */
function chunkToRomaji(chunk: { text: string; reading: string }): string {
  const { leading, core, midClose, postQuoteKana, trailing } = extractAffixPunct(chunk.text);
  let kana = chunk.reading.trim() || katakanaToHiragana(core);

  const punctToRoma = (raw: string) =>
    raw ? [...raw].map((c) => PUNCT_MAP[c]?.trim() ?? c).join('') : '';

  const leadRoma = punctToRoma(leading);
  const midCloseRoma = punctToRoma(midClose);
  const trailRoma = punctToRoma(trailing);

  if (midClose && postQuoteKana && kana.endsWith(postQuoteKana)) {
    const stemKana = kana.slice(0, kana.length - postQuoteKana.length);
    const stemRoma = stemKana ? kanaToRomaji(stemKana) : '';
    const postRoma =
      postQuoteKana === 'は'
        ? 'wa'
        : postQuoteKana === 'へ'
          ? 'e'
          : postQuoteKana === 'を'
            ? 'o'
            : kanaToRomaji(postQuoteKana);
    return `${leadRoma}${stemRoma}${midCloseRoma}${postRoma ? ` ${postRoma}` : ''}${trailRoma}`.trim();
  }

  // Tách trợ từ gắn ngay sau gốc chữ Hán/số (明日の -> ashita no, 先生に -> sensei ni, 参加者が -> sankasha ga)
  // nhưng giữ nguyên các từ thuần kana hoặc động từ có okurigana (食べる -> taberu, もの -> mono).
  const KANJI_PARTICLES = ['から', 'まで', 'より', 'だけ', 'ほど', 'では', 'には', 'とは', 'は', 'へ', 'を', 'が', 'の', 'に', 'で', 'と', 'も', 'や'] as const;
  let suffixRoma = '';
  if (core.endsWith('は') && kana.endsWith('は') && (core.length > 1 || chunk.reading.trim() === 'は')) {
    kana = kana.slice(0, -1);
    suffixRoma = kana.length > 0 ? ' wa' : 'wa';
  } else if (core.endsWith('へ') && kana.endsWith('へ') && (core.length > 1 || chunk.reading.trim() === 'へ')) {
    kana = kana.slice(0, -1);
    suffixRoma = kana.length > 0 ? ' e' : 'e';
  } else if (core.endsWith('を') && kana.endsWith('を') && core.length > 1) {
    kana = kana.slice(0, -1);
    suffixRoma = ' o';
  } else {
    for (const part of KANJI_PARTICLES) {
      if (core.length > part.length && core.endsWith(part) && kana.length > part.length && kana.endsWith(part)) {
        const stem = core.slice(0, core.length - part.length);
        // Chỉ tách khi ký tự ngay trước trợ từ là chữ Hán, chữ số hoặc chữ cái Latinh (không phải okurigana của động/tính từ).
        if (/[\p{Script=Han}々0-9A-Za-z０-９Ａ-Ｚａ-ｚ]$/u.test(stem)) {
          kana = kana.slice(0, kana.length - part.length);
          const partRoma = part.endsWith('は')
            ? `${kanaToRomaji(part.slice(0, -1))}wa`
            : kanaToRomaji(part);
          suffixRoma = ` ${partRoma}`;
        }
        break;
      }
    }
  }

  const bodyRoma = kana ? kanaToRomaji(kana) : '';

  return `${leadRoma}${bodyRoma}${suffixRoma}${trailRoma}`.trim();
}

/** Ghép phiên âm Romaji đầy đủ cho cả câu từ danh sách cụm `chunks`. */
export function buildSentenceRomaji(chunks: readonly { text: string; reading: string }[]): string {
  if (!chunks.length) return '';
  return chunks
    .map(chunkToRomaji)
    .filter(Boolean)
    .join(' ')
    .replace(/\s+([,.;!?])/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}
