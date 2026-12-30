import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PopupView, type PopupViewProps } from './PopupView.tsx';

function render(overrides: Partial<PopupViewProps> = {}): string {
  const props: PopupViewProps = {
    version: '0.2.0',
    enabled: true,
    hostname: 'ja.wikipedia.org',
    blockedBy: null,
    dictionaryLabel: 'Sẵn sàng · 25.657 mục',
    aiLabel: 'Gemini Flash · Đã có key',
    notebookCount: 12,
    onToggleEnabled: () => {},
    onToggleHost: () => {},
    onOpenSidePanel: () => {},
    onOpenNotebook: () => {},
    onOpenSettings: () => {},
    ...overrides,
  };
  return renderToStaticMarkup(createElement(PopupView, props));
}

describe('PopupView', () => {
  it('hiện phiên bản, trang hiện tại, trạng thái từ điển/AI và số từ trong sổ', () => {
    const html = render();
    expect(html).toContain('v0.2.0');
    expect(html).toContain('ja.wikipedia.org');
    expect(html).toContain('Sẵn sàng · 25.657 mục');
    expect(html).toContain('Gemini Flash · Đã có key');
    expect(html).toContain('Sổ từ (12)');
    expect(html).toContain('Mở Side Panel ngữ pháp');
  });

  it('trang nội bộ: vô hiệu hóa công tắc theo tên miền và báo lý do', () => {
    const html = render({ hostname: null });
    expect(html).toContain('Không chạy trên trang nội bộ của trình duyệt');
    expect(html).toMatch(/aria-label="Bật hoặc tắt tra từ cho trang này"[^>]*disabled|disabled[^>]*aria-label="Bật hoặc tắt tra từ cho trang này"/);
  });

  it('tên miền con bị tắt theo tên miền cha: hiển thị đang tắt và công tắc ở trạng thái tắt', () => {
    const html = render({ blockedBy: 'wikipedia.org' });
    expect(html).toContain('Đang tắt (theo wikipedia.org)');
    expect(html).toMatch(/role="switch" aria-checked="false" aria-label="Bật hoặc tắt tra từ cho trang này"/);
  });

  it('công tắc toàn cục phản ánh enabled', () => {
    expect(render({ enabled: false })).toMatch(/aria-checked="false" aria-label="Bật hoặc tắt tra từ toàn cục"/);
  });
});
