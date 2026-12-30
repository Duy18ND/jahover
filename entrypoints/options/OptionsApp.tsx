import { liveQuery } from 'dexie';
import { useEffect, useRef, useState } from 'react';
import { browser } from 'wxt/browser';
import {
  AI_CONFIG_STORAGE_KEY,
  DEFAULT_AI_CONFIG,
  clearStoredApiKey,
  consentForDraft,
  discoverProviderModels,
  normalizeAIConfig,
  optionalOriginForProvider,
  resetPrivacyConsent,
  switchProvider,
  testAIConnection,
  validateAIConfig,
  type AIConfig,
  type AIConfigValidationErrors,
} from '../../core/aiConfig.ts';
import type { DictionaryStatus } from '../../core/db/import.ts';
import { createDb } from '../../core/db/schema.ts';
import type { ProviderId } from '../../core/providers/types.ts';
import {
  DEFAULT_SETTINGS,
  SETTINGS_STORAGE_KEY,
  normalizeSettings,
  validateDomainInput,
  type Modifier,
  type Settings,
  type ThemePreference,
} from '../../core/settings.ts';
import { subscribeJapaneseVoice } from '../content/speech.ts';
import {
  OptionsView,
  ollamaCorsCommand,
  type ConfirmActionKind,
  type ConnectionUiState,
  type ModelDiscoveryUiState,
  type OptionsTab,
  type StorageStats,
} from './OptionsView.tsx';

const db = createDb();
const isWindows = navigator.userAgent.includes('Windows');

const INITIAL_STATS: StorageStats = {
  dictVersion: null,
  termsCount: 0,
  kanjiCount: 0,
  cacheCount: 0,
  savedWordsCount: 0,
};

function applyTheme(theme: ThemePreference): void {
  if (theme === 'light' || theme === 'dark') {
    document.documentElement.setAttribute('data-theme', theme);
  } else {
    document.documentElement.removeAttribute('data-theme');
  }
}

