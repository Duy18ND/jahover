import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { fileURLToPath } from 'node:url';
import { test as base, chromium, expect, type BrowserContext, type Page } from '@playwright/test';

export { expect };

export const EXTENSION_DIR = fileURLToPath(new URL('../.output/chrome-mv3', import.meta.url));
export const PAGE_URL = 'http://fixture.test/bai-doc';

const PAGE_HTML = `<!doctype html><html lang="ja"><meta charset="utf-8"><title>Trang thử</title>
<body style="margin:0;padding:24px;font:24px/2 serif">
<p><span id="verb">食べられなかった</span>のは寿司です。</p>
<p id="sentence">東京へ行くつもりです。</p>
<p id="nhk">アムと<span id="radio">ラジオ</span>日本は、海外にお住まいの方々にニュースをお届けします。</p>
<p id="latin">No Japanese here.</p>
<button id="page-button">Nút của trang</button>
<p id="long">${'日本語'.repeat(200)}</p>
</body></html>`;

export async function launchExtension(): Promise<BrowserContext> {
  const context = await chromium.launchPersistentContext('', {
    channel: 'chromium',
    headless: true,
    viewport: { width: 1280, height: 800 },
    args: [
      `--disable-extensions-except=${EXTENSION_DIR}`,
      `--load-extension=${EXTENSION_DIR}`,
      // Side Panel thật không đi qua context.route: chặn DNS để test không bao giờ chạm mạng ngoài.
      '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost',
    ],
  });
  await context.route('http://fixture.test/**', (route) =>
    route.fulfill({ contentType: 'text/html; charset=utf-8', body: PAGE_HTML }),
  );
  return context;
}

export async function extensionId(context: BrowserContext): Promise<string> {
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
  return new URL(worker.url()).host;
}

/** Chờ nạp xong từ điển; `page` là một trang của extension. */
export async function waitForDictionary(page: Page): Promise<void> {
  await expect
    .poll(
      () =>
        page.evaluate(async () => {
          const { dictionaryStatus } = await chrome.storage.local.get('dictionaryStatus');
          return (dictionaryStatus as { state?: string } | undefined)?.state;
        }),
      { timeout: 90_000, intervals: [250] },
    )
    .toBe('ready');
}

const GRAMMAR_REPLY = {
  natural: 'Tôi định đi Tokyo.',
  literal: '(Tôi) có ý định đi đến Tokyo.',
  chunks: [
    { text: '東京へ', reading: 'とうきょうへ', role: 'Bổ ngữ' },
    { text: '行くつもりです。', reading: 'いくつもりです', role: 'Vị ngữ' },
  ],
  particles: [{ particle: 'へ', function: 'chỉ hướng di chuyển' }],
  patterns: [{ pattern: '～つもりだ', jlpt: 'N4', meaning: 'định làm gì', explanation: 'Động từ nguyên dạng + つもりだ.' }],
  nuance: 'Câu lịch sự.',
};

/** Máy chủ giả theo giao thức của Ollama, ghi lại mọi lần bị gọi. */
export interface MockAI {
  baseUrl: string;
  requests: string[];
  /** Nội dung model trả về; `null` là treo, không trả lời. */
  reply: string | null;
  status: number;
}

interface Shared {
  context: BrowserContext;
  id: string;
  /** Trang Cài đặt luôn mở, dùng để đọc ghi dữ liệu của extension. */
  ext: Page;
}

