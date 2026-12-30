import { containsJapanese } from '../../core/japanese/chars.ts';
import { MAX_GRAMMAR_SENTENCE } from '../../core/messages.ts';
import { unionRects, type RectLike } from './position.ts';
import { extractSentenceFromRange } from './scan.ts';

export type SelectionEvaluation =
  | { kind: 'valid'; text: string; charCount: number; limit: number }
  | { kind: 'too-long'; charCount: number; limit: number };

export interface PageSelection {
  evaluation: SelectionEvaluation;
  anchor: RectLike;
  rects: RectLike[];
  surroundingSentence: string;
}

/**
 * Kiểm tra chuỗi người dùng vừa bôi đen (FR-12):
 * - Rỗng hoặc không có ký tự tiếng Nhật → trả null (không hiện thanh nổi).
 * - Vượt quá 500 ký tự (đếm theo Unicode code point) → trả `too-long` (TEXT_TOO_LONG).
 */
export function evaluateSelection(rawText: string, limit = MAX_GRAMMAR_SENTENCE): SelectionEvaluation | null {
  const text = rawText.trim();
  if (!text || !containsJapanese(text)) return null;
  const charCount = [...text].length;
  if (charCount > limit) {
    return { kind: 'too-long', charCount, limit };
  }
  return { kind: 'valid', text, charCount, limit };
}

/** Đọc vùng chọn hiện tại trên trang web, bỏ qua vùng chọn bên trong Shadow DOM của JAHOVER. */
export function readPageSelection(shadowHost: Node | null): PageSelection | null {
  const sel = window.getSelection();
  if (!sel || sel.isCollapsed || sel.rangeCount === 0) return null;

  if (shadowHost && (shadowHost.contains(sel.anchorNode) || shadowHost.contains(sel.focusNode))) {
    return null;
  }

  const evaluation = evaluateSelection(sel.toString());
  if (!evaluation) return null;

  const rects: RectLike[] = [];
  for (let i = 0; i < sel.rangeCount; i++) {
    const range = sel.getRangeAt(i);
    for (const r of range.getClientRects()) {
      if (r.width > 0 || r.height > 0) {
        rects.push({
          left: r.left,
          top: r.top,
          right: r.right,
          bottom: r.bottom,
          width: r.width,
          height: r.height,
        });
      }
    }
  }

  const anchor = unionRects(rects);
  if (!anchor) return null;
  const fallback = evaluation.kind === 'valid' ? evaluation.text : '';
  const surroundingSentence =
    evaluation.kind === 'valid' ? extractSentenceFromRange(sel.getRangeAt(0), fallback) : '';
  return { evaluation, anchor, rects, surroundingSentence };
}
