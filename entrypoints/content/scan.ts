import { containsJapanese } from '../../core/japanese/chars.ts';

export interface ScanResult {
  /** Tối đa 20 ký tự kể từ ký tự dưới con trỏ, đã bỏ furigana. */
  text: string;
  /**
   * Trích lười cả câu tiếng Nhật bao quanh vị trí đang trỏ (bỏ furigana <rt>, cắt theo dấu kết câu, ≤ 500 ký tự).
   * Chỉ chạy khi người dùng bấm Lưu từ hoặc bấm Phân tích cả câu để không tốn thêm 0.1 ms nào lúc rê chuột (NFR-01).
   */
  sentence(): string;
  /**
   * Các đoạn trên trang ứng với `length` đơn vị UTF-16 đầu của `text`, mỗi node chữ một đoạn
   * để không phủ lên furigana. Rỗng với input/textarea vì trình duyệt không cho lấy Range ở đó.
   */
  ranges(length: number): Range[];
  /** Hai lần quét cùng ký tự thì bằng nhau. */
  isSameStart(other: ScanResult): boolean;
}

const MAX_CHARS = 20;
const MAX_SENTENCE_CHARS = 500;
const SENTENCE_END_RE = /[。！？!?\r\n]/;
/** Ký tự vô hình do trang chèn để ngắt dòng; không thuộc về từ. */
const INVISIBLE = /^[\u00ad\u200b-\u200d\u2060\ufeff]$/;
const INLINE_DISPLAY = /^(inline|contents|ruby|ruby-base|ruby-base-container)$/;
const ANNOTATION = 'rt, rp, rtc';
/** Không bao giờ đọc ô mật khẩu, email, số điện thoại... */
const READABLE_INPUT_TYPES = new Set(['text', 'search']);

interface Piece {
  char: string;
  node: Node;
  start: number;
}

function contains(rect: DOMRect, x: number, y: number): boolean {
  return x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
}

function openShadowRootsAt(x: number, y: number): ShadowRoot[] {
  const roots: ShadowRoot[] = [];
  let root = document.elementFromPoint(x, y)?.shadowRoot;
  while (root && !roots.includes(root)) {
    roots.push(root);
    root = root.elementFromPoint(x, y)?.shadowRoot;
  }
  return roots;
}

/** Vị trí bắt đầu của ký tự nằm ngay trước `offset`, không cắt đôi cặp surrogate. */
function previousOffset(text: string, offset: number): number {
  const pair = offset >= 2 && /[\udc00-\udfff]/.test(text[offset - 1]!) && /[\ud800-\udbff]/.test(text[offset - 2]!);
  return offset - (pair ? 2 : 1);
}

/**
 * Trình duyệt trả vị trí con trỏ chữ gần nhất: trỏ vào nửa sau của một ký tự thì nhận vị trí
 * phía sau nó. Đối chiếu với khung thật của ký tự, nhờ vậy đúng cả chữ ngang lẫn chữ dọc.
 */
function charOffsetAt(node: Text, offset: number, x: number, y: number): number | null {
  const range = document.createRange();
  for (const start of [offset, previousOffset(node.data, offset)]) {
    if (start < 0 || start >= node.length) continue;
    const length = String.fromCodePoint(node.data.codePointAt(start)!).length;
    range.setStart(node, start);
    range.setEnd(node, start + length);
    if ([...range.getClientRects()].some((rect) => contains(rect, x, y))) return start;
  }
  return null;
}

/** Thêm ký tự từ `start`. Trả false khi đã đủ hoặc gặp khoảng trắng. */
function collect(pieces: Piece[], node: Node, text: string, start: number): boolean {
  for (let offset = start; offset < text.length; ) {
    const char = String.fromCodePoint(text.codePointAt(offset)!);
    if (/\s/.test(char) || pieces.length === MAX_CHARS) return false;
    if (!INVISIBLE.test(char)) pieces.push({ char, node, start: offset });
    offset += char.length;
  }
  return pieces.length < MAX_CHARS;
}

