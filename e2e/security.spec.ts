import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { EXTENSION_DIR, expect, hoverFirstChar, openPanelTab, queueSentence, readStore, setAIConfig, test } from './fixtures.ts';

/** Chạy mã trong thế giới cô lập của content script, như khi renderer của trang bị chiếm. */
async function contentScriptEval(page: Page, id: string, expression: string): Promise<string> {
  const cdp = await page.context().newCDPSession(page);
  const worlds: { id: number; origin: string }[] = [];
  cdp.on('Runtime.executionContextCreated', ({ context }) => worlds.push(context));
  await cdp.send('Runtime.enable');
  await expect.poll(() => worlds.some((world) => world.origin.includes(id))).toBe(true);
  const { result, exceptionDetails } = await cdp.send('Runtime.evaluate', {
    contextId: worlds.find((world) => world.origin.includes(id))!.id,
    expression,
    awaitPromise: true,
    returnByValue: true,
  });
  return String(exceptionDetails?.exception?.description ?? result.value);
}

test('content script không đọc được key, kể cả qua sự kiện onChanged', async ({ web, ext, id }) => {
  await setAIConfig(ext, { provider: 'gemini', model: 'm', apiKey: 'KEY-BI-MAT' });
  for (const area of ['local', 'session']) {
    expect(await contentScriptEval(web, id, `chrome.storage.${area}.get(null).then(JSON.stringify)`)).toContain('not allowed');
  }

  const heard = contentScriptEval(
    web,
    id,
    `new Promise((resolve) => {
      chrome.storage.onChanged.addListener((changes) => resolve(JSON.stringify(changes)));
      setTimeout(() => resolve('im lặng'), 1500);
    })`,
  );
  await web.waitForTimeout(500);
  await setAIConfig(ext, { provider: 'gemini', model: 'm', apiKey: 'KEY-BI-MAT-2' });
  expect(await heard).toBe('im lặng');

  const settings = await contentScriptEval(
    web,
    id,
    `chrome.runtime.sendMessage({ type: 'SETTINGS_GET', host: 'x' }).then(JSON.stringify)`,
  );
  expect(settings).toContain('"success":true');
  expect(settings).not.toContain('KEY-BI-MAT');
});

test('script của trang không tự lưu từ hay tự gửi câu tới AI được', async ({ web, ext }) => {
  await hoverFirstChar(web, '#verb');
  await expect(web.getByRole('button', { name: 'Lưu từ 食べる' })).toBeVisible();
  await web.evaluate(() => {
    const root = document.querySelector('[data-jahover-root]')!.shadowRoot!;
    root.querySelector<HTMLButtonElement>('button[aria-label^="Lưu từ"]')!.click();
  });
  await web.waitForTimeout(400);
  expect(await readStore(ext, 'saved_words')).toHaveLength(0);

  // Trang mượn cú bấm thật của người dùng để tự bôi đen rồi tự bấm nút phân tích.
  await web.evaluate(() => {
    const state = window as unknown as { tried: boolean };
    document.getElementById('page-button')!.onclick = async () => {
      getSelection()!.selectAllChildren(document.getElementById('sentence')!);
      document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, composed: true }));
      await new Promise((resolve) => setTimeout(resolve, 200));
      document.querySelector('[data-jahover-root]')!.shadowRoot!.querySelector<HTMLButtonElement>('.jh-btn-primary')?.click();
      state.tried = true;
    };
  });
  await web.locator('#page-button').click();
  await web.waitForFunction(() => (window as unknown as { tried: boolean }).tried);
  await web.waitForTimeout(500);
  expect(await ext.evaluate(() => chrome.storage.session.get(null))).toEqual({});
});

test('đổi nhà cung cấp trong Cài đặt không mang key cũ theo', async ({ ext, context, id }) => {
  await setAIConfig(ext, { provider: 'gemini', model: 'gemini-2.5-flash', apiKey: 'KEY-GEMINI' });
  const options = await context.newPage();
  await options.goto(`chrome-extension://${id}/options.html#ai`);
  const key = options.getByLabel(/^API Key/);
  await expect(key).toHaveValue('KEY-GEMINI');
  await options.getByLabel('Nhà cung cấp AI').selectOption('groq');
  await expect(key).toHaveValue('');
  await options.getByLabel('Nhà cung cấp AI').selectOption('gemini');
  await expect(key).toHaveValue('KEY-GEMINI');
});

test('đầu ra AI chứa HTML chỉ hiện dạng chữ', async ({ ext, ai, context, id }) => {
  ai.reply = '<img src=x onerror="window.pwned=1"><a href="javascript:alert(1)">bấm</a>';
  await setAIConfig(ext, { provider: 'ollama', model: 'mock', baseUrl: ai.baseUrl });
  const panel = await openPanelTab(context, id);
  await queueSentence(ext, '東京へ行く。');
  await expect(panel.getByText('<img src=x')).toBeVisible();
  expect(await panel.locator('main img, main a').count()).toBe(0);
  expect(await panel.evaluate(() => 'pwned' in window)).toBe(false);
});

test('gói build: quyền tối thiểu, không lộ tài nguyên, content script không chứa mã gọi AI', async () => {
  const manifest = JSON.parse(await readFile(join(EXTENSION_DIR, 'manifest.json'), 'utf8'));
  expect([...manifest.permissions].sort()).toEqual(['activeTab', 'sidePanel', 'storage', 'unlimitedStorage']);
  expect(manifest.permissions).not.toContain('tabs');
  expect(manifest.host_permissions).toEqual(['https://generativelanguage.googleapis.com/*']);
  expect(manifest.optional_host_permissions).toEqual(
    expect.arrayContaining(['http://localhost:11434/*', 'http://127.0.0.1:11434/*']),
  );
  expect(manifest.action?.default_popup).toBe('popup.html');
  expect(manifest.web_accessible_resources).toBeUndefined();
  expect(manifest.externally_connectable).toBeUndefined();
  const content = await readFile(join(EXTENSION_DIR, 'content-scripts/content.js'), 'utf8');
  expect(content).not.toMatch(/aiConfig|x-goog-api-key|api\.groq\.com|generativelanguage/);
});
