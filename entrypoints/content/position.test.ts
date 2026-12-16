import { describe, expect, it } from 'vitest';
import { computePopupPosition, unionRects, type RectLike } from './position.ts';

const rect = (left: number, top: number, width: number, height: number): RectLike => ({
  left,
  top,
  right: left + width,
  bottom: top + height,
  width,
  height,
});

describe('computePopupPosition — không tràn viền (FR-08)', () => {
  const viewport = { width: 1280, height: 800 };
  const popup = { width: 352, height: 280 };

  it('ưu tiên đặt bên dưới từ đang trỏ khi còn đủ chỗ', () => {
    const pos = computePopupPosition(rect(120, 100, 60, 22), popup, viewport);
    expect(pos.placement).toBe('bottom');
    expect(pos.left).toBe(120);
    expect(pos.top).toBe(130);
  });

  it('tự lật lên trên khi chạm mép dưới màn hình', () => {
    const pos = computePopupPosition(rect(200, 700, 60, 22), popup, viewport);
    expect(pos.placement).toBe('top');
    expect(pos.top).toBe(700 - popup.height - 8);
    expect(pos.top).toBeGreaterThanOrEqual(8);
  });

  it('kẹp sát mép phải với khoảng đệm 8px khi từ ở gần góc phải', () => {
    const pos = computePopupPosition(rect(1180, 120, 80, 22), popup, viewport);
    expect(pos.left + popup.width).toBeLessThanOrEqual(viewport.width - 8);
    expect(pos.left).toBe(1280 - 352 - 8);
  });

  it('văn bản chữ dọc đặt bên trái cột chữ, tự lật sang phải khi sát mép trái', () => {
    const rightCol = computePopupPosition(rect(900, 120, 24, 100), popup, viewport, { vertical: true });
    expect(rightCol.placement).toBe('left');
    expect(rightCol.left).toBe(900 - popup.width - 8);

    const leftCol = computePopupPosition(rect(40, 120, 24, 100), popup, viewport, { vertical: true });
    expect(leftCol.placement).toBe('right');
    expect(leftCol.left).toBe(40 + 24 + 8);
  });

  it('vẫn giữ bên trong khung nhìn ngay cả khi màn hình rất nhỏ', () => {
    const pos = computePopupPosition(rect(300, 350, 40, 20), { width: 352, height: 400 }, { width: 380, height: 420 });
    expect(pos.left).toBeGreaterThanOrEqual(8);
    expect(pos.top).toBeGreaterThanOrEqual(8);
    expect(pos.left + 352).toBeLessThanOrEqual(380 - 8);
    expect(pos.top + 400).toBeLessThanOrEqual(420 - 8);
  });
});

describe('unionRects', () => {
  it('gộp nhiều đoạn chữ thành khung bao ngoài cùng và bỏ qua đoạn rỗng', () => {
    const box = unionRects([rect(0, 0, 0, 0), rect(100, 50, 20, 18), rect(120, 48, 30, 22)]);
    expect(box).toEqual({ left: 100, top: 48, right: 150, bottom: 70, width: 50, height: 22 });
    expect(unionRects([])).toBeNull();
  });
});