/** Đi tiếp qua các phần tử cùng dòng (<b>, <a>, <ruby>...), dừng ở ranh giới khối. */
function collectFrom(textNode: Text, offset: number): Piece[] {
  const pieces: Piece[] = [];
  if (!collect(pieces, textNode, textNode.data, offset)) return pieces;

  let current: Node = textNode;
  for (;;) {
    while (!current.nextSibling) {
      const parent: Node | null = current.parentNode;
      if (!(parent instanceof Element) || !INLINE_DISPLAY.test(getComputedStyle(parent).display)) return pieces;
      current = parent;
    }
    current = current.nextSibling;

    // Đi xuống node chữ đầu tiên của nhánh này.
    while (current instanceof Element) {
      const { display, visibility } = getComputedStyle(current);
      if (display === 'none' || display === 'ruby-text' || visibility === 'hidden' || current.matches(ANNOTATION)) break;
      if (!INLINE_DISPLAY.test(display) || current.matches('br, img, svg, input, textarea, select, button, video, canvas')) return pieces;
      if (!current.firstChild) break;
      current = current.firstChild;
    }
    if (current instanceof Text && !collect(pieces, current, current.data, 0)) return pieces;
  }
}

function piecesInField(field: Element, position: CaretPosition, x: number, y: number): Piece[] {
  const readable =
    field instanceof HTMLTextAreaElement || (field instanceof HTMLInputElement && READABLE_INPUT_TYPES.has(field.type));
  const caret = position.getClientRect();
  if (!readable || !caret || y < caret.top || y > caret.bottom) return [];
  const offset = x < caret.left ? previousOffset(field.value, position.offset) : position.offset;
  const pieces: Piece[] = [];
  if (offset >= 0) collect(pieces, field, field.value, offset);
  return pieces;
}

function clampCodePoints(raw: string, max: number): string {
  const cps = [...raw];
  return cps.length <= max ? raw : cps.slice(0, max).join('');
}

