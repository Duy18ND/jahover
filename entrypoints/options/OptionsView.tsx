import { useEffect, useRef } from 'react';
import {
  DEFAULT_AI_MODELS,
  OPTIONAL_PROVIDER_ORIGINS,
  PROVIDER_LABELS,
  RECOMMENDED_MODELS,
  type AIConfig,
  type AIConfigValidationErrors,
  type ConnectionTestResult,
  type DiscoverModelsResult,
} from '../../core/aiConfig.ts';
import type { DictionaryStatus } from '../../core/db/import.ts';
import { MAX_CACHE_ENTRIES } from '../../core/grammar/cache.ts';
import { DEFAULT_BASE_URLS } from '../../core/providers/openaiCompat.ts';
import type { ProviderId } from '../../core/providers/types.ts';
import type { Modifier, Settings, ThemePreference } from '../../core/settings.ts';

export type OptionsTab = 'activation' | 'ai' | 'data' | 'about';
export type ConfirmActionKind = 'clear-cache' | 'clear-words' | 'clear-key';

export type ConnectionUiState =
  | { kind: 'idle' }
  | { kind: 'testing' }
  | { kind: 'done'; result: ConnectionTestResult };

export type ModelDiscoveryUiState =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'done'; result: DiscoverModelsResult };

export interface StorageStats {
  dictVersion: string | null;
  termsCount: number;
  kanjiCount: number;
  cacheCount: number;
  savedWordsCount: number;
}

export interface OptionsViewProps {
  activeTab: OptionsTab;
  settings: Settings;
  aiDraft: AIConfig;
  savedAiConfig: AIConfig;
  aiErrors: AIConfigValidationErrors;
  aiDirty: boolean;
  aiSavedNotice: string | null;
  permissionNotice: string | null;
  showApiKey: boolean;
  copiedOllamaCmd: boolean;
  connection: ConnectionUiState;
  discovery?: ModelDiscoveryUiState;
  domainInput: string;
  domainError: string | null;
  hasJaVoice: boolean;
  dictionaryStatus: DictionaryStatus | null;
  stats: StorageStats;
  dataNotice: string | null;
  pendingConfirm: ConfirmActionKind | null;
  notebookUrl: string;
  extensionId: string;
  isWindows: boolean;
  onSelectTab: (tab: OptionsTab) => void;
  onToggleEnabled: () => void;
  onChangeModifier: (modifier: Modifier) => void;
  onChangeTheme: (theme: ThemePreference) => void;
  onChangeDomainInput: (value: string) => void;
  onAddDomain: () => void;
  onRemoveDomain: (domain: string) => void;
  onChangeProvider: (provider: ProviderId) => void;
  onChangeModel: (model: string) => void;
  onChangeApiKey: (apiKey: string) => void;
  onChangeBaseUrl: (baseUrl: string) => void;
  onToggleShowApiKey: () => void;
  onCopyOllamaCommand: () => void;
  onSaveAI: () => void;
  onTestConnection: () => void;
  onDiscoverModels?: () => void;
  onApplyModelAndSave?: (model: string) => void;
  onResetPrivacyConsent: () => void;
  onResumeDictionary: () => void;
  onRequestConfirm: (action: ConfirmActionKind) => void;
  onCancelConfirm: () => void;
  onConfirmAction: () => void;
}

/**
 * Chỉ cho đúng extension này gọi Ollama; `*` sẽ mở cho mọi extension khác.
 * Windows chạy Ollama như app nền nên phải đặt biến môi trường bền bằng `setx` (cmd và PowerShell đều được).
 */
export function ollamaCorsCommand(extensionId: string, windows: boolean): string {
  const origin = `chrome-extension://${extensionId}`;
  return windows ? `setx OLLAMA_ORIGINS "${origin}"` : `OLLAMA_ORIGINS="${origin}" ollama serve`;
}

const TABS: { id: OptionsTab; label: string }[] = [
  { id: 'activation', label: 'Kích hoạt & Hiển thị' },
  { id: 'ai', label: 'Nguồn AI & Dịch' },
  { id: 'data', label: 'Dữ liệu & Từ điển' },
  { id: 'about', label: 'Nguồn & Giấy phép' },
];

const focusRing =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--border-focus)]';
const btnBase = `inline-flex items-center justify-center gap-1.5 rounded-md text-[13px] font-medium transition-colors active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 ${focusRing}`;
const btnPrimary = `${btnBase} h-9 px-3.5 bg-accent text-accent-fg hover:bg-accent-hover`;
const btnSecondary = `${btnBase} h-9 px-3 border border-line-default bg-surface-1 text-ink-primary hover:bg-surface-2`;
const btnSecondarySm = `${btnBase} h-7 px-2.5 text-xs border border-line-default bg-surface-1 text-ink-primary hover:bg-surface-2`;
const btnDanger = `${btnBase} h-9 px-3.5 border border-[var(--status-danger-border)] bg-[var(--status-danger-bg)] text-[var(--status-danger-fg)]`;
const btnDangerSm = `${btnBase} h-7 px-2.5 text-xs border border-[var(--status-danger-border)] bg-[var(--status-danger-bg)] text-[var(--status-danger-fg)]`;
const btnGhostSm = `${btnBase} h-7 px-2.5 text-xs text-ink-secondary hover:bg-surface-2 hover:text-ink-primary`;

