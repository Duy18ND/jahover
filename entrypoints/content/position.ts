export interface RectLike {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

export interface SizeLike {
  width: number;
  height: number;
}

export interface PopupPosition {
  left: number;
  top: number;
  placement: 'bottom' | 'top' | 'left' | 'right';
}

const DEFAULT_MARGIN = 8;
const DEFAULT_GAP = 8;

function clamp(value: number, min: number, max: number): number {
  if (max < min) return min;
  return Math.min(Math.max(value, min), max);
}

/**
 * Tính tọa độ cố định (viewport) cho Popup Hover (FR-08, DESIGN.md 5.3).
 * - Văn bản ngang: ưu tiên đặt dưới từ khớp, tự lật lên trên nếu thiếu chỗ phía dưới.
 * - Văn bản dọc (vertical-rl/lr): ưu tiên đặt bên trái cột chữ, tự lật sang phải nếu thiếu chỗ.
 * - Luôn kẹp trong `[margin, viewport - size - margin]` để không bao giờ tràn 4 mép màn hình.
 */
export function computePopupPosition(
  anchor: RectLike,
  popup: SizeLike,
  viewport: SizeLike,
  options: { vertical?: boolean; margin?: number; gap?: number } = {},
): PopupPosition {
  const margin = options.margin ?? DEFAULT_MARGIN;
  const gap = options.gap ?? DEFAULT_GAP;
  const maxLeft = Math.max(margin, viewport.width - popup.width - margin);
  const maxTop = Math.max(margin, viewport.height - popup.height - margin);

  if (options.vertical) {
    const spaceLeft = anchor.left - margin;
    const spaceRight = viewport.width - anchor.right - margin;
    const fitsLeft = spaceLeft >= popup.width + gap;
    const fitsRight = spaceRight >= popup.width + gap;

    let placement: 'left' | 'right';
    let rawLeft: number;
    if (fitsLeft || (!fitsRight && spaceLeft >= spaceRight)) {
      placement = 'left';
      rawLeft = anchor.left - popup.width - gap;
    } else {
      placement = 'right';
      rawLeft = anchor.right + gap;
    }

    return {
      left: Math.round(clamp(rawLeft, margin, maxLeft)),
      top: Math.round(clamp(anchor.top, margin, maxTop)),
      placement,
    };
  }

  const spaceBelow = viewport.height - anchor.bottom - margin;
  const spaceAbove = anchor.top - margin;
  const fitsBelow = spaceBelow >= popup.height + gap;
  const fitsAbove = spaceAbove >= popup.height + gap;

  let placement: 'bottom' | 'top';
  let rawTop: number;
  if (fitsBelow || (!fitsAbove && spaceBelow >= spaceAbove)) {
    placement = 'bottom';
    rawTop = anchor.bottom + gap;
  } else {
    placement = 'top';
    rawTop = anchor.top - popup.height - gap;
  }

  return {
    left: Math.round(clamp(anchor.left, margin, maxLeft)),
    top: Math.round(clamp(rawTop, margin, maxTop)),
    placement,
  };
}

/** Gộp danh sách DOMRect (nhiều dòng hoặc nhiều node trong ruby) thành một khung bao duy nhất. */
export function unionRects(rects: readonly RectLike[]): RectLike | null {
  let left = Infinity;
  let top = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;

  for (const r of rects) {
    if (r.width === 0 && r.height === 0) continue;
    if (r.left < left) left = r.left;
    if (r.top < top) top = r.top;
    if (r.right > right) right = r.right;
    if (r.bottom > bottom) bottom = r.bottom;
  }

  if (!Number.isFinite(left)) return null;
  return { left, top, right, bottom, width: right - left, height: bottom - top };
}
