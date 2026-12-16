import { defineConfig } from '@playwright/test';

/** Chạy trên bản build ở .output/chrome-mv3 (`npm run test:e2e` tự build trước). */
export default defineConfig({
  testDir: 'e2e',
  // Nạp từ điển mất khoảng 20 giây nên mọi test dùng chung một trình duyệt.
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 5_000 },
  reporter: [['list']],
});
