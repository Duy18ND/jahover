import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { cpus } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import type { Page } from '@playwright/test';
import { EXTENSION_DIR, PAGE_URL, expect, extensionId, launchExtension, test, waitForDictionary } from './fixtures.ts';

/** Số đo NFR-01 đến NFR-04; in ra màn hình và ghi vào perf-results/perf.json. */
const results: Record<string, unknown> = { cpu: cpus()[0]?.model.trim(), luc: new Date().toISOString() };
const round = (value: number) => Math.round(value * 10) / 10;
const percentile = (values: number[], p: number) =>
  round([...values].sort((a, b) => a - b)[Math.ceil(values.length * p) - 1]!);

test.afterAll(async () => {
  await mkdir('perf-results', { recursive: true });
  await writeFile('perf-results/perf.json', JSON.stringify(results, null, 2));
  console.log(JSON.stringify(results, null, 2));
});

const WORDS = ['食べる', '行きました', '日本語', '勉強', '新聞', '読まなかった', '図書館', '美しい', '経済', '影響'];

interface Probe {
  last: number;
  shown: number | null;
}

async function prepare(page: Page): Promise<void> {
  await page.evaluate((words) => {
    document.body.innerHTML = words
      .map((word, i) => `<p style="margin:0 0 0 400px;font:20px/2 serif"><span id="w${i}">${word}</span></p>`)
      .join('');
    const state = window as unknown as Probe;
    state.last = 0;
    state.shown = null;
    document.addEventListener(
      'mousemove',
      (event) => {
        state.last = event.timeStamp;
        state.shown = null;
      },
      true,
    );
    const check = () => {
      const headword = document.querySelector('[data-jahover-root]')?.shadowRoot?.querySelector('.jh-headword');
      if (headword && state.shown === null) state.shown = performance.now() - state.last;
    };
    // Shadow root được tạo lười ở lần tra đầu tiên.
    const waitRoot = new MutationObserver(() => {
      const root = document.querySelector('[data-jahover-root]')?.shadowRoot;
      if (!root) return;
      waitRoot.disconnect();
      new MutationObserver(check).observe(root, { childList: true, subtree: true });
      check();
    });
    waitRoot.observe(document.documentElement, { childList: true });
  }, WORDS);
}

/** Thời gian từ sự kiện mousemove cuối tới khi kết quả có trong DOM của popup. */
async function measureHover(page: Page, index: number): Promise<number> {
  await page.mouse.move(5, 700);
  await expect(page.locator('.jh-popup')).toHaveCount(0);
  const box = (await page.locator(`#w${index}`).boundingBox())!;
  await page.mouse.move(box.x + 8, box.y + box.height / 2);
  const shown = await page.waitForFunction(() => (window as unknown as Probe).shown);
  return (await shown.jsonValue())!;
}

test('NFR-01: hover p95 dưới 50 ms khi Service Worker đang thức', async ({ web }) => {
  await prepare(web);
  await web.keyboard.down('Shift');
  await measureHover(web, 0);
  const samples: number[] = [];
  for (let i = 0; i < 100; i++) samples.push(await measureHover(web, i % WORDS.length));
  await web.keyboard.up('Shift');
  results['NFR-01 hover (ms)'] = {
    mau: samples.length,
    p50: percentile(samples, 0.5),
    p95: percentile(samples, 0.95),
    max: percentile(samples, 1),
  };
  expect(percentile(samples, 0.95)).toBeLessThan(50);
});

test('NFR-02: lần tra đầu dưới 500 ms khi Service Worker khởi động lạnh', async ({ web, ext, context }) => {
  await prepare(web);
  const cdp = await context.newCDPSession(ext);
  let running = true;
  cdp.on('ServiceWorker.workerVersionUpdated', ({ versions }) => {
    for (const version of versions) running = version.runningStatus !== 'stopped';
  });
  await cdp.send('ServiceWorker.enable');
  await web.keyboard.down('Shift');
  const samples: number[] = [];
  for (let i = 0; i < 10; i++) {
    await web.mouse.move(5, 700);
    await cdp.send('ServiceWorker.stopAllWorkers');
    await expect.poll(() => running).toBe(false);
    samples.push(await measureHover(web, i));
    // Worker phải chạy lại thì mẫu này mới đúng là khởi động lạnh.
    await expect.poll(() => running).toBe(true);
  }
  await web.keyboard.up('Shift');
  results['NFR-02 SW lạnh (ms)'] = { mau: samples.length, p50: percentile(samples, 0.5), max: percentile(samples, 1) };
  expect(Math.max(...samples)).toBeLessThan(500);
});

test('NFR-03: nạp lần đầu dưới 90 giây, giao diện không treo, popup hiện tiến trình', async () => {
  test.setTimeout(150_000);
  const start = Date.now();
  const context = await launchExtension();
  try {
    const id = await extensionId(context);
    const options = await context.newPage();
    await options.goto(`chrome-extension://${id}/options.html`);

    // Popup phải hiện phần trăm rồi tự tra lại khi nạp xong (FR-01).
    const web = await context.newPage();
    await web.goto(PAGE_URL);
    await web.evaluate(() => {
      const state = window as unknown as { gap: number };
      state.gap = 0;
      let last = performance.now();
      setInterval(() => {
        const now = performance.now();
        state.gap = Math.max(state.gap, now - last - 50);
        last = now;
      }, 50);
    });
    const box = (await web.locator('#verb').boundingBox())!;
    await web.keyboard.down('Shift');
    await web.mouse.move(box.x + 10, box.y + box.height / 2);
    await web.waitForTimeout(200);
    await web.keyboard.up('Shift');
    await expect(web.locator('.jh-banner-title')).toContainText(/\(\d+%\)/, { timeout: 15_000 });

    await waitForDictionary(options);
    const seconds = round((Date.now() - start) / 1000);
    const gap = round(await web.evaluate(() => (window as unknown as { gap: number }).gap));
    results['NFR-03 nạp lần đầu'] = { giay: seconds, 'trang web khựng lâu nhất (ms)': gap };
    expect(seconds).toBeLessThan(90);
    expect(gap).toBeLessThan(500);
    await expect(web.locator('.jh-headword').first()).toHaveText('食べる');
  } finally {
    await context.close();
  }
});

test('NFR-04: gói cài dưới 15 MB, content script dưới 150 KB gzip', async () => {
  const files = (await readdir(EXTENSION_DIR, { recursive: true, withFileTypes: true })).filter((entry) => entry.isFile());
  let total = 0;
  for (const file of files) total += gzipSync(await readFile(join(file.parentPath, file.name))).length;
  const content = gzipSync(await readFile(join(EXTENSION_DIR, 'content-scripts/content.js'))).length;
  results['NFR-04 dung lượng'] = {
    'gói nén (MB)': round(total / 1024 / 1024),
    'content script gzip (KB)': round(content / 1024),
  };
  expect(total).toBeLessThan(15 * 1024 * 1024);
  expect(content).toBeLessThan(150 * 1024);
});
