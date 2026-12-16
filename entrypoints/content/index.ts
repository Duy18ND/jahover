import { browser } from 'wxt/browser';
import { DEFAULT_SETTINGS, settingsForHost, type PageSettings } from '../../core/settings.ts';
import { createHoverTrigger } from './trigger.ts';

export default defineContentScript({
  matches: ['<all_urls>'],
  main(ctx) {
    let settings = settingsForHost(DEFAULT_SETTINGS, location.hostname);
    const refreshSettings = async () => {
      try {
        const reply = await browser.runtime.sendMessage({ type: 'SETTINGS_GET', host: location.hostname });
        if (reply?.success) settings = reply.data as PageSettings;
      } catch {
        // Extension vừa được cập nhật: giữ cài đặt đang có.
      }
      if (!settings.enabled) trigger.stop();
    };

    const trigger = createHoverTrigger(
      () => settings,
      () => {
        // Tra từ điển (T016) và hiện popup (T015).
      },
    );

    ctx.addEventListener(document, 'mousemove', trigger.onMouseMove, { passive: true, capture: true });
    ctx.addEventListener(document, 'keydown', trigger.onKeyDown, { passive: true, capture: true });
    ctx.addEventListener(document.documentElement, 'mouseleave', trigger.onMouseLeave);
    // Đổi cài đặt ở tab khác rồi quay lại thì có hiệu lực ngay.
    ctx.addEventListener(document, 'visibilitychange', () => {
      if (!document.hidden) void refreshSettings();
    });
    ctx.onInvalidated(() => trigger.stop());
    void refreshSettings();
  },
});
