import type { Modifier, PageSettings } from '../../core/settings.ts';
import { scanAt, type ScanResult } from './scan.ts';

const MODIFIER_KEYS: Record<Exclude<Modifier, 'none'>, string> = { shift: 'Shift', alt: 'Alt', ctrl: 'Control' };

/** Đúng phím đã chọn được giữ và không kèm phím khác, để không chen vào Ctrl+Shift+... */
function isHeld(event: MouseEvent | KeyboardEvent, modifier: Modifier): boolean {
  return (
    event.shiftKey === (modifier === 'shift') &&
    event.altKey === (modifier === 'alt') &&
    event.ctrlKey === (modifier === 'ctrl') &&
    !event.metaKey
  );
}

const isTyping = (event: KeyboardEvent) => {
  const target = event.composedPath()[0];
  return target instanceof HTMLElement && (target.isContentEditable || target.matches('input, textarea, select'));
};

/**
 * Quét khi giữ phím và trỏ chuột (FR-04). Chưa giữ phím thì mỗi mousemove chỉ ghi lại tọa độ (NFR-05).
 * `onScan` được gọi khi con trỏ sang ký tự khác; null nghĩa là không còn trỏ vào chữ Nhật.
 */
export function createHoverTrigger(getSettings: () => PageSettings, onScan: (result: ScanResult | null) => void) {
  let pointer: { x: number; y: number } | null = null;
  let frame = 0;
  let last: ScanResult | null = null;

  const schedule = () => {
    // Nhiều mousemove trong một khung hình chỉ quét một lần, ở tọa độ mới nhất.
    frame ||= requestAnimationFrame(() => {
      frame = 0;
      if (!pointer) return;
      const result = scanAt(pointer.x, pointer.y);
      if (result ? last?.isSameStart(result) : !last) return;
      last = result;
      onScan(result);
    });
  };

  return {
    onMouseMove(event: MouseEvent) {
      pointer = { x: event.clientX, y: event.clientY };
      const { enabled, modifier } = getSettings();
      // Đang giữ nút chuột là đang bôi đen hoặc kéo thả.
      if (enabled && event.buttons === 0 && isHeld(event, modifier)) schedule();
    },
    onKeyDown(event: KeyboardEvent) {
      const { enabled, modifier } = getSettings();
      if (!enabled || modifier === 'none' || event.key !== MODIFIER_KEYS[modifier]) return;
      if (event.repeat || !isHeld(event, modifier) || isTyping(event)) return;
      // Nhấn phím lần nữa tại chỗ cũ là muốn tra lại.
      last = null;
      schedule();
    },
    onMouseLeave() {
      pointer = null;
    },
    stop() {
      cancelAnimationFrame(frame);
      frame = 0;
      last = null;
    },
  };
}
