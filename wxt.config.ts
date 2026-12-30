import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'wxt';

export default defineConfig({
  modules: ['@wxt-dev/module-react'],
  manifest: {
    name: 'JAHOVER · Từ điển & Ngữ pháp Nhật–Việt',
    description: 'Tra từ, Kanji và giải thích ngữ pháp tiếng Nhật ngay trên trang web.',
    icons: {
      16: 'icon/16.png',
      32: 'icon/32.png',
      48: 'icon/48.png',
      96: 'icon/96.png',
      128: 'icon/128.png',
    },
    permissions: ['storage', 'unlimitedStorage', 'activeTab'],
    // Chỉ Gemini có sẵn; Groq, OpenRouter, Ollama cục bộ chỉ xin khi người dùng chọn (T025). `activeTab` cho Toolbar Popup (không dùng `tabs`).
    host_permissions: ['https://generativelanguage.googleapis.com/*'],
    optional_host_permissions: [
      'https://api.groq.com/*',
      'https://openrouter.ai/*',
      'http://localhost:11434/*',
      'http://127.0.0.1:11434/*',
    ],
    // caretPositionFromPoint có từ Chrome 128.
    minimum_chrome_version: '128',
  },
  vite: () => ({
    plugins: [tailwindcss()],
  }),
});
