import { containsJapanese } from '../../core/japanese/chars.ts';

export interface ScanResult {
  /** Tối đa 20 ký tự kể từ ký tự dưới con trỏ, đã bỏ furigana. */
  text: string;
  /**
   * Các đoạn trên trang ứng với `length` đơn vị UTF-16 đầu của `text`, mỗi node chữ một đoạn
   * để không phủ lên furigana. Rỗng với input/textarea vì trình duyệt không cho lấy Range ở đó.
   */
  ranges(length: number): Range[];
  /** Hai lần quét cùng ký tự thì bằng nhau. */
  isSameStart(other: ScanResult): boolean;
}

const MAX_CHARS = 20;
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

function toResult(pieces: Piece[]): ScanResult | null {
  const text = pieces.map(({ char }) => char).join('');
  if (!containsJapanese(text)) return null;
  const first = pieces[0]!;
  return {
    text,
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

/** Lấy chữ Nhật dưới điểm (x, y) của khung nhìn (FR-05). Không có thì trả null. */
export function scanAt(x: number, y: number): ScanResult | null {
  const position = document.caretPositionFromPoint(x, y, { shadowRoots: openShadowRootsAt(x, y) });
  const node = position?.offsetNode;
  if (!position || !node) return null;
  if (node instanceof Element) return toResult(piecesInField(node, position, x, y));
  if (!(node instanceof Text) || node.parentElement?.closest(ANNOTATION)) return null;
  const start = charOffsetAt(node, position.offset, x, y);
  return start === null ? null : toResult(collectFrom(node, start));
}
