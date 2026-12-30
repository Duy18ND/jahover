import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DEFAULT_AI_CONFIG, normalizeAIConfig } from '../../core/aiConfig.ts';
import { DEFAULT_SETTINGS } from '../../core/settings.ts';
import { OptionsView, ollamaCorsCommand, type OptionsViewProps } from './OptionsView.tsx';

function renderOptions(overrides: Partial<OptionsViewProps> = {}): string {
  const props: OptionsViewProps = {
    activeTab: 'activation',
    settings: DEFAULT_SETTINGS,
    aiDraft: DEFAULT_AI_CONFIG,
    savedAiConfig: DEFAULT_AI_CONFIG,
    aiErrors: {},
    aiDirty: false,
    aiSavedNotice: null,
    permissionNotice: null,
    showApiKey: false,
    copiedOllamaCmd: false,
    connection: { kind: 'idle' },
    domainInput: '',
    domainError: null,
    hasJaVoice: true,
    dictionaryStatus: { state: 'ready', version: 'v2026.12' },
    stats: {
      dictVersion: 'v2026.12',
      termsCount: 219524,
      kanjiCount: 13108,
      cacheCount: 12,
      savedWordsCount: 5,
    },
    dataNotice: null,
    pendingConfirm: null,
    notebookUrl: 'chrome-extension://test/notebook.html',
    extensionId: 'abcdefgh',
    isWindows: true,
    onSelectTab: () => {},
    onToggleEnabled: () => {},
    onChangeModifier: () => {},
    onChangeTheme: () => {},
    onChangeDomainInput: () => {},
    onAddDomain: () => {},
    onRemoveDomain: () => {},
    onChangeProvider: () => {},
    onChangeModel: () => {},
    onChangeApiKey: () => {},
    onChangeBaseUrl: () => {},
    onToggleShowApiKey: () => {},
    onCopyOllamaCommand: () => {},
    onSaveAI: () => {},
    onTestConnection: () => {},
    onResetPrivacyConsent: () => {},
    onResumeDictionary: () => {},
    onRequestConfirm: () => {},
    onCancelConfirm: () => {},
    onConfirmAction: () => {},
    ...overrides,
  };
  return renderToStaticMarkup(createElement(OptionsView, props));
}

describe('cô lập bảo mật API key (FR-23, NFR-06)', () => {
  it('entrypoints/content không tham chiếu aiConfig hay apiKey', () => {
    const contentDir = join(process.cwd(), 'entrypoints', 'content');
    const files = readdirSync(contentDir).filter((file) => /\.(ts|tsx)$/.test(file) && !file.endsWith('.test.ts'));
    expect(files.length).toBeGreaterThan(0);

    for (const file of files) {
      const source = readFileSync(join(contentDir, file), 'utf8');
      expect(source, `content/${file} không được đọc aiConfig`).not.toMatch(/aiConfig|AI_CONFIG_STORAGE_KEY/);
      expect(source, `content/${file} không được chứa apiKey`).not.toMatch(/\bapiKey\b/);
    }
  });

  it('background.ts khóa storage.local ở mức TRUSTED_CONTEXTS', () => {
    const bgSource = readFileSync(join(process.cwd(), 'entrypoints', 'background.ts'), 'utf8');
    expect(bgSource).toContain("accessLevel: 'TRUSTED_CONTEXTS'");
  });
});