function tabFromHash(): OptionsTab {
  const hash = location.hash.replace(/^#/, '');
  if (hash === 'ai' || hash === 'data' || hash === 'about' || hash === 'activation') return hash;
  return 'activation';
}

function isAiConfigEqual(a: AIConfig, b: AIConfig): boolean {
  return (
    a.provider === b.provider &&
    a.model.trim() === b.model.trim() &&
    (a.apiKey?.trim() ?? '') === (b.apiKey?.trim() ?? '') &&
    (a.baseUrl?.trim() ?? '') === (b.baseUrl?.trim() ?? '')
  );
}

async function ensureOptionalHostPermission(provider: ProviderId): Promise<boolean> {
  const origin = optionalOriginForProvider(provider);
  if (!origin) return true;
  if (!browser.permissions?.contains || !browser.permissions?.request) return true;
  try {
    const already = await browser.permissions.contains({ origins: [origin] });
    if (already) return true;
    return await browser.permissions.request({ origins: [origin] });
  } catch {
    return false;
  }
}

export function OptionsApp() {
  const [activeTab, setActiveTab] = useState<OptionsTab>(tabFromHash);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [savedAiConfig, setSavedAiConfig] = useState<AIConfig>(DEFAULT_AI_CONFIG);
  const [aiDraft, setAiDraft] = useState<AIConfig>(DEFAULT_AI_CONFIG);
  const [aiErrors, setAiErrors] = useState<AIConfigValidationErrors>({});
  const [aiSavedNotice, setAiSavedNotice] = useState<string | null>(null);
  const [permissionNotice, setPermissionNotice] = useState<string | null>(null);
  const [showApiKey, setShowApiKey] = useState(false);
  const [copiedOllamaCmd, setCopiedOllamaCmd] = useState(false);
  const [connection, setConnection] = useState<ConnectionUiState>({ kind: 'idle' });
  const [discovery, setDiscovery] = useState<ModelDiscoveryUiState>({ kind: 'idle' });
  const [domainInput, setDomainInput] = useState('');
  const [domainError, setDomainError] = useState<string | null>(null);
  const [hasJaVoice, setHasJaVoice] = useState(false);
  const [dictionaryStatus, setDictionaryStatus] = useState<DictionaryStatus | null>(null);
  const [stats, setStats] = useState<StorageStats>(INITIAL_STATS);
  const [dataNotice, setDataNotice] = useState<string | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<ConfirmActionKind | null>(null);

  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const notebookUrl = browser.runtime.getURL('/notebook.html' as '/notebook.html');

  useEffect(() => subscribeJapaneseVoice(setHasJaVoice), []);

  useEffect(() => {
    const onLocalChanged = (changes: Record<string, { newValue?: unknown }>) => {
      if (SETTINGS_STORAGE_KEY in changes) {
        const next = normalizeSettings(changes[SETTINGS_STORAGE_KEY]?.newValue);
        setSettings(next);
        applyTheme(next.theme);
      }
      if (AI_CONFIG_STORAGE_KEY in changes) {
        const next = normalizeAIConfig(changes[AI_CONFIG_STORAGE_KEY]?.newValue);
        setSavedAiConfig(next);
        setAiDraft((prev) => ({ ...prev, privacyAcceptedProviders: next.privacyAcceptedProviders }));
      }
      if ('dictionaryStatus' in changes) {
        setDictionaryStatus((changes.dictionaryStatus?.newValue as DictionaryStatus | undefined) ?? null);
      }
    };

    browser.storage.local.onChanged.addListener(onLocalChanged);

    void browser.storage.local
      .get([SETTINGS_STORAGE_KEY, AI_CONFIG_STORAGE_KEY, 'dictionaryStatus'])
      .then((stored) => {
        const nextSettings = normalizeSettings(stored[SETTINGS_STORAGE_KEY]);
        const nextAi = normalizeAIConfig(stored[AI_CONFIG_STORAGE_KEY]);
        setSettings(nextSettings);
        applyTheme(nextSettings.theme);
        setSavedAiConfig(nextAi);
        setAiDraft(nextAi);
        setDictionaryStatus((stored.dictionaryStatus as DictionaryStatus | undefined) ?? null);
      });

    void browser.runtime.sendMessage({ type: 'DICT_ENSURE' }).catch(() => {});

    return () => {
      browser.storage.local.onChanged.removeListener(onLocalChanged);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const subscription = liveQuery(async (): Promise<StorageStats> => {
      const [metaEntry, termsCount, kanjiCount, cacheCount, savedWordsCount] = await Promise.all([
        db.meta.get('dictVersion'),
        db.terms.count(),
        db.kanji.count(),
        db.grammar_cache.count(),
        db.saved_words.count(),
      ]);
      const dictVersion = metaEntry?.key === 'dictVersion' ? metaEntry.value : null;
      return { dictVersion, termsCount, kanjiCount, cacheCount, savedWordsCount };
    }).subscribe({
      next: setStats,
    });
    return () => subscription.unsubscribe();
  }, []);

  const persistSettings = (next: Settings) => {
    setSettings(next);
    applyTheme(next.theme);
    void browser.storage.local.set({ [SETTINGS_STORAGE_KEY]: next });
  };

  const handleToggleEnabled = () => {
    persistSettings({ ...settings, enabled: !settings.enabled });
  };

  const handleChangeModifier = (modifier: Modifier) => {
    persistSettings({ ...settings, modifier });
  };

  const handleChangeTheme = (theme: ThemePreference) => {
    persistSettings({ ...settings, theme });
  };

  const handleAddDomain = () => {
    const checked = validateDomainInput(domainInput);
    if (!checked.ok) {
      setDomainError(checked.error);
      return;
    }
    if (settings.disabledHosts.includes(checked.domain)) {
      setDomainError(`Tên miền ${checked.domain} đã có trong danh sách.`);
      return;
    }
    setDomainError(null);
    setDomainInput('');
    persistSettings({
      ...settings,
      disabledHosts: [...settings.disabledHosts, checked.domain],
    });
  };

  const handleRemoveDomain = (domain: string) => {
    persistSettings({
      ...settings,
      disabledHosts: settings.disabledHosts.filter((item) => item !== domain),
    });
  };

  const handleChangeProvider = (nextProvider: ProviderId) => {
    setAiDraft((prev) => switchProvider(prev, savedAiConfig, nextProvider));
    setShowApiKey(false);
    setAiErrors({});
    setAiSavedNotice(null);
    setPermissionNotice(null);
    setConnection({ kind: 'idle' });
    setDiscovery({ kind: 'idle' });
  };

  const handleSaveAI = async () => {
    setAiSavedNotice(null);
    setPermissionNotice(null);
    const errors = validateAIConfig(aiDraft);
    setAiErrors(errors);
    if (Object.keys(errors).length > 0) return;

    const granted = await ensureOptionalHostPermission(aiDraft.provider);
    if (!granted) {
      const origin = optionalOriginForProvider(aiDraft.provider);
      setPermissionNotice(
        `Chrome chưa được cấp quyền truy cập ${origin ?? aiDraft.provider}. Hãy chấp nhận hộp thoại cấp quyền để sử dụng nhà cung cấp này.`,
      );
      return;
    }

    const normalized = normalizeAIConfig({
      ...aiDraft,
      privacyAcceptedProviders: consentForDraft(savedAiConfig, aiDraft),
    });
    await browser.storage.local.set({ [AI_CONFIG_STORAGE_KEY]: normalized });
    setSavedAiConfig(normalized);
    setAiDraft(normalized);
    setAiSavedNotice('Đã lưu cấu hình AI');
  };

  const handleTestConnection = async () => {
    setAiSavedNotice(null);
    setPermissionNotice(null);
    const errors = validateAIConfig(aiDraft, { requireApiKey: true });
    setAiErrors(errors);
    if (Object.keys(errors).length > 0) {
      setConnection({ kind: 'idle' });
      return;
    }

    const granted = await ensureOptionalHostPermission(aiDraft.provider);
    if (!granted) {
      const origin = optionalOriginForProvider(aiDraft.provider);
      setPermissionNotice(
        `Cần cấp quyền truy cập ${origin ?? aiDraft.provider} trước khi kiểm tra kết nối.`,
      );
      return;
    }

    setConnection({ kind: 'testing' });
    const candidate = normalizeAIConfig({
      ...aiDraft,
      privacyAcceptedProviders: consentForDraft(savedAiConfig, aiDraft),
    });
    const result = await testAIConnection(candidate);
    setConnection({ kind: 'done', result });
    if (result.ok && !isAiConfigEqual(candidate, savedAiConfig)) {
      await browser.storage.local.set({ [AI_CONFIG_STORAGE_KEY]: candidate });
      setSavedAiConfig(candidate);
      setAiDraft(candidate);
      setAiSavedNotice('Đã lưu cấu hình AI');
    }
  };

  const handleDiscoverModels = async () => {
    setPermissionNotice(null);
    const granted = await ensureOptionalHostPermission(aiDraft.provider);
    if (!granted) {
      const origin = optionalOriginForProvider(aiDraft.provider);
      setPermissionNotice(`Cần cấp quyền truy cập ${origin ?? aiDraft.provider} trước khi quét danh sách model.`);
      return;
    }
    setDiscovery({ kind: 'loading' });
    const candidate = normalizeAIConfig({
      ...aiDraft,
      privacyAcceptedProviders: savedAiConfig.privacyAcceptedProviders,
    });
    const result = await discoverProviderModels(candidate);
    setDiscovery({ kind: 'done', result });
  };

  const handleApplyModelAndSave = async (model: string) => {
    const next = normalizeAIConfig({
      ...aiDraft,
      model,
      privacyAcceptedProviders: consentForDraft(savedAiConfig, { ...aiDraft, model }),
    });
    await browser.storage.local.set({ [AI_CONFIG_STORAGE_KEY]: next });
    setSavedAiConfig(next);
    setAiDraft(next);
    setAiSavedNotice(`Đã đặt ${model} làm model chính`);
  };

  const handleResetPrivacyConsent = async () => {
    const next = resetPrivacyConsent(savedAiConfig);
    await browser.storage.local.set({ [AI_CONFIG_STORAGE_KEY]: next });
    setSavedAiConfig(next);
    setAiDraft((prev) => ({ ...prev, privacyAcceptedProviders: [] }));
    setAiSavedNotice('Đã đặt lại xác nhận riêng tư');
  };

  const handleCopyOllamaCommand = async () => {
    try {
      await navigator.clipboard.writeText(ollamaCorsCommand(browser.runtime.id, isWindows));
      setCopiedOllamaCmd(true);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopiedOllamaCmd(false), 2000);
    } catch {
      // Bỏ qua nếu trình duyệt chặn clipboard.
    }
  };

  const handleConfirmAction = async () => {
    const action = pendingConfirm;
    setPendingConfirm(null);
    if (!action) return;

    if (action === 'clear-cache') {
      await db.grammar_cache.clear();
      setDataNotice('Đã xóa toàn bộ cache phân tích ngữ pháp.');
    } else if (action === 'clear-words') {
      await db.saved_words.clear();
      setDataNotice('Đã xóa toàn bộ sổ từ đã lưu.');
    } else if (action === 'clear-key') {
      const next = clearStoredApiKey(savedAiConfig);
      await browser.storage.local.set({ [AI_CONFIG_STORAGE_KEY]: next });
      setSavedAiConfig(next);
      setAiDraft((prev) => clearStoredApiKey(prev));
      setDataNotice('Đã xóa API key khỏi bộ nhớ cục bộ.');
    }
  };

  const handleSelectTab = (tab: OptionsTab) => {
    setActiveTab(tab);
    setDataNotice(null);
    history.replaceState(null, '', `#${tab}`);
  };

  return (
    <OptionsView
      activeTab={activeTab}
      settings={settings}
      aiDraft={aiDraft}
      savedAiConfig={savedAiConfig}
      aiErrors={aiErrors}
      aiDirty={!isAiConfigEqual(aiDraft, savedAiConfig)}
      aiSavedNotice={aiSavedNotice}
      permissionNotice={permissionNotice}
      showApiKey={showApiKey}
      copiedOllamaCmd={copiedOllamaCmd}
      connection={connection}
      discovery={discovery}
      domainInput={domainInput}
      domainError={domainError}
      hasJaVoice={hasJaVoice}
      dictionaryStatus={dictionaryStatus}
      stats={stats}
      dataNotice={dataNotice}
      pendingConfirm={pendingConfirm}
      notebookUrl={notebookUrl}
      extensionId={browser.runtime.id}
      isWindows={isWindows}
      onSelectTab={handleSelectTab}
      onToggleEnabled={handleToggleEnabled}
      onChangeModifier={handleChangeModifier}
      onChangeTheme={handleChangeTheme}
      onChangeDomainInput={(value) => {
        setDomainInput(value);
        if (domainError) setDomainError(null);
      }}
      onAddDomain={handleAddDomain}
      onRemoveDomain={handleRemoveDomain}
      onChangeProvider={handleChangeProvider}
      onChangeModel={(model) => {
        setAiDraft((prev) => ({ ...prev, model }));
        if (aiErrors.model) setAiErrors((prev) => ({ ...prev, model: undefined }));
        setAiSavedNotice(null);
      }}
      onChangeApiKey={(apiKey) => {
        setAiDraft((prev) => ({ ...prev, apiKey }));
        if (aiErrors.apiKey) setAiErrors((prev) => ({ ...prev, apiKey: undefined }));
        setAiSavedNotice(null);
      }}
      onChangeBaseUrl={(baseUrl) => {
        setAiDraft((prev) => ({ ...prev, baseUrl }));
        if (aiErrors.baseUrl) setAiErrors((prev) => ({ ...prev, baseUrl: undefined }));
        setAiSavedNotice(null);
      }}
      onToggleShowApiKey={() => setShowApiKey((prev) => !prev)}
      onCopyOllamaCommand={() => void handleCopyOllamaCommand()}
      onSaveAI={() => void handleSaveAI()}
      onTestConnection={() => void handleTestConnection()}
      onDiscoverModels={() => void handleDiscoverModels()}
      onApplyModelAndSave={(model) => void handleApplyModelAndSave(model)}
      onResetPrivacyConsent={() => void handleResetPrivacyConsent()}
      onResumeDictionary={() => void browser.runtime.sendMessage({ type: 'DICT_ENSURE' }).catch(() => {})}
      onRequestConfirm={setPendingConfirm}
      onCancelConfirm={() => setPendingConfirm(null)}
      onConfirmAction={() => void handleConfirmAction()}
    />
  );
}