const inputBase = `h-9 w-full rounded-md border border-line-default bg-surface-1 px-2.5 text-[13px] text-ink-primary placeholder:text-ink-muted aria-[invalid=true]:border-[var(--status-danger-fg)] ${focusRing}`;

const formatCount = (value: number) => value.toLocaleString('vi-VN');

function confirmCopy(
  action: ConfirmActionKind,
  stats: StorageStats,
): { title: string; body: string; cta: string } {
  switch (action) {
    case 'clear-cache':
      return {
        title: 'Xóa cache phân tích ngữ pháp?',
        body: `${formatCount(stats.cacheCount)} câu đã lưu tạm sẽ bị xóa. Sổ từ vựng và từ điển offline không bị ảnh hưởng.`,
        cta: 'Xóa cache',
      };
    case 'clear-words':
      return {
        title: 'Xóa toàn bộ sổ từ đã lưu?',
        body: `Hành động này xóa vĩnh viễn ${formatCount(stats.savedWordsCount)} từ trong sổ từ trên máy. Hãy xuất CSV cho Anki trước nếu cần giữ bản sao.`,
        cta: 'Xóa sổ từ',
      };
    case 'clear-key':
      return {
        title: 'Xóa khóa API đã lưu?',
        body: 'Khóa API sẽ bị gỡ ngay khỏi bộ nhớ cục bộ. Tính năng phân tích ngữ pháp qua AI đám mây sẽ dừng cho đến khi bạn nhập khóa mới hoặc chuyển sang Ollama.',
        cta: 'Xóa API key',
      };
  }
}