describe('OptionsView', () => {
  it('tab Kích hoạt hiển thị công tắc, phím giữ, theme, cảnh báo thiếu giọng Nhật và lỗi tên miền', () => {
    const html = renderOptions({
      activeTab: 'activation',
      hasJaVoice: false,
      domainError: 'Tên miền không hợp lệ.',
      settings: {
        enabled: true,
        modifier: 'alt',
        theme: 'dark',
        disabledHosts: ['nhk.or.jp'],
      },
    });

    expect(html).toContain('role="switch"');
    expect(html).toContain('aria-checked="true"');
    expect(html).toContain('Chưa có giọng đọc tiếng Nhật (ja-JP)');
    expect(html).toContain('aria-invalid="true"');
    expect(html).toContain('Tên miền không hợp lệ.');
    expect(html).toContain('nhk.or.jp');
    expect(html).toContain('aria-label="Gỡ tên miền nhk.or.jp"');
  });

  it('tab Nguồn AI (Gemini) ẩn API key mặc định, hiện thông báo TRUSTED_CONTEXTS và kết quả kiểm tra', () => {
    const acceptedCfg = normalizeAIConfig({
      provider: 'gemini',
      model: 'gemini-2.5-flash',
      apiKey: 'AIzaSy-secret',
      privacyAcceptedProviders: ['gemini'],
    });
    const hiddenHtml = renderOptions({
      activeTab: 'ai',
      aiDraft: acceptedCfg,
      savedAiConfig: acceptedCfg,
      showApiKey: false,
      connection: { kind: 'done', result: { ok: true, model: 'gemini-2.5-flash', latencyMs: 240 } },
    });

    expect(hiddenHtml).toContain('type="password"');
    expect(hiddenHtml).toContain('TRUSTED_CONTEXTS');
    expect(hiddenHtml).toContain('Kết nối thành công');
    expect(hiddenHtml).toContain('240 ms');
    expect(hiddenHtml).toContain('Đặt lại xác nhận');

    const shownHtml = renderOptions({
      activeTab: 'ai',
      aiDraft: acceptedCfg,
      savedAiConfig: acceptedCfg,
      showApiKey: true,
    });
    expect(shownHtml).toContain('type="text"');
    expect(shownHtml).toContain('Gemini Flash-Lite');

    const fallbackHtml = renderOptions({
      activeTab: 'ai',
      aiDraft: acceptedCfg,
      savedAiConfig: acceptedCfg,
      onDiscoverModels: () => {},
      onApplyModelAndSave: () => {},
      discovery: { kind: 'done', result: { ok: true, models: ['gemini-flash-lite-latest', 'gemini-3-flash-preview'] } },
      connection: {
        kind: 'done',
        result: {
          ok: true,
          model: 'gemini-3-flash-preview',
          latencyMs: 310,
          usedFallback: true,
          requestedModel: 'gemini-2.5-flash',
        },
      },
    });
    expect(fallbackHtml).toContain('Quét model khả dụng');
    expect(fallbackHtml).toContain('Tìm thấy 2 model khả dụng');
    expect(fallbackHtml).toContain('tự chuyển sang model dự phòng');
    expect(fallbackHtml).toContain('Đặt gemini-3-flash-preview làm model chính');
  });

  it('tab Nguồn AI (Groq) hiện ghi chú xin quyền host tùy chọn; Ollama hiện lệnh OLLAMA_ORIGINS', () => {
    const groqHtml = renderOptions({
      activeTab: 'ai',
      aiDraft: normalizeAIConfig({ provider: 'groq' }),
    });
    expect(groqHtml).toContain('https://api.groq.com/*');

    const ollamaHtml = renderOptions({
      activeTab: 'ai',
      aiDraft: normalizeAIConfig({ provider: 'ollama' }),
    });
    expect(ollamaHtml).toContain('Địa chỉ Endpoint Ollama');
    expect(ollamaHtml).toContain('setx OLLAMA_ORIGINS &quot;chrome-extension://abcdefgh&quot;');
    expect(ollamaHtml).not.toContain('chrome-extension://*');
    expect(ollamaCorsCommand('abcdefgh', false)).toBe('OLLAMA_ORIGINS="chrome-extension://abcdefgh" ollama serve');
    expect(ollamaHtml).not.toContain('id="inp-apikey"');
  });

  it('tab Dữ liệu hiển thị 3 thao tác xóa tách biệt (FR-25) và hộp thoại xác nhận', () => {
    const html = renderOptions({
      activeTab: 'data',
      savedAiConfig: normalizeAIConfig({ provider: 'gemini', apiKey: 'k' }),
      pendingConfirm: 'clear-words',
    });

    expect(html).toContain('Xóa cache ngữ pháp');
    expect(html).toContain('Xóa toàn bộ sổ từ');
    expect(html).toContain('Xóa API key');
    expect(html).toContain('Xóa toàn bộ sổ từ đã lưu?');
    expect(html).toContain('12/500 mục');
  });

  it('tab Nguồn & Giấy phép hiển thị đủ ghi công EDRDG, nhãn dịch máy, JLPT tham khảo và 0 telemetry (FR-03)', () => {
    const html = renderOptions({ activeTab: 'about' });
    expect(html).toContain('Nguồn dữ liệu, Giấy phép &amp; Quyền riêng tư');
    expect(html).toContain('EDRDG');
    expect(html).toContain('JMdict');
    expect(html).toContain('KANJIDIC2');
    expect(html).toContain('KRADFILE');
    expect(html).toContain('CC BY-SA 4.0');
    expect(html).toContain('edrdg.org/edrdg/licence.html');
    expect(html).toContain('dịch máy');
    expect(html).toContain('tham khảo');
    expect(html).toContain('không gắn nhãn JLPT vào từ điển offline');
    expect(html).toContain('0 telemetry');
  });
});
