export type Modifier = 'shift' | 'alt' | 'ctrl' | 'none';
export type ThemePreference = 'system' | 'light' | 'dark';

export const SETTINGS_STORAGE_KEY = 'settings';

const MODIFIERS: readonly Modifier[] = ['shift', 'alt', 'ctrl', 'none'];
const THEMES: readonly ThemePreference[] = ['system', 'light', 'dark'];

/** Lưu trong chrome.storage.local, khóa `settings`. Tuyệt đối không chứa API key. */
export interface Settings {
  enabled: boolean;
  modifier: Modifier;
  /** Tên miền đã tắt; tính cả tên miền con. */
  disabledHosts: string[];
  /** Ghi đè giao diện; `system` đi theo hệ điều hành. */
  theme: ThemePreference;
}

/** Phần cài đặt mà content script được biết (SETTINGS_GET). */
export interface PageSettings {
  enabled: boolean;
  modifier: Modifier;
}

export const DEFAULT_SETTINGS: Settings = {
  enabled: true,
  modifier: 'shift',
  disabledHosts: [],
  theme: 'system',
};

const DOMAIN_LABEL = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

export type DomainValidationResult =
  | { ok: true; domain: string }
  | { ok: false; error: string };

/** Chuẩn hóa và kiểm tra tên miền cho danh sách tắt extension (FR-22). */
export function validateDomainInput(raw: string): DomainValidationResult {
  const trimmed = raw.trim().toLowerCase().replace(/\.+$/, '');
  if (!trimmed) {
    return { ok: false, error: 'Hãy nhập tên miền cần tắt (ví dụ: nhk.or.jp).' };
  }
  if (trimmed.includes('://') || trimmed.includes('/') || trimmed.includes(':') || /\s/.test(trimmed)) {
    return {
      ok: false,
      error: 'Chỉ nhập tên miền (ví dụ: example.com), không kèm https://, cổng hay đường dẫn.',
    };
  }
  if (trimmed.length > 253) {
    return { ok: false, error: 'Tên miền quá dài (tối đa 253 ký tự).' };
  }
  if (trimmed === 'localhost') {
    return { ok: true, domain: 'localhost' };
  }
  const labels = trimmed.split('.');
  if (labels.length < 2 || labels.some((label) => !DOMAIN_LABEL.test(label))) {
    return { ok: false, error: 'Tên miền không hợp lệ. Ví dụ hợp lệ: nhk.or.jp, docs.google.com.' };
  }
  return { ok: true, domain: trimmed };
}

export function normalizeSettings(raw: unknown): Settings {
  const input = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};
  const enabled = typeof input.enabled === 'boolean' ? input.enabled : DEFAULT_SETTINGS.enabled;
  const modifier = MODIFIERS.includes(input.modifier as Modifier)
    ? (input.modifier as Modifier)
    : DEFAULT_SETTINGS.modifier;
  const theme = THEMES.includes(input.theme as ThemePreference)
    ? (input.theme as ThemePreference)
    : DEFAULT_SETTINGS.theme;

  const hosts = Array.isArray(input.disabledHosts)
    ? Array.from(
        new Set(
          input.disabledHosts
            .filter((item): item is string => typeof item === 'string')
            .map((item) => validateDomainInput(item))
            .filter((res): res is { ok: true; domain: string } => res.ok)
            .map((res) => res.domain),
        ),
      )
    : [];

  return { enabled, modifier, disabledHosts: hosts, theme };
}

export function settingsForHost(stored: Partial<Settings> | undefined, host: string): PageSettings {
  const { enabled, modifier, disabledHosts } = { ...DEFAULT_SETTINGS, ...stored };
  const blocked = disabledHosts.some((domain) => host === domain || host.endsWith(`.${domain}`));
  return { enabled: enabled && !blocked, modifier };
}

/** Mục trong `disabledHosts` đang chặn `hostname` (chính nó hoặc tên miền cha), hoặc null. */
export function matchingDisabledHost(disabledHosts: readonly string[], hostname: string): string | null {
  const host = hostname.trim().toLowerCase();
  return disabledHosts.find((domain) => host === domain || host.endsWith(`.${domain}`)) ?? null;
}

/**
 * Bật/tắt extension cho `hostname`: nếu đang bị chặn (kể cả bởi tên miền cha) thì gỡ đúng mục khớp,
 * nếu chưa thì thêm chính `hostname`. Trả mảng mới, không sửa mảng gốc.
 */
export function toggleHostDisabled(disabledHosts: readonly string[], hostname: string): string[] {
  const matched = matchingDisabledHost(disabledHosts, hostname);
  if (matched) return disabledHosts.filter((domain) => domain !== matched);
  const checked = validateDomainInput(hostname);
  return checked.ok ? [...disabledHosts, checked.domain] : [...disabledHosts];
}
