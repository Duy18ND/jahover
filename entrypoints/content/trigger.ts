import type { Modifier, PageSettings } from '../../core/settings.ts';
import { scanAt, type ScanResult } from './scan.ts';

const MODIFIER_KEYS: Record<Exclude<Modifier, 'none'>, string> = { shift: 'Shift', alt: 'Alt', ctrl: 'Control' };

/** Khoảng dừng chuột ngắn (ms) để tự động bao khung từ/cụm & mở Modal mà không cần giữ phím tắt. */
export const AUTO_DWELL_MS = 210;

export type TriggerSource = 'instant' | 'dwell';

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

const isInteractiveInputTarget = (event: MouseEvent) => {
  const target = event.composedPath()[0];
  return target instanceof HTMLElement && (target.isContentEditable || target.matches('input, textarea, select'));
};

/**
 * Hỗ trợ song song 2 cơ chế:
 * 1. Tức thì (0 ms qua rAF) khi người dùng giữ phím tắt (`Shift`/`Alt`/`Ctrl`) hoặc chọn `modifier === 'none'`.
 * 2. Tự động dừng chuột ngắn (`AUTO_DWELL_MS = 280 ms`) ngay khi bật extension để không bắt người dùng phải giữ phím.
 */
export function createHoverTrigger(
  getSettings: () => PageSettings,
  onScan: (result: ScanResult | null, source: TriggerSource) => void,
  isInsideModal?: (event: MouseEvent) => boolean,
) {
  let pointer: { x: number; y: number } | null = null;
  let frame = 0;
  let dwellTimer: ReturnType<typeof setTimeout> | undefined;
  let last: ScanResult | null = null;

  const clearDwell = () => {
    if (dwellTimer !== undefined) {
      clearTimeout(dwellTimer);
      dwellTimer = undefined;
    }
  };

  const runScan = (source: TriggerSource) => {
    if (!pointer) return;
    const result = scanAt(pointer.x, pointer.y);
    if (result ? last?.isSameStart(result) : !last) return;
    last = result;
    onScan(result, source);
  };

  const scheduleInstant = () => {
    clearDwell();
    frame ||= requestAnimationFrame(() => {
      frame = 0;
      runScan('instant');
    });
  };

  const scheduleDwell = () => {
    clearDwell();
    dwellTimer = setTimeout(() => {
      dwellTimer = undefined;
      runScan('dwell');
    }, AUTO_DWELL_MS);
  };

  return {
    onMouseMove(event: MouseEvent) {
      if (isInsideModal?.(event)) {
        clearDwell();
        return;
      }
      pointer = { x: event.clientX, y: event.clientY };
      const { enabled, modifier } = getSettings();
      if (!enabled || event.buttons !== 0) {
        clearDwell();
        return;
      }
      if (isHeld(event, modifier)) {
        scheduleInstant();
        return;
      }
      if (!isInteractiveInputTarget(event)) {
        scheduleDwell();
      }
    },
    onKeyDown(event: KeyboardEvent) {
      const { enabled, modifier } = getSettings();
      if (!enabled || modifier === 'none' || event.key !== MODIFIER_KEYS[modifier]) return;
      if (event.repeat || !isHeld(event, modifier) || isTyping(event)) return;
      last = null;
      scheduleInstant();
    },
    onMouseLeave() {
      clearDwell();
      pointer = null;
    },
    resetLast() {
      last = null;
    },
    stop() {
      clearDwell();
      cancelAnimationFrame(frame);
      frame = 0;
      last = null;
    },
  };
}
