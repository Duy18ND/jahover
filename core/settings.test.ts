import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SETTINGS,
  normalizeSettings,
  settingsForHost,
  validateDomainInput,
} from './settings.ts';

describe('settingsForHost', () => {
  it('mặc định bật với phím Shift', () => {
    expect(settingsForHost(undefined, 'qiita.com')).toEqual({ enabled: true, modifier: 'shift' });
  });

  it('tắt theo tên miền và tên miền con, không nhầm tên có đuôi giống', () => {
    const stored = { disabledHosts: ['nhk.or.jp'], modifier: 'alt' as const };
    expect(settingsForHost(stored, 'nhk.or.jp').enabled).toBe(false);
    expect(settingsForHost(stored, 'www3.nhk.or.jp').enabled).toBe(false);
    expect(settingsForHost(stored, 'notnhk.or.jp')).toEqual({ enabled: true, modifier: 'alt' });
  });

  it('tắt toàn cục', () => {
    expect(settingsForHost({ enabled: false }, 'qiita.com').enabled).toBe(false);
  });
});

describe('validateDomainInput & normalizeSettings', () => {
  it('chấp nhận tên miền chuẩn, chuẩn hóa về chữ thường và bỏ dấu chấm cuối', () => {
    expect(validateDomainInput('  NHK.OR.JP. ')).toEqual({ ok: true, domain: 'nhk.or.jp' });
    expect(validateDomainInput('internal.company.com')).toEqual({
      ok: true,
      domain: 'internal.company.com',
    });
    expect(validateDomainInput('localhost')).toEqual({ ok: true, domain: 'localhost' });
  });

  it.each(['', '   ', 'https://nhk.or.jp', 'nhk.or.jp/news', 'example.com:8080', 'bad domain.com', 'nodot'])(
    'từ chối đầu vào không hợp lệ: %s',
    (raw) => {
      expect(validateDomainInput(raw).ok).toBe(false);
    },
  );

  it('chuẩn hóa settings từ storage, lọc trùng tên miền và giữ theme hợp lệ', () => {
    expect(normalizeSettings(undefined)).toEqual(DEFAULT_SETTINGS);
    expect(
      normalizeSettings({
        enabled: false,
        modifier: 'ctrl',
        theme: 'dark',
        disabledHosts: ['NHK.or.jp', 'nhk.or.jp', 'https://invalid.url', 'docs.google.com'],
      }),
    ).toEqual({
      enabled: false,
      modifier: 'ctrl',
      theme: 'dark',
      disabledHosts: ['nhk.or.jp', 'docs.google.com'],
    });
    expect(normalizeSettings({ theme: 'neon', modifier: 'meta' })).toEqual(DEFAULT_SETTINGS);
  });
});