function sliceSentenceAt(full: string, pivotIndex: number, fallback: string): string {
  if (!full) return fallback;
  let start = 0;
  for (let i = Math.min(pivotIndex - 1, full.length - 1); i >= 0; i--) {
    if (SENTENCE_END_RE.test(full[i]!)) {
      start = i + 1;
      break;
    }
  }
  let end = full.length;
  for (let i = Math.max(0, pivotIndex); i < full.length; i++) {
    if (SENTENCE_END_RE.test(full[i]!)) {
      end = i + 1;
      while (end < full.length && /^[」』）】"']$/.test(full[end]!)) end++;
      break;
    }
  }
  const candidate = full.slice(start, end).replace(/\s+/g, ' ').trim();
  if (!candidate || !containsJapanese(candidate)) return fallback;
  return clampCodePoints(candidate, MAX_SENTENCE_CHARS);
}

function extractSentenceAround(first: Piece, fallback: string): string {
  const { node, start } = first;
  if (node instanceof HTMLInputElement || node instanceof HTMLTextAreaElement) {
    return sliceSentenceAt(node.value, start, fallback);
  }
  if (!(node instanceof Text) || !node.isConnected) return fallback;

  let blockRoot: Element | null = node.parentElement;
  while (
    blockRoot?.parentElement &&
    INLINE_DISPLAY.test(getComputedStyle(blockRoot).display)
  ) {
    blockRoot = blockRoot.parentElement;
  }
  if (!blockRoot) return fallback;

  let clean = '';
  let pivot = -1;
  const walker = document.createTreeWalker(blockRoot, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
    acceptNode(current) {
      if (current instanceof Element) {
        if (current.matches('rt, rp, rtc, script, style, noscript, svg')) {
          return NodeFilter.FILTER_REJECT;
        }
        const { display, visibility } = getComputedStyle(current);
        if (display === 'none' || display === 'ruby-text' || visibility === 'hidden') {
          return NodeFilter.FILTER_REJECT;
        }
        return NodeFilter.FILTER_SKIP;
      }
      return NodeFilter.FILTER_ACCEPT;
    },
  });

  let current = walker.nextNode();
  while (current) {
    if (current instanceof Text) {
      const raw = current.data;
      for (let i = 0; i < raw.length; ) {
        if (current === node && i === start) pivot = clean.length;
        const ch = String.fromCodePoint(raw.codePointAt(i)!);
        if (!INVISIBLE.test(ch)) clean += ch;
        i += ch.length;
      }
      if (current === node && pivot < 0) pivot = clean.length;
    }
    current = walker.nextNode();
  }

  return pivot < 0 ? fallback : sliceSentenceAt(clean, pivot, fallback);
}

/** Trích cả câu tiếng Nhật bao quanh một DOM Range khi người dùng tô chuột chọn một từ/cụm ngắn. */
export function extractSentenceFromRange(range: Range, fallback: string): string {
  const container = range.startContainer;
  if (container instanceof Text) {
    return extractSentenceAround({ char: '', node: container, start: range.startOffset }, fallback);
  }
  return fallback;
}

/**
 * Mở rộng độ dài cụm tự nhiên tại điểm trỏ/click đúp: nối thêm hậu tố ngữ pháp hoặc chữ số đi liền sau từ chính
 * để khung bao trên trang ôm trọn cụm từ vựng – ngữ pháp – chữ Hán (vd: `から5`, `増えたため`, `予定されている`, `放送だけでなく`, `方向け`).
 */
export function expandNaturalPhraseLength(scanText: string, baseMatchedLength: number): number {
  if (baseMatchedLength <= 0 || baseMatchedLength >= scanText.length) return baseMatchedLength;
  const rest = scanText.slice(baseMatchedLength);
  // Nối chữ số đi ngay sau trợ từ から / まで / 第 (vd: から5, まで10)
  const trailingDigits = /^[0-9０-９]{1,4}/.exec(rest)?.[0];
  if (trailingDigits && /(?:から|まで|第)$/.test(scanText.slice(0, baseMatchedLength))) {
    return baseMatchedLength + trailingDigits.length;
  }
  // Nối đuôi ngữ pháp thông dụng đi liền sau động/tính/danh từ để khung bao ôm gọn cả cụm học
  const grammarTail =
    /^(?:について|によって|による|に対して|に対する|に関して|に関する|にとって|として|だけでなく|ばかりでなく|向け(?:の)?|されている|されています|された|ている|ています|ていた|ていく|てくる|てしまう|ておく|てみる|てある|いただけます|いただける|ください|なければならない|なくてもいい|てもいい|てはいけない|たことがある|つもり(?:だ|です)?|ため(?:に)?|ので|のに|ながら|ないで|ずに|らしい|みたい(?:だ|です)?|よう(?:だ|です|に)|べき(?:だ|です)?|わけ(?:では|には)?)/.exec(
      rest,
    )?.[0];
  if (grammarTail) {
    return Math.min(scanText.length, baseMatchedLength + grammarTail.length);
  }
  return baseMatchedLength;
}

function toResult(pieces: Piece[]): ScanResult | null {
  const text = pieces.map(({ char }) => char).join('');
  if (!containsJapanese(text)) return null;
  const first = pieces[0]!;
  let cachedSentence: string | undefined;
  return {
    text,
    sentence() {
      cachedSentence ??= extractSentenceAround(first, text);
      return cachedSentence;
    },
    ranges(length) {
      const ranges: Range[] = [];
      let used = 0;
      for (const { char, node, start } of pieces) {
        if (used >= length) break;
        used += char.length;
        // Trang có thể đã đổi nội dung sau khi quét.
        if (!(node instanceof Text) || !node.isConnected || start + char.length > node.length) continue;
        const last = ranges.at(-1);
        if (last?.endContainer === node) last.setEnd(node, start + char.length);
        else {
          const range = document.createRange();
          range.setStart(node, start);
          range.setEnd(node, start + char.length);
          ranges.push(range);
        }
      }
      return ranges;
    },
    isSameStart: (other) => other.text === text && (other as Keyed)[KEY].node === first.node && (other as Keyed)[KEY].start === first.start,
    [KEY]: first,
  } as Keyed;
}

const KEY = Symbol('vị trí bắt đầu');
type Keyed = ScanResult & { [KEY]: Piece };

const KATAKANA_WORD_CHAR = /^[\u30A1-\u30FA\u30FC-\u30FE]$/;

/** Nếu con trỏ đang trỏ vào giữa một từ Katakana liền mạch (vd trỏ chữ `ジ` trong `ラジオ`), tự lùi về đầu từ `ラ` (tối đa 12 ký tự, dừng ở `・`). */
function snapKatakanaWordStart(node: Text, start: number): number {
  const data = node.data;
  if (!KATAKANA_WORD_CHAR.test(data[start] ?? '')) return start;
  let cur = start;
  let steps = 0;
  while (cur > 0 && steps < 12 && KATAKANA_WORD_CHAR.test(data[cur - 1] ?? '')) {
    cur--;
    steps++;
  }
  return cur;
}

/** Lấy chữ Nhật dưới điểm (x, y) của khung nhìn (FR-05). Không có thì trả null. */
export function scanAt(x: number, y: number): ScanResult | null {
  const position = document.caretPositionFromPoint(x, y, { shadowRoots: openShadowRootsAt(x, y) });
  const node = position?.offsetNode;
  if (!position || !node) return null;
  if (node instanceof Element) return toResult(piecesInField(node, position, x, y));
  if (!(node instanceof Text) || node.parentElement?.closest(ANNOTATION)) return null;
  const rawStart = charOffsetAt(node, position.offset, x, y);
  if (rawStart === null) return null;
  const start = snapKatakanaWordStart(node, rawStart);
  return toResult(collectFrom(node, start));
}
