import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'wxt';

export default defineConfig({
  modules: ['@wxt-dev/module-react'],
  manifest: {
    name: 'JAHOVER · Từ điển & Ngữ pháp Nhật–Việt',
    description: 'Tra từ, Kanji và giải thích ngữ pháp tiếng Nhật ngay trên trang web.',
    permissions: ['storage', 'unlimitedStorage'],
    // caretPositionFromPoint có từ Chrome 128.
    minimum_chrome_version: '128',
  },
  vite: () => ({
    plugins: [tailwindcss()],
  }),
});
