import { readFile } from 'node:fs/promises';
import { expect, hoverFirstChar, openPanelTab, queueSentence, readStore, selectText, setAIConfig, test } from './fixtures.ts';

const SENTENCE = '東京へ行くつもりです。';

test.describe('Hover và Kanji offline', () => {
  test('tra được từ đã chia khi ngắt mạng, mở ngăn Kanji, Esc để đóng', async ({ web, context }) => {
    await context.setOffline(true);
    try {
      await hoverFirstChar(web, '#verb');
      const popup = web.locator('.jh-popup');
      await expect(popup.locator('.jh-headword').first()).toHaveText('食べる');
      await expect(popup.locator('.jh-reading').first()).toHaveText('たべる');
      await expect(popup.locator('.jh-chain').first()).toContainText('食べられなかった');

      await popup.getByTitle('Xem chi tiết Kanji 食').first().click();
      await expect(popup).toContainText('Chi tiết Kanji · 食');
      await expect(popup).toContainText(/thực/i);

      await web.keyboard.press('Escape');
      await expect(popup).toHaveCount(0);
    } finally {
      await context.setOffline(false);
    }
  });

  test('không hiện gì với chữ Latinh, hoặc khi trang nằm trong danh sách tắt', async ({ web, ext }) => {
    await hoverFirstChar(web, '#latin');
    await web.waitForTimeout(300);
    await expect(web.locator('.jh-popup')).toHaveCount(0);

    await ext.evaluate(() => chrome.storage.local.set({ settings: { disabledHosts: ['fixture.test'] } }));
    await web.reload();
    await web.waitForTimeout(300);
    await hoverFirstChar(web, '#verb');
    await web.waitForTimeout(300);
    await expect(web.locator('.jh-popup')).toHaveCount(0);
  });
});

test.describe('Sổ từ và CSV', () => {
  test('lưu từ ở popup, lưu trùng không nhân đôi, tìm và xuất CSV', async ({ web, ext, context, id }) => {
    for (let round = 0; round < 2; round++) {
      await hoverFirstChar(web, '#verb');
      await web.getByRole('button', { name: 'Lưu từ 食べる' }).click();
      await expect(web.getByRole('button', { name: 'Đã lưu 食べる' })).toBeVisible();
      await web.keyboard.press('Escape');
    }
    const words = await readStore(ext, 'saved_words');
    expect(words).toHaveLength(1);
    expect(words[0]).toMatchObject({ term: '食べる', url: 'http://fixture.test/bai-doc' });

    const notebook = await context.newPage();
    await notebook.goto(`chrome-extension://${id}/notebook.html`);
    await expect(notebook.getByText('食べる', { exact: true })).toBeVisible();
    await notebook.getByLabel('Tìm kiếm từ vựng').fill('khong-co-tu-nay');
    await expect(notebook.getByText(/Không tìm thấy kết quả/)).toBeVisible();

    const download = notebook.waitForEvent('download');
    await notebook.getByRole('button', { name: 'Xuất CSV cho Anki' }).click();
    const csv = await readFile(await (await download).path(), 'utf8');
    expect(csv).toMatch(/^﻿Term,Reading,Meaning,Sentence,Source,SavedAt\r\n"食べる","たべる",/);
  });

  test('xóa nhiều mục phải xác nhận', async ({ ext, context, id }) => {
    for (const term of ['一', '二', '三']) {
      await ext.evaluate(
        (value) =>
          chrome.runtime.sendMessage({ type: 'WORD_SAVE', term: value, reading: '', meaning: '', sentence: '', url: '' }),
        term,
      );
    }
    const notebook = await context.newPage();
    await notebook.goto(`chrome-extension://${id}/notebook.html`);
    await notebook.getByLabel('Chọn 一').check();
    await notebook.getByLabel('Chọn 二').check();
    await notebook.getByRole('button', { name: 'Xóa 2 mục' }).click();
    expect(await readStore(ext, 'saved_words')).toHaveLength(3);
    await notebook.getByRole('button', { name: 'Xóa ngay' }).click();
    await expect.poll(async () => (await readStore(ext, 'saved_words')).length).toBe(1);
  });
});