export function OptionsView(props: OptionsViewProps) {
  const {
    activeTab,
    settings,
    aiDraft,
    savedAiConfig,
    aiErrors,
    aiDirty,
    aiSavedNotice,
    permissionNotice,
    showApiKey,
    copiedOllamaCmd,
    connection,
    domainInput,
    domainError,
    hasJaVoice,
    dictionaryStatus,
    stats,
    dataNotice,
    pendingConfirm,
    notebookUrl,
    extensionId,
    isWindows,
  } = props;

  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (pendingConfirm && !dialog.open) dialog.showModal();
    if (!pendingConfirm && dialog.open) dialog.close();
  }, [pendingConfirm]);

  const isOllama = aiDraft.provider === 'ollama';
  const optionalOrigin = OPTIONAL_PROVIDER_ORIGINS[aiDraft.provider];
  const hasSavedApiKey = Boolean(savedAiConfig.apiKey?.trim());
  const confirmInfo = pendingConfirm ? confirmCopy(pendingConfirm, stats) : null;

  return (
    <div className="min-h-screen bg-canvas font-sans text-ink-primary">
      <div className="mx-auto max-w-[760px] px-4 py-6 sm:px-6 md:py-8">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line-subtle pb-4">
          <div>
            <h1 className="m-0 text-[22px] font-bold tracking-[-0.02em] text-ink-primary">
              Cài đặt JAHOVER
            </h1>
            <p className="mt-1 mb-0 text-[13px] text-ink-secondary">
              Cấu hình phím tra từ, nguồn AI phân tích ngữ pháp và quản lý dữ liệu cục bộ.
            </p>
          </div>
          <a href={notebookUrl} className={`${btnSecondarySm} no-underline`}>
            Mở Sổ từ
          </a>
        </header>

        <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-[196px_minmax(0,1fr)] md:items-start">
          <nav
            aria-label="Nhóm cài đặt"
            className="flex gap-1 overflow-x-auto pb-1 md:sticky md:top-6 md:flex-col md:overflow-visible md:pb-0"
          >
            {TABS.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  onClick={() => props.onSelectTab(tab.id)}
                  className={`shrink-0 rounded-md px-3 py-2 text-left text-[13px] font-medium transition-colors ${focusRing} ${
                    active
                      ? 'bg-accent-subtle text-[var(--accent-subtle-fg)]'
                      : 'text-ink-secondary hover:bg-surface-2 hover:text-ink-primary'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </nav>

          <main className="min-w-0 rounded-xl border border-line-subtle bg-surface-1 p-5 sm:p-6">
            {activeTab === 'activation' && (
              <div className="flex flex-col gap-5">
                <div className="border-b border-line-subtle pb-3">
                  <h2 className="m-0 text-base font-semibold text-ink-primary">Kích hoạt &amp; Hiển thị</h2>
                  <p className="mt-1 mb-0 text-[13px] text-ink-secondary">
                    Điều chỉnh phím trỏ chuột, giao diện sáng/tối và danh sách tên miền tắt extension.
                  </p>
                </div>

                <div className="flex items-center justify-between gap-4 border-b border-line-subtle pb-4">
                  <div className="min-w-0">
                    <span id="lbl-global-enabled" className="block text-sm font-medium text-ink-primary">
                      Bật JAHOVER toàn cục
                    </span>
                    <p className="mt-0.5 mb-0 text-xs text-ink-muted">
                      Tắt nhanh khi bạn muốn đọc trang web mà không hiện popup tra từ.
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={settings.enabled}
                    aria-labelledby="lbl-global-enabled"
                    onClick={props.onToggleEnabled}
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors ${focusRing} ${
                      settings.enabled
                        ? 'border-transparent bg-accent'
                        : 'border-line-default bg-surface-3'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`inline-block h-4 w-4 rounded-full bg-surface-1 transition-transform ${
                        settings.enabled ? 'translate-x-5.5' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label htmlFor="sel-modifier" className="text-[13px] font-medium text-ink-primary">
                    Phím giữ khi trỏ chuột tra từ
                  </label>
                  <select
                    id="sel-modifier"
                    value={settings.modifier}
                    onChange={(event) => props.onChangeModifier(event.target.value as Modifier)}
                    className={`${inputBase} max-w-[300px]`}
                  >
                    <option value="shift">Giữ Shift + trỏ chuột (Mặc định)</option>
                    <option value="alt">Giữ Alt + trỏ chuột</option>
                    <option value="ctrl">Giữ Ctrl + trỏ chuột</option>
                    <option value="none">Không cần giữ phím (Tự động)</option>
                  </select>
                  <p className="m-0 text-xs text-ink-muted">
                    Giữ phím giúp không kích hoạt popup ngoài ý muốn khi lướt web bình thường.
                  </p>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label htmlFor="sel-theme" className="text-[13px] font-medium text-ink-primary">
                    Giao diện hiển thị
                  </label>
                  <select
                    id="sel-theme"
                    value={settings.theme}
                    onChange={(event) => props.onChangeTheme(event.target.value as ThemePreference)}
                    className={`${inputBase} max-w-[300px]`}
                  >
                    <option value="system">Theo hệ điều hành (Mặc định)</option>
                    <option value="light">Sáng (Sumi &amp; Washi)</option>
                    <option value="dark">Tối (Urushi Night)</option>
                  </select>
                </div>

                <div
                  role="status"
                  className={`rounded-md border border-l-[3px] p-3 text-[13px] leading-[1.5] ${
                    hasJaVoice
                      ? 'border-[var(--status-info-border)] border-l-[var(--status-info-fg)] bg-[var(--status-info-bg)] text-[var(--status-info-fg)]'
                      : 'border-[var(--status-warning-border)] border-l-[var(--status-warning-fg)] bg-[var(--status-warning-bg)] text-[var(--status-warning-fg)]'
                  }`}
                >
                  <p className="m-0 font-semibold">
                    {hasJaVoice
                      ? 'Đã phát hiện giọng đọc tiếng Nhật (ja-JP)'
                      : 'Chưa có giọng đọc tiếng Nhật (ja-JP) trên máy'}
                  </p>
                  <p className="mt-1 mb-0 text-xs opacity-90">
                    {hasJaVoice
                      ? 'Nút phát âm trên Popup Hover và Side Panel đã sẵn sàng sử dụng offline.'
                      : 'Nút phát âm sẽ tự động ẩn thay vì báo lỗi. Bạn có thể cài thêm gói giọng Nhật trong cài đặt ngôn ngữ của hệ điều hành.'}
                  </p>
                </div>

                <div className="flex flex-col gap-2 border-t border-line-subtle pt-4">
                  <label htmlFor="inp-domain" className="text-[13px] font-medium text-ink-primary">
                    Danh sách tên miền tắt extension
                  </label>
                  <form
                    className="flex gap-2"
                    onSubmit={(event) => {
                      event.preventDefault();
                      props.onAddDomain();
                    }}
                  >
                    <input
                      id="inp-domain"
                      type="text"
                      value={domainInput}
                      onChange={(event) => props.onChangeDomainInput(event.target.value)}
                      placeholder="Ví dụ: nhk.or.jp hoặc internal.company.com"
                      aria-invalid={domainError ? 'true' : 'false'}
                      aria-describedby={domainError ? 'err-domain' : 'hint-domain'}
                      className={inputBase}
                    />
                    <button type="submit" className={`${btnSecondary} shrink-0`}>
                      Thêm
                    </button>
                  </form>
                  {domainError ? (
                    <p id="err-domain" role="alert" className="m-0 text-xs text-[var(--status-danger-fg)]">
                      {domainError}
                    </p>
                  ) : (
                    <p id="hint-domain" className="m-0 text-xs text-ink-muted">
                      Tắt một tên miền sẽ tự động áp dụng cho cả tên miền con (ví dụ: thêm{' '}
                      <code className="font-[family-name:var(--font-mono)]">nhk.or.jp</code> sẽ tắt cả{' '}
                      <code className="font-[family-name:var(--font-mono)]">www3.nhk.or.jp</code>).
                    </p>
                  )}

                  {settings.disabledHosts.length === 0 ? (
                    <p className="mt-1 mb-0 rounded-md border border-dashed border-line-subtle px-3 py-3 text-center text-xs text-ink-muted">
                      Chưa có tên miền nào bị tắt.
                    </p>
                  ) : (
                    <ul className="mt-1 mb-0 list-none divide-y divide-line-subtle rounded-md border border-line-subtle p-0">
                      {settings.disabledHosts.map((domain) => (
                        <li
                          key={domain}
                          className="flex items-center justify-between gap-2 px-3 py-2 text-[13px]"
                        >
                          <span className="truncate font-[family-name:var(--font-mono)] text-ink-primary">
                            {domain}
                          </span>
                          <button
                            type="button"
                            className={btnGhostSm}
                            onClick={() => props.onRemoveDomain(domain)}
                            aria-label={`Gỡ tên miền ${domain}`}
                          >
                            Gỡ
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            )}

            {activeTab === 'ai' && (
              <div className="flex flex-col gap-5">
                <div className="border-b border-line-subtle pb-3">
                  <h2 className="m-0 text-base font-semibold text-ink-primary">Nguồn AI &amp; Dịch</h2>
                  <p className="mt-1 mb-0 text-[13px] text-ink-secondary">
                    Chọn nhà cung cấp AI (BYOK) hoặc chạy Ollama ngay trên máy của bạn để phân tích ngữ pháp.
                  </p>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label htmlFor="sel-provider" className="text-[13px] font-medium text-ink-primary">
                    Nhà cung cấp AI
                  </label>
                  <select
                    id="sel-provider"
                    value={aiDraft.provider}
                    onChange={(event) => props.onChangeProvider(event.target.value as ProviderId)}
                    className={`${inputBase} max-w-[360px]`}
                  >
                    <option value="gemini">Google Gemini API (Free Tier · Khuyên dùng)</option>
                    <option value="groq">Groq (Tương thích OpenAI)</option>
                    <option value="openrouter">OpenRouter (Tương thích OpenAI)</option>
                    <option value="ollama">Ollama (Chạy cục bộ, không gửi dữ liệu ra ngoài)</option>
                  </select>
                  {optionalOrigin && (
                    <p className="m-0 text-xs text-ink-muted">
                      Khi lưu hoặc kiểm tra kết nối, Chrome sẽ hỏi cấp quyền truy cập tùy chọn cho{' '}
                      <code className="font-[family-name:var(--font-mono)]">{optionalOrigin}</code>.
                    </p>
                  )}
                </div>

                <div className="flex flex-col gap-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 max-w-[440px]">
                    <label htmlFor="inp-model" className="text-[13px] font-medium text-ink-primary">
                      Tên Model
                    </label>
                    {props.onDiscoverModels && (
                      <button
                        type="button"
                        className={btnGhostSm}
                        disabled={props.discovery?.kind === 'loading'}
                        onClick={props.onDiscoverModels}
                      >
                        {props.discovery?.kind === 'loading' ? 'Đang quét model…' : 'Quét model khả dụng'}
                      </button>
                    )}
                  </div>
                  <input
                    id="inp-model"
                    type="text"
                    value={aiDraft.model}
                    onChange={(event) => props.onChangeModel(event.target.value)}
                    spellCheck={false}
                    aria-invalid={aiErrors.model ? 'true' : 'false'}
                    aria-describedby={aiErrors.model ? 'err-model' : 'hint-model'}
                    className={`${inputBase} max-w-[440px] font-[family-name:var(--font-mono)]`}
                  />
                  {aiErrors.model ? (
                    <p id="err-model" role="alert" className="m-0 text-xs text-[var(--status-danger-fg)]">
                      {aiErrors.model}
                    </p>
                  ) : (
                    <p id="hint-model" className="m-0 text-xs text-ink-muted">
                      Mặc định:{' '}
                      <code className="font-[family-name:var(--font-mono)]">
                        {DEFAULT_AI_MODELS[aiDraft.provider]}
                      </code>
                      {aiDraft.provider === 'gemini'
                        ? ' (tự động chuyển model dự phòng khi một model hết 20 lượt/ngày).'
                        : '.'}
                    </p>
                  )}

                  <div className="flex flex-wrap gap-1.5 pt-0.5 max-w-[540px]" aria-label="Model gợi ý chọn nhanh">
                    {RECOMMENDED_MODELS[aiDraft.provider].map((preset) => {
                      const active = aiDraft.model.trim() === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          title={preset.note}
                          aria-pressed={active}
                          onClick={() => props.onChangeModel(preset.id)}
                          className={`inline-flex items-center gap-1.5 rounded border px-2 py-1 text-xs transition-colors ${focusRing} ${
                            active
                              ? 'border-[var(--accent-border)] bg-[var(--accent-subtle)] font-semibold text-[var(--accent-subtle-fg)]'
                              : 'border-line-subtle bg-surface-2 text-ink-secondary hover:border-line-default hover:text-ink-primary'
                          }`}
                        >
                          <span>{preset.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  {props.discovery?.kind === 'done' && (
                    <div
                      role={props.discovery.result.ok ? 'region' : 'alert'}
                      aria-label="Danh sách model quét được"
                      className={`mt-1 max-w-[540px] rounded-md border p-2.5 text-xs ${
                        props.discovery.result.ok
                          ? 'border-line-subtle bg-surface-2 text-ink-primary'
                          : 'border-[var(--status-danger-border)] bg-[var(--status-danger-bg)] text-[var(--status-danger-fg)]'
                      }`}
                    >
                      {props.discovery.result.ok ? (
                        props.discovery.result.models.length === 0 ? (
                          <p className="m-0 text-ink-secondary">
                            Không tìm thấy model văn bản nào trên nguồn này.
                          </p>
                        ) : (
                          <div className="flex flex-col gap-1.5">
                            <p className="m-0 font-medium text-ink-secondary">
                              Tìm thấy {props.discovery.result.models.length} model khả dụng (bấm để chọn):
                            </p>
                            <div className="flex max-h-32 flex-wrap gap-1.5 overflow-y-auto">
                              {props.discovery.result.models.slice(0, 24).map((id) => {
                                const active = aiDraft.model.trim() === id;
                                return (
                                  <button
                                    key={id}
                                    type="button"
                                    onClick={() => props.onChangeModel(id)}
                                    className={`rounded border px-2 py-0.5 font-[family-name:var(--font-mono)] text-[11px] transition-colors ${focusRing} ${
                                      active
                                        ? 'border-[var(--accent-border)] bg-[var(--accent-subtle)] font-semibold text-[var(--accent-subtle-fg)]'
                                        : 'border-line-subtle bg-surface-1 text-ink-primary hover:border-line-default'
                                    }`}
                                  >
                                    {id}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )
                      ) : (
                        <p className="m-0">{props.discovery.result.message}</p>
                      )}
                    </div>
                  )}
                </div>

                {isOllama ? (
                  <div className="flex flex-col gap-2">
                    <label htmlFor="inp-ollama-url" className="text-[13px] font-medium text-ink-primary">
                      Địa chỉ Endpoint Ollama
                    </label>
                    <input
                      id="inp-ollama-url"
                      type="url"
                      value={aiDraft.baseUrl ?? ''}
                      placeholder={DEFAULT_BASE_URLS.ollama}
                      onChange={(event) => props.onChangeBaseUrl(event.target.value)}
                      spellCheck={false}
                      aria-invalid={aiErrors.baseUrl ? 'true' : 'false'}
                      aria-describedby={aiErrors.baseUrl ? 'err-ollama-url' : 'hint-ollama-url'}
                      className={`${inputBase} max-w-[380px] font-[family-name:var(--font-mono)]`}
                    />
                    {aiErrors.baseUrl ? (
                      <p id="err-ollama-url" role="alert" className="m-0 text-xs text-[var(--status-danger-fg)]">
                        {aiErrors.baseUrl}
                      </p>
                    ) : (
                      <p id="hint-ollama-url" className="m-0 text-xs text-ink-muted">
                        Để trống sẽ dùng mặc định{' '}
                        <code className="font-[family-name:var(--font-mono)]">{DEFAULT_BASE_URLS.ollama}</code>.
                      </p>
                    )}

                    <div className="mt-1 rounded-md border border-line-subtle bg-surface-2 p-3">
                      <p className="m-0 text-xs font-medium text-ink-primary">
                        Hướng dẫn bật CORS cho Ollama cục bộ
                      </p>
                      <p className="mt-1 mb-2 text-xs text-ink-secondary">
                        {isWindows
                          ? 'Chạy lệnh sau trong PowerShell hoặc Command Prompt, rồi thoát Ollama ở khay hệ thống và mở lại:'
                          : 'Tắt Ollama đang chạy, rồi khởi động lại bằng lệnh sau:'}
                      </p>
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-line-subtle bg-surface-1 px-2.5 py-2">
                        <code className="min-w-0 font-[family-name:var(--font-mono)] text-xs text-ink-primary [overflow-wrap:anywhere]">
                          {ollamaCorsCommand(extensionId, isWindows)}
                        </code>
                        <button
                          type="button"
                          className={`${btnSecondarySm} shrink-0`}
                          onClick={props.onCopyOllamaCommand}
                        >
                          {copiedOllamaCmd ? 'Đã sao chép' : 'Sao chép'}
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="inp-apikey" className="text-[13px] font-medium text-ink-primary">
                      API Key ({PROVIDER_LABELS[aiDraft.provider]})
                    </label>
                    <div className="flex max-w-[440px] gap-2">
                      <input
                        id="inp-apikey"
                        type={showApiKey ? 'text' : 'password'}
                        value={aiDraft.apiKey ?? ''}
                        onChange={(event) => props.onChangeApiKey(event.target.value)}
                        placeholder="Dán API key của bạn tại đây"
                        autoComplete="off"
                        spellCheck={false}
                        aria-invalid={aiErrors.apiKey ? 'true' : 'false'}
                        aria-describedby={aiErrors.apiKey ? 'err-apikey' : 'hint-apikey'}
                        className={`${inputBase} font-[family-name:var(--font-mono)]`}
                      />
                      <button
                        type="button"
                        className={`${btnSecondary} shrink-0`}
                        onClick={props.onToggleShowApiKey}
                        aria-pressed={showApiKey}
                      >
                        {showApiKey ? 'Ẩn' : 'Hiện'}
                      </button>
                    </div>
                    {aiErrors.apiKey && (
                      <p id="err-apikey" role="alert" className="m-0 text-xs text-[var(--status-danger-fg)]">
                        {aiErrors.apiKey}
                      </p>
                    )}
                    <p id="hint-apikey" className="m-0 text-xs text-ink-muted">
                      Khóa chỉ lưu cục bộ trong{' '}
                      <code className="font-[family-name:var(--font-mono)]">TRUSTED_CONTEXTS</code>, gửi qua HTTP header, không bao giờ truyền vào trang web hay content script.
                    </p>
                  </div>
                )}

                {permissionNotice && (
                  <div
                    role="alert"
                    className="rounded-md border border-l-[3px] border-[var(--status-warning-border)] border-l-[var(--status-warning-fg)] bg-[var(--status-warning-bg)] p-3 text-[13px] text-[var(--status-warning-fg)]"
                  >
                    {permissionNotice}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  <button type="button" className={btnPrimary} onClick={props.onSaveAI}>
                    {aiDirty ? 'Lưu cấu hình AI' : 'Đã lưu'}
                  </button>
                  <button
                    type="button"
                    className={btnSecondary}
                    disabled={connection.kind === 'testing'}
                    onClick={props.onTestConnection}
                  >
                    {connection.kind === 'testing' ? 'Đang kiểm tra…' : 'Kiểm tra kết nối'}
                  </button>
                  {aiSavedNotice && (
                    <span
                      role="status"
                      className="rounded border border-[var(--status-success-border)] bg-[var(--status-success-bg)] px-2 py-1 text-xs font-medium text-[var(--status-success-fg)]"
                    >
                      {aiSavedNotice}
                    </span>
                  )}
                </div>

                {connection.kind === 'done' && (
                  <div
                    role={connection.result.ok ? 'status' : 'alert'}
                    className={`rounded-md border border-l-[3px] p-3 text-[13px] leading-[1.5] flex flex-col gap-1.5 ${
                      connection.result.ok
                        ? 'border-[var(--status-success-border)] border-l-[var(--status-success-fg)] bg-[var(--status-success-bg)] text-[var(--status-success-fg)]'
                        : 'border-[var(--status-danger-border)] border-l-[var(--status-danger-fg)] bg-[var(--status-danger-bg)] text-[var(--status-danger-fg)]'
                    }`}
                  >
                    {connection.result.ok ? (
                      <>
                        <p className="m-0 tabular-nums">
                          <strong>Kết nối thành công</strong> · Model{' '}
                          <code className="font-[family-name:var(--font-mono)]">
                            {connection.result.model}
                          </code>{' '}
                          · {connection.result.latencyMs} ms
                        </p>
                        {connection.result.usedFallback && connection.result.requestedModel && (
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-xs">
                            <span>
                              Model <code className="font-[family-name:var(--font-mono)]">{connection.result.requestedModel}</code> đang hết hạn mức tạm thời — JAHOVER đã tự chuyển sang model dự phòng{' '}
                              <code className="font-[family-name:var(--font-mono)]">{connection.result.model}</code>.
                            </span>
                            {props.onApplyModelAndSave && (
                              <button
                                type="button"
                                className={btnSecondarySm}
                                onClick={() => {
                                  if (connection.result.ok) props.onApplyModelAndSave?.(connection.result.model);
                                }}
                              >
                                Đặt {connection.result.model} làm model chính
                              </button>
                            )}
                          </div>
                        )}
                      </>
                    ) : (
                      <>
                        <p className="m-0 font-semibold">
                          Kiểm tra kết nối thất bại ({connection.result.errorCode})
                        </p>
                        <p className="m-0">{connection.result.message}</p>
                        {connection.result.errorCode === 'RATE_LIMITED' && (
                          <p className="m-0 text-xs opacity-90">
                            Gợi ý: Thử bấm một model khác ở hàng gợi ý phía trên (như{' '}
                            <code className="font-[family-name:var(--font-mono)]">gemini-flash-lite-latest</code> hoặc{' '}
                            <code className="font-[family-name:var(--font-mono)]">gemini-3-flash-preview</code>), hoặc dùng Groq / Ollama cục bộ.
                          </p>
                        )}
                      </>
                    )}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line-subtle pt-4">
                  <div className="min-w-0">
                    <p className="m-0 text-[13px] font-medium text-ink-primary">
                      Xác nhận quyền riêng tư khi gửi câu (FR-24)
                    </p>
                    <p className="mt-0.5 mb-0 text-xs text-ink-muted">
                      {savedAiConfig.privacyAcceptedProviders.length > 0
                        ? `Đã đồng ý gửi câu tới: ${savedAiConfig.privacyAcceptedProviders
                            .map((id) => PROVIDER_LABELS[id])
                            .join(', ')}.`
                        : 'Side Panel sẽ hiện thẻ xác nhận trước lần gửi đầu tiên tới nhà cung cấp đám mây.'}
                    </p>
                  </div>
                  {savedAiConfig.privacyAcceptedProviders.length > 0 && (
                    <button
                      type="button"
                      className={btnGhostSm}
                      onClick={props.onResetPrivacyConsent}
                    >
                      Đặt lại xác nhận
                    </button>
                  )}
                </div>
              </div>
            )}

            {activeTab === 'data' && (
              <div className="flex flex-col gap-5">
                <div className="border-b border-line-subtle pb-3">
                  <h2 className="m-0 text-base font-semibold text-ink-primary">Dữ liệu &amp; Từ điển</h2>
                  <p className="mt-1 mb-0 text-[13px] text-ink-secondary">
                    Toàn bộ từ điển offline, sổ từ và cache ngữ pháp lưu trên máy bạn. Có thể xóa tách biệt từng phần.
                  </p>
                </div>

                {dictionaryStatus?.state === 'importing' ? (
                  <div
                    role="status"
                    className="rounded-md border border-l-[3px] border-[var(--status-info-border)] border-l-[var(--status-info-fg)] bg-[var(--status-info-bg)] p-3 text-[13px] text-[var(--status-info-fg)]"
                  >
                    <div className="flex items-center justify-between gap-2 font-semibold">
                      <span>Đang nạp từ điển offline lần đầu…</span>
                      <span className="tabular-nums">
                        {dictionaryStatus.total > 0
                          ? `${Math.round((dictionaryStatus.done / dictionaryStatus.total) * 100)}%`
                          : '0%'}
                      </span>
                    </div>
                    <progress
                      className="mt-2 block w-full accent-accent"
                      value={dictionaryStatus.done}
                      max={Math.max(1, dictionaryStatus.total)}
                    />
                  </div>
                ) : dictionaryStatus?.state === 'error' ? (
                  <div
                    role="alert"
                    className="rounded-md border border-l-[3px] border-[var(--status-danger-border)] border-l-[var(--status-danger-fg)] bg-[var(--status-danger-bg)] p-3 text-[13px] text-[var(--status-danger-fg)]"
                  >
                    <p className="m-0 font-semibold">Nạp từ điển offline bị gián đoạn</p>
                    <p className="mt-1 mb-2">{dictionaryStatus.message}</p>
                    <button
                      type="button"
                      className={btnSecondarySm}
                      onClick={props.onResumeDictionary}
                    >
                      Nạp tiếp ngay
                    </button>
                  </div>
                ) : (
                  <div
                    role="status"
                    className="rounded-md border border-l-[3px] border-[var(--status-success-border)] border-l-[var(--status-success-fg)] bg-[var(--status-success-bg)] p-3 text-[13px] text-[var(--status-success-fg)]"
                  >
                    <p className="m-0 font-semibold">
                      Từ điển offline đã sẵn sàng
                      {dictionaryStatus?.state === 'ready'
                        ? ` (${dictionaryStatus.version})`
                        : stats.dictVersion
                          ? ` (${stats.dictVersion})`
                          : ''}
                    </p>
                    <p className="mt-1 mb-0 tabular-nums text-xs opacity-90">
                      {formatCount(stats.termsCount)} mục từ · {formatCount(stats.kanjiCount)} chữ Kanji
                    </p>
                  </div>
                )}

                {dataNotice && (
                  <p
                    role="status"
                    className="m-0 rounded-md border border-[var(--status-success-border)] bg-[var(--status-success-bg)] px-3 py-2 text-xs font-medium text-[var(--status-success-fg)]"
                  >
                    {dataNotice}
                  </p>
                )}

                <div className="divide-y divide-line-subtle border-t border-line-subtle">
                  <div className="flex flex-wrap items-center justify-between gap-3 py-3.5">
                    <div className="min-w-0">
                      <p className="m-0 text-[13px] font-medium text-ink-primary">
                        Cache phân tích ngữ pháp{' '}
                        <span className="tabular-nums text-ink-secondary">
                          ({formatCount(stats.cacheCount)}/{MAX_CACHE_ENTRIES} mục)
                        </span>
                      </p>
                      <p className="mt-0.5 mb-0 text-xs text-ink-muted">
                        Xóa các câu ngữ pháp đã lưu tạm; không ảnh hưởng sổ từ vựng.
                      </p>
                    </div>
                    <button
                      type="button"
                      className={btnSecondarySm}
                      disabled={stats.cacheCount === 0}
                      onClick={() => props.onRequestConfirm('clear-cache')}
                    >
                      Xóa cache ngữ pháp
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 py-3.5">
                    <div className="min-w-0">
                      <p className="m-0 text-[13px] font-medium text-ink-primary">
                        Toàn bộ Sổ từ đã lưu{' '}
                        <span className="tabular-nums text-ink-secondary">
                          ({formatCount(stats.savedWordsCount)} từ)
                        </span>
                      </p>
                      <p className="mt-0.5 mb-0 text-xs text-ink-muted">
                        Nên xuất CSV cho Anki trước khi xóa sạch sổ từ trên máy.
                      </p>
                    </div>
                    <button
                      type="button"
                      className={btnDangerSm}
                      disabled={stats.savedWordsCount === 0}
                      onClick={() => props.onRequestConfirm('clear-words')}
                    >
                      Xóa toàn bộ sổ từ
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-3.5">
                    <div className="min-w-0">
                      <p className="m-0 text-[13px] font-medium text-ink-primary">
                        API Key đã lưu{' '}
                        <span className="text-ink-secondary">
                          ({hasSavedApiKey ? 'Đã lưu cục bộ' : 'Chưa lưu'})
                        </span>
                      </p>
                      <p className="mt-0.5 mb-0 text-xs text-ink-muted">
                        Gỡ ngay khóa API khỏi bộ nhớ cục bộ của trình duyệt.
                      </p>
                    </div>
                    <button
                      type="button"
                      className={btnDangerSm}
                      disabled={!hasSavedApiKey}
                      onClick={() => props.onRequestConfirm('clear-key')}
                    >
                      Xóa API key
                    </button>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'about' && (
              <div className="flex flex-col gap-4">
                <div className="border-b border-line-subtle pb-3">
                  <h2 className="m-0 text-base font-semibold text-ink-primary">
                    Nguồn dữ liệu, Giấy phép &amp; Quyền riêng tư
                  </h2>
                  <p className="mt-1 mb-0 text-[13px] text-ink-secondary">
                    Ghi công đầy đủ nguồn dữ liệu mở, nhãn dịch máy và cam kết minh bạch quyền riêng tư (FR-03).
                  </p>
                </div>

                <div className="divide-y divide-line-subtle rounded-lg border border-line-subtle bg-surface-1">
                  <section className="flex flex-col gap-1.5 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="m-0 text-sm font-semibold text-ink-primary">
                        EDRDG — JMdict, KANJIDIC2 &amp; KRADFILE
                      </h3>
                      <span className="rounded border border-[var(--status-info-border)] bg-[var(--status-info-bg)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--status-info-fg)]">
                        CC BY-SA 4.0
                      </span>
                    </div>
                    <p className="m-0 text-[13px] leading-[1.55] text-ink-secondary">
                      Dữ liệu từ điển tiếng Nhật (JMdict), thông tin chữ Hán (KANJIDIC2) và phân rã bộ thủ (KRADFILE) thuộc sở hữu của{' '}
                      <strong className="font-medium text-ink-primary">
                        Electronic Dictionary Research and Development Group (EDRDG)
                      </strong>
                      , được sử dụng theo giấy phép Creative Commons Attribution-ShareAlike 4.0.
                    </p>
                    <p className="m-0 text-xs text-ink-muted">
                      Giấy phép gốc:{' '}
                      <a
                        href="https://www.edrdg.org/edrdg/licence.html"
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`text-accent underline hover:text-accent-hover ${focusRing}`}
                      >
                        edrdg.org/edrdg/licence.html
                      </a>
                    </p>
                  </section>

                  <section className="flex flex-col gap-1.5 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="m-0 text-sm font-semibold text-ink-primary">
                        Bản dịch nghĩa tiếng Việt (Tác phẩm phái sinh)
                      </h3>
                      <span className="rounded border border-[var(--status-warning-border)] bg-[var(--status-warning-bg)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--status-warning-fg)]">
                        dịch máy · CC BY-SA 4.0
                      </span>
                    </div>
                    <p className="m-0 text-[13px] leading-[1.55] text-ink-secondary">
                      Phần nghĩa tiếng Việt trong từ điển offline (từ vựng thông dụng và Kanji jōyō/jinmeiyō) do{' '}
                      <strong className="font-medium text-ink-primary">máy dịch (LLM)</strong> tạo ra như tác phẩm phái sinh theo giấy phép CC BY-SA 4.0. Mọi nghĩa tiếng Việt trên giao diện đều gắn nhãn{' '}
                      <em className="not-italic font-medium text-ink-primary">“dịch máy”</em> kèm tùy chọn đối chiếu nghĩa gốc tiếng Anh (EN).
                    </p>
                  </section>

                  <section className="flex flex-col gap-1.5 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="m-0 text-sm font-semibold text-ink-primary">
                        Phân cấp JLPT (N5–N1)
                      </h3>
                      <span className="rounded border border-line-subtle bg-surface-2 px-1.5 py-0.5 text-[11px] font-medium text-ink-secondary">
                        tham khảo · không gắn offline
                      </span>
                    </div>
                    <p className="m-0 text-[13px] leading-[1.55] text-ink-secondary">
                      Do JLPT chính thức không công bố danh sách từ vựng/Kanji từ năm 2010, phiên bản MVP{' '}
                      <strong className="font-medium text-ink-primary">không gắn nhãn JLPT vào từ điển offline</strong>{' '}
                      (JMdict/KANJIDIC2) để đảm bảo minh bạch giấy phép và tránh sai lệch. Nhãn JLPT chỉ xuất hiện dưới dạng{' '}
                      <strong className="font-medium text-ink-primary">tham khảo</strong> trong phần mẫu ngữ pháp do AI ước lượng ở Side Panel (không chắc chắn sẽ để trống).
                    </p>
                  </section>

                  <section className="flex flex-col gap-1.5 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="m-0 text-sm font-semibold text-ink-primary">
                        Chính sách Quyền riêng tư
                      </h3>
                      <span className="rounded border border-[var(--status-success-border)] bg-[var(--status-success-bg)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--status-success-fg)]">
                        0 telemetry
                      </span>
                    </div>
                    <ul className="m-0 list-disc space-y-1 pl-5 text-[13px] leading-[1.55] text-ink-secondary">
                      <li>Không có máy chủ trung gian, không thu thập telemetry, lịch sử duyệt web hay lịch sử tra từ offline.</li>
                      <li>Tra từ, tra Kanji, lưu sổ từ và xuất CSV Anki chạy 100% cục bộ trên máy của bạn.</li>
                      <li>Câu tiếng Nhật chỉ được gửi ra ngoài khi bạn chủ động bấm dịch hoặc phân tích ngữ pháp tới nhà cung cấp AI đã chọn (có thẻ xác nhận lần đầu FR-24).</li>
                      <li>Khóa API chỉ lưu cục bộ trong <code className="font-[family-name:var(--font-mono)] text-xs">TRUSTED_CONTEXTS</code> và không bao giờ truyền vào trang web.</li>
                    </ul>
                  </section>
                </div>
              </div>
            )}
          </main>
        </div>
      </div>

      <dialog
        ref={dialogRef}
        onClose={props.onCancelConfirm}
        aria-labelledby="opt-confirm-title"
        className="m-auto w-[min(420px,calc(100vw-32px))] rounded-xl border border-[var(--border-popover)] bg-surface-1 p-5 text-ink-primary shadow-[var(--shadow-modal)] backdrop:bg-[var(--bg-overlay)]"
      >
        {confirmInfo && (
          <>
            <h2 id="opt-confirm-title" className="m-0 text-base font-bold">
              {confirmInfo.title}
            </h2>
            <p className="mt-2 mb-0 text-[13px] leading-[1.5] text-ink-secondary">
              {confirmInfo.body}
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                autoFocus
                className={btnSecondary}
                onClick={props.onCancelConfirm}
              >
                Hủy
              </button>
              <button type="button" className={btnDanger} onClick={props.onConfirmAction}>
                {confirmInfo.cta}
              </button>
            </div>
          </>
        )}
      </dialog>
    </div>
  );
}
