export type Modifier = 'shift' | 'alt' | 'ctrl' | 'none';

/** Lưu trong chrome.storage.local, khóa `settings`. */
export interface Settings {
  enabled: boolean;
  modifier: Modifier;
  /** Tên miền đã tắt; tính cả tên miền con. */
  disabledHosts: string[];
}

/** Phần cài đặt mà content script được biết (SETTINGS_GET). */
export interface PageSettings {
  enabled: boolean;
  modifier: Modifier;
}

export const DEFAULT_SETTINGS: Settings = { enabled: true, modifier: 'shift', disabledHosts: [] };

export function settingsForHost(stored: Partial<Settings> | undefined, host: string): PageSettings {
  const { enabled, modifier, disabledHosts } = { ...DEFAULT_SETTINGS, ...stored };
  const blocked = disabledHosts.some((domain) => host === domain || host.endsWith(`.${domain}`));
  return { enabled: enabled && !blocked, modifier };
}