test.describe('Bôi đen và ngữ pháp', () => {
  test('bấm phân tích mở Side Panel thật; câu lặp lấy từ cache, không gọi AI lần hai', async ({ web, ext, ai, context, id }) => {
    await setAIConfig(ext, { provider: 'ollama', model: 'mock', baseUrl: ai.baseUrl });
    await selectText(web, '#sentence');
    await web.getByRole('button', { name: 'Phân tích ngữ pháp ↗' }).click();

    // Panel thật (không phải tab) đã nhận câu, gọi AI và ghi cache.
    await expect.poll(async () => (await readStore(ext, 'grammar_cache')).length).toBe(1);
    expect(ai.requests).toHaveLength(1);
    expect(ai.requests[0]).toContain(SENTENCE);

    const panel = await openPanelTab(context, id);
    await expect(panel.getByText('Tôi định đi Tokyo.')).toBeVisible();
    await expect(panel.getByText('Từ cache')).toBeVisible();
    await expect(panel.getByText('～つもりだ')).toBeVisible();
    expect(ai.requests).toHaveLength(1);

    // T023: đọc được ở 320px, không cuộn ngang.
    expect(await panel.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  });

  test('Modal nổi v0.3: tự sổ khi dừng chuột không cần giữ Shift, chuyển Từ / Cụm ↔ Cả câu ngay trên trang & đồng bộ cache Side Panel', async ({
    web,
    ext,
    ai,
    context,
    id,
  }) => {
    ai.reply = JSON.stringify({
      natural: 'Thứ không ăn được là món sushi.',
      literal: 'Thứ đã không thể ăn là sushi.',
      chunks: [
        { text: '食べられなかったのは', reading: 'たべられなかったのは', role: 'Chủ đề' },
        { text: '寿司です。', reading: 'すしです', role: 'Vị ngữ' },
      ],
      vocabulary: [
        {
          word: '食べられなかった',
          baseForm: '食べる',
          reading: 'たべられなかった',
          pos: 'Động từ nhóm 2 · khả năng phủ định quá khứ',
          meaning: 'đã không thể ăn được',
        },
        {
          word: '寿司',
          baseForm: '寿司',
          reading: 'すし',
          pos: 'Danh từ',
          meaning: 'món sushi',
        },
      ],
      particles: [{ particle: 'は', function: 'nêu chủ đề được nhấn mạnh' }],
      patterns: [
        {
          pattern: '～のは～だ',
          jlpt: 'N4',
          meaning: 'cái mà... chính là...',
          formation: 'Mệnh đề thể thường + のは + Danh từ + だ/です',
          explanation: 'Danh từ hóa mệnh đề trước bằng の để nhấn mạnh phần thông tin ở vị ngữ.',
          example: '大切なのは健康です。 — Điều quan trọng là sức khỏe.',
        },
      ],
      nuance: 'Câu giải thích lịch sự với đuôi です.',
    });

    await setAIConfig(ext, { provider: 'ollama', model: 'mock', baseUrl: ai.baseUrl });

    // 1. Dừng chuột tự nhiên (~300ms) KHÔNG giữ phím Shift -> Modal nổi tự mở ở tab Từ / Cụm
    const box = (await web.locator('#verb').boundingBox())!;
    await web.mouse.move(box.x + 12, box.y + box.height / 2);
    const popup = web.locator('.jh-popup');
    await expect(popup.locator('.jh-headword').first()).toHaveText('食べる');
    await expect(popup.locator('.jh-romaji').first()).toHaveText('taberu');
    await expect(popup.locator('.jh-badge-seal').first()).toContainText(/THỰC/i);
    await expect(popup.getByRole('tab', { name: 'Từ / Cụm' })).toHaveAttribute('aria-selected', 'true');

    // 2. Chuyển sang tab Cả câu ngay bên trong Modal nổi trên trang -> hiện đầy đủ Hiragana, Romaji, Dịch ngữ cảnh, Từ vựng, Chữ Hán, Ngữ pháp
    await popup.getByRole('tab', { name: 'Cả câu' }).click();
    await expect(popup.getByText('Thứ không ăn được là món sushi.')).toBeVisible();
    await expect(popup.getByText('Theo ngữ cảnh bài đọc')).toBeVisible();
    await expect(popup.getByText('たべられなかったのは すしです。')).toBeVisible();
    await expect(popup.getByText('～のは～だ')).toBeVisible();
    expect(ai.requests).toHaveLength(1);
    expect(ai.requests[0]).toContain('食べられなかったのは寿司です。');

    // 3. Bấm mở sang Side Panel -> lấy ngay từ cache không gọi AI lần hai, không tràn 320px
    await popup.getByRole('button', { name: 'Phân tích ngữ pháp ↗' }).click();
    const panel = await openPanelTab(context, id);
    await expect(panel.getByText('Từ cache')).toBeVisible();
    expect(ai.requests).toHaveLength(1);
    await panel.getByRole('button', { name: 'Xem chi tiết chữ Hán 食' }).click();
    await expect(panel.getByRole('button', { name: 'Thu gọn chi tiết chữ Hán' })).toBeVisible();
    expect(await panel.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  });

  test('ấn đúp (dblclick) vào từ Katakana mở thẳng Modal gọn (không hiện thanh Dịch nhanh), bao khung từ & kèm Chữ Hán + Ngữ pháp câu + trỏ tiếp sang từ khác mượt', async ({
    web,
  }) => {
    await web.locator('#radio').dblclick();
    await expect(web.getByRole('button', { name: 'Dịch nhanh' })).toHaveCount(0);

    const popup = web.locator('.jh-popup');
    await expect(popup.locator('.jh-headword').first()).toHaveText('ラジオ');
    await expect(web.locator('.jh-highlight-rect').first()).toBeVisible();
    await expect(popup.getByText('Chữ Hán trong câu')).toBeVisible();
    await expect(popup.getByText('Ngữ pháp trong câu')).toBeVisible();
    await expect(popup.getByRole('button', { name: 'Dịch & giải thích Cả câu →' })).toBeVisible();

    // Sau khi click đúp, trỏ chuột tự nhiên sang động từ #verb vẫn bao khung & cập nhật Modal mượt mà
    const verbBox = (await web.locator('#verb').boundingBox())!;
    await web.mouse.move(verbBox.x + 12, verbBox.y + verbBox.height / 2);
    await expect(popup.locator('.jh-headword').first()).toHaveText('食べる');
  });

  test('đoạn trên 500 ký tự báo TEXT_TOO_LONG, không có nút phân tích', async ({ web }) => {
    await selectText(web, '#long');
    await expect(web.getByText(/Quá giới hạn 500 ký tự/)).toBeVisible();
    await expect(web.getByRole('button', { name: 'Phân tích ngữ pháp ↗' })).toHaveCount(0);
  });

  test('thiếu key, hết hạn mức và hủy đều có thông báo', async ({ ext, ai, context, id }) => {
    await queueSentence(ext, SENTENCE);
    const panel = await openPanelTab(context, id);
    await expect(panel.getByText('Chưa cấu hình khóa API')).toBeVisible();

    ai.status = 429;
    await setAIConfig(ext, { provider: 'ollama', model: 'mock', baseUrl: ai.baseUrl });
    await panel.getByRole('button', { name: 'Thử lại' }).click();
    await expect(panel.getByText(/tạm hết hạn mức \(429\)/)).toBeVisible();

    ai.reply = null;
    await panel.getByRole('button', { name: 'Thử lại' }).click();
    await panel.getByRole('button', { name: 'Hủy yêu cầu' }).click();
    await expect(panel.getByText('Đã hủy yêu cầu phân tích')).toBeVisible();
  });

  test('Gemini: hỏi xác nhận trước lần gửi đầu, key chỉ đi trong header', async ({ ext, context, id }) => {
    const sent: { url: string; key: string | undefined }[] = [];
    await context.route('https://generativelanguage.googleapis.com/**', async (route) => {
      sent.push({ url: route.request().url(), key: route.request().headers()['x-goog-api-key'] });
      await route.fulfill({
        json: { candidates: [{ finishReason: 'STOP', content: { parts: [{ text: 'không phải JSON' }] } }] },
      });
    });
    await setAIConfig(ext, { provider: 'gemini', model: 'gemini-2.5-flash', apiKey: 'test-key' });
    const panel = await openPanelTab(context, id);
    await queueSentence(ext, SENTENCE);
    await expect(panel.getByText('Xác nhận gửi dữ liệu lần đầu')).toBeVisible();
    expect(sent).toHaveLength(0);

    await panel.getByRole('button', { name: 'Đồng ý & Tiếp tục' }).click();
    // JSON sai: thử lại đúng một lần rồi hiện văn bản thô (FR-18).
    await expect(panel.getByText('không phải JSON')).toBeVisible();
    expect(sent).toHaveLength(2);
    for (const { url, key } of sent) {
      expect(key).toBe('test-key');
      expect(url).not.toContain('test-key');
    }
  });
});

test.describe('v0.2.0 Store-Ready', () => {
  test('Toolbar Popup: hiện trạng thái, trang nội bộ khóa công tắc theo tên miền, tắt toàn cục ghi vào settings', async ({ ext, context, id }) => {
    const popup = await context.newPage();
    await popup.setViewportSize({ width: 320, height: 600 });
    await popup.goto(`chrome-extension://${id}/popup.html`);
    await expect(popup.getByRole('heading', { name: 'JAHOVER' })).toBeVisible();
    await expect(popup.getByText(/Từ điển: Sẵn sàng/)).toBeVisible();
    await expect(popup.getByText('Không chạy trên trang nội bộ của trình duyệt')).toBeVisible();
    await expect(popup.getByRole('switch', { name: 'Bật hoặc tắt tra từ cho trang này' })).toBeDisabled();

    await popup.getByRole('switch', { name: 'Bật hoặc tắt tra từ toàn cục' }).click();
    await expect
      .poll(() => ext.evaluate(async () => ((await chrome.storage.local.get('settings')).settings as { enabled?: boolean } | undefined)?.enabled))
      .toBe(false);
    expect(await popup.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  });

  test('Lịch sử Side Panel: mở lại câu từ cache không gọi AI, xóa từng mục', async ({ web, ext, ai, context, id }) => {
    await setAIConfig(ext, { provider: 'ollama', model: 'mock', baseUrl: ai.baseUrl });
    await selectText(web, '#sentence');
    await web.getByRole('button', { name: 'Phân tích ngữ pháp ↗' }).click();
    await expect.poll(async () => (await readStore(ext, 'grammar_cache')).length).toBe(1);

    const panel = await openPanelTab(context, id);
    await panel.getByRole('button', { name: 'Lịch sử (1 câu)' }).click();
    await expect(panel.getByText('Lịch sử câu đã phân tích')).toBeVisible();
    await panel.getByRole('button', { name: /Tôi định đi Tokyo/ }).click();
    await expect(panel.getByText('Từ cache')).toBeVisible();
    expect(ai.requests).toHaveLength(1);

    await panel.getByRole('button', { name: /^Lịch sử/ }).click();
    await panel.getByRole('button', { name: /^Xóa câu/ }).click();
    await expect(panel.getByText('Chưa có câu nào')).toBeVisible();
    await expect.poll(async () => (await readStore(ext, 'grammar_cache')).length).toBe(0);
  });

  test('Sổ từ: URL lưu không dính ?query, sao lưu JSON rồi nhập lại khôi phục từ đã xóa', async ({ ext, context, id }) => {
    await ext.evaluate(() =>
      chrome.runtime.sendMessage({
        type: 'WORD_SAVE',
        term: '本',
        reading: 'ほん',
        meaning: 'sách',
        sentence: '',
        url: 'https://example.com/doc?token=bi-mat#phan',
      }),
    );
    await expect.poll(async () => (await readStore(ext, 'saved_words')).length).toBe(1);
    expect((await readStore(ext, 'saved_words'))[0]).toMatchObject({ url: 'https://example.com/doc' });

    const notebook = await context.newPage();
    await notebook.goto(`chrome-extension://${id}/notebook.html`);
    const download = notebook.waitForEvent('download');
    await notebook.getByRole('button', { name: 'Sao lưu JSON', exact: true }).click();
    const file = await (await download).path();
    const json = await readFile(file, 'utf8');
    expect(json).toContain('"app": "jahover"');
    expect(json).not.toContain('token');

    await ext.evaluate(
      () =>
        new Promise<void>((resolve) => {
          const open = indexedDB.open('jahover');
          open.onsuccess = () => {
            const tx = open.result.transaction('saved_words', 'readwrite');
            tx.objectStore('saved_words').clear();
            tx.oncomplete = () => resolve();
          };
        }),
    );
    await expect.poll(async () => (await readStore(ext, 'saved_words')).length).toBe(0);

    await notebook.getByLabel('Chọn tệp sao lưu JSON').setInputFiles(file);
    await expect(notebook.getByRole('status').filter({ hasText: 'Đã nhập 1 từ mới' })).toBeVisible();
    await expect.poll(async () => (await readStore(ext, 'saved_words')).length).toBe(1);

    await notebook.getByLabel('Chọn tệp sao lưu JSON').setInputFiles({ name: 'sai.json', mimeType: 'application/json', buffer: Buffer.from('{"app":"khac"}') });
    await expect(notebook.getByText('Đây không phải tệp sao lưu của JAHOVER.')).toBeVisible();
  });
});
