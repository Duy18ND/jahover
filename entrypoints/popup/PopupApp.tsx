import { useCallback, useEffect, useState } from 'react';
import {
  AI_CONFIG_STORAGE_KEY,
  DEFAULT_AI_CONFIG,
  hasRequiredApiKey,
  normalizeAIConfig,
  providerBadgeLabel,
  type AIConfig,
} from '../../core/aiConfig.ts';
import { createDb } from '../../core/db/schema.ts';
import {
  DEFAULT_SETTINGS,
  matchingDisabledHost,
  normalizeSettings,
  SETTINGS_STORAGE_KEY,
  toggleHostDisabled,
  type Settings,
} from '../../core/settings.ts';
import { PopupView } from './PopupView.tsx';

const db = createDb();

interface ActiveTab {
  windowId?: number;
  hostname: string | null;
}

/** Chỉ đọc URL tab qua `activeTab`; trang không phải http(s) coi là nội bộ. */
function readActiveTab(tab: { url?: string; windowId?: number } | undefined): ActiveTab {
  try {
    const url = new URL(tab?.url ?? '');
    if (url.protocol === 'http:' || url.protocol === 'https:') {
      return { windowId: tab?.windowId, hostname: url.hostname.toLowerCase() };
    }
  } catch {
    // URL rỗng hoặc không đọc được.
  }
  return { windowId: tab?.windowId, hostname: null };
}

function applyTheme(theme: Settings['theme']): void {
  if (theme === 'light' || theme === 'dark') document.documentElement.setAttribute('data-theme', theme);
  else document.documentElement.removeAttribute('data-theme');
}

export function PopupApp() {
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [ai, setAi] = useState<AIConfig>(DEFAULT_AI_CONFIG);
  const [tab, setTab] = useState<ActiveTab>({ hostname: null });
  const [dictionary, setDictionary] = useState('Đang kiểm tra…');
  const [notebookCount, setNotebookCount] = useState(0);
  // Chưa đọc xong cài đặt thì không cho ghi, tránh đè mặc định lên `settings` đã lưu.
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    void (async () => {
      const stored = await browser.storage.local.get([SETTINGS_STORAGE_KEY, AI_CONFIG_STORAGE_KEY, 'dictionaryStatus']);
      const next = normalizeSettings(stored[SETTINGS_STORAGE_KEY]);
      setSettings(next);
      applyTheme(next.theme);
      setLoaded(true);
      setAi(normalizeAIConfig(stored[AI_CONFIG_STORAGE_KEY]));

      const [active] = await browser.tabs.query({ active: true, currentWindow: true });
      setTab(readActiveTab(active));

      try {
        setNotebookCount(await db.saved_words.count());
      } catch {
        // Bỏ qua nếu IndexedDB đang bận.
      }
      const status = stored.dictionaryStatus as { state?: string; done?: number; total?: number } | undefined;
      if (status?.state === 'importing' && status.total) {
        setDictionary(`Đang nạp ${Math.round(((status.done ?? 0) / status.total) * 100)}%`);
      } else if (status?.state === 'error') {
        setDictionary('Lỗi nạp');
      } else {
        try {
          const count = await db.terms.count();
          setDictionary(count > 0 ? `Sẵn sàng · ${count.toLocaleString('vi-VN')} mục` : 'Chưa nạp');
        } catch {
          setDictionary('Chưa rõ');
        }
      }
    })();
  }, []);

  const save = useCallback(async (next: Settings) => {
    if (!loaded) return;
    setSettings(next);
    await browser.storage.local.set({ [SETTINGS_STORAGE_KEY]: next });
  }, [loaded]);

  const hostname = tab.hostname;
  const blockedBy = hostname ? matchingDisabledHost(settings.disabledHosts, hostname) : null;
  const aiLabel = hasRequiredApiKey(ai) ? `${providerBadgeLabel(ai)} · Đã có key` : `${providerBadgeLabel(ai)} · Chưa nhập API key`;

  return (
    <PopupView
      version={browser.runtime.getManifest().version}
      enabled={settings.enabled}
      hostname={hostname}
      blockedBy={blockedBy}
      dictionaryLabel={dictionary}
      aiLabel={ai.provider === 'ollama' ? `${providerBadgeLabel(ai)} · Cục bộ` : aiLabel}
      notebookCount={notebookCount}
      onToggleEnabled={() => void save({ ...settings, enabled: !settings.enabled })}
      onToggleHost={() => {
        if (hostname) void save({ ...settings, disabledHosts: toggleHostDisabled(settings.disabledHosts, hostname) });
      }}
      onOpenSidePanel={() => {
        // Gọi đồng bộ trong handler click để giữ user gesture.
        if (tab.windowId !== undefined) void browser.sidePanel.open({ windowId: tab.windowId });
        window.close();
      }}
      onOpenNotebook={() => {
        void browser.tabs.create({ url: browser.runtime.getURL('/notebook.html' as '/notebook.html') });
        window.close();
      }}
      onOpenSettings={() => {
        void browser.runtime.openOptionsPage();
        window.close();
      }}
    />
  );
}
