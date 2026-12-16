import { describe, expect, it } from 'vitest';
import { settingsForHost } from './settings.ts';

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