export const test = base.extend<{ id: string; ext: Page; web: Page; ai: MockAI; clean: void }, { shared: Shared }>({
  shared: [
    async ({}, use) => {
      const context = await launchExtension();
      const id = await extensionId(context);
      const ext = await context.newPage();
      await ext.goto(`chrome-extension://${id}/options.html`);
      await waitForDictionary(ext);
      await use({ context, id, ext });
      await context.close();
    },
    { scope: 'worker', timeout: 120_000 },
  ],
  context: async ({ shared }, use) => use(shared.context),
  id: async ({ shared }, use) => use(shared.id),
  ext: async ({ shared }, use) => use(shared.ext),

  clean: [
    async ({ ext, context }, use) => {
      await ext.evaluate(async () => {
        await chrome.storage.local.remove(['aiConfig', 'settings']);
        await chrome.storage.session.clear();
        await new Promise<void>((resolve, reject) => {
          const open = indexedDB.open('jahover');
          open.onerror = () => reject(open.error);
          open.onsuccess = () => {
            const tx = open.result.transaction(['saved_words', 'grammar_cache'], 'readwrite');
            tx.objectStore('saved_words').clear();
            tx.objectStore('grammar_cache').clear();
            tx.oncomplete = () => {
              open.result.close();
              resolve();
            };
          };
        });
      });
      await use();
      for (const page of context.pages()) if (page !== ext) await page.close();
    },
    { auto: true },
  ],

  web: async ({ context }, use) => {
    const page = await context.newPage();
    await page.goto(PAGE_URL);
    await use(page);
  },

  ai: async ({}, use) => {
    const mock: MockAI = { baseUrl: '', requests: [], reply: JSON.stringify(GRAMMAR_REPLY), status: 200 };
    const server = createServer((request, response) => {
      response.setHeader('access-control-allow-origin', '*');
      response.setHeader('access-control-allow-headers', '*');
      if (request.method === 'OPTIONS') return void response.writeHead(204).end();
      let body = '';
      request.on('data', (part) => (body += part));
      request.on('end', () => {
        mock.requests.push(body);
        if (mock.reply === null) return;
        response.writeHead(mock.status, { 'content-type': 'application/json' });
        response.end(JSON.stringify({ model: 'mock', choices: [{ finish_reason: 'stop', message: { content: mock.reply } }] }));
      });
    });
    await new Promise<void>((resolve) => server.listen(0, 'localhost', resolve));
    mock.baseUrl = `http://localhost:${(server.address() as AddressInfo).port}/v1`;
    await use(mock);
    server.closeAllConnections();
    server.close();
  },
});

/** Giữ Shift rồi trỏ vào ký tự đầu của phần tử. */
export async function hoverFirstChar(page: Page, selector: string): Promise<void> {
  const box = (await page.locator(selector).boundingBox())!;
  await page.mouse.move(5, 5);
  await page.keyboard.down('Shift');
  await page.mouse.move(box.x + 10, box.y + box.height / 2);
  // Chờ khung hình mà trigger dùng để quét, rồi mới nhả phím.
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  await page.keyboard.up('Shift');
}

/** Bôi đen cả phần tử bằng chuột thật (bấm ba lần). */
export async function selectText(page: Page, selector: string): Promise<void> {
  await page.locator(selector).click({ clickCount: 3 });
}

export async function setAIConfig(ext: Page, config: Record<string, unknown>): Promise<void> {
  await ext.evaluate((aiConfig) => chrome.storage.local.set({ aiConfig }), config);
}

/** Mở Side Panel trong một tab: cùng trang, cùng cửa sổ nên nhận cùng hàng chờ với panel thật. */
export async function openPanelTab(context: BrowserContext, id: string): Promise<Page> {
  const panel = await context.newPage();
  await panel.setViewportSize({ width: 320, height: 800 });
  await panel.goto(`chrome-extension://${id}/sidepanel.html`);
  return panel;
}

/** Đặt một câu vào hàng chờ như background làm sau GRAMMAR_OPEN. */
export async function queueSentence(ext: Page, sentence: string): Promise<void> {
  await ext.evaluate(async (text) => {
    const { id } = await chrome.windows.getCurrent();
    const request = { requestId: crypto.randomUUID(), sentence: text, windowId: id, createdAt: Date.now() };
    await chrome.storage.session.set({ [`grammarRequest:${id}`]: request });
  }, sentence);
}

export async function readStore(ext: Page, store: 'saved_words' | 'grammar_cache'): Promise<Record<string, unknown>[]> {
  return ext.evaluate(
    (name) =>
      new Promise<Record<string, unknown>[]>((resolve) => {
        const open = indexedDB.open('jahover');
        open.onsuccess = () => {
          const all = open.result.transaction(name).objectStore(name).getAll();
          all.onsuccess = () => {
            open.result.close();
            resolve(all.result);
          };
        };
      }),
    store,
  );
}
