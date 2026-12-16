/**
 * Dịch nhanh cục bộ trong ngữ cảnh cửa sổ bằng Chrome Translator API (FR-13, SRS 7.2).
 * Nếu trình duyệt chưa hỗ trợ hoặc chưa sẵn sàng, trả trạng thái `unavailable`
 * để UI hỏi người dùng — tuyệt đối không tự gửi câu ra dịch vụ bên ngoài.
 */

interface DownloadProgressEvent {
  loaded?: number;
}

interface TranslatorMonitor {
  addEventListener(type: 'downloadprogress', listener: (event: DownloadProgressEvent) => void): void;
}

interface ChromeTranslatorInstance {
  translate(input: string, options?: { signal?: AbortSignal }): Promise<string>;
  destroy?: () => void;
}

interface ChromeTranslatorStatic {
  availability(options: { sourceLanguage: string; targetLanguage: string }): Promise<string>;
  create(options: {
    sourceLanguage: string;
    targetLanguage: string;
    signal?: AbortSignal;
    monitor?: (monitor: TranslatorMonitor) => void;
  }): Promise<ChromeTranslatorInstance>;
}

export type QuickTranslateResult =
  | { ok: true; text: string; source: 'Chrome Translator' }
  | { ok: false; reason: 'unavailable' | 'aborted' | 'error'; message: string };

function getTranslatorApi(): ChromeTranslatorStatic | null {
  const api = (globalThis as unknown as { Translator?: ChromeTranslatorStatic }).Translator;
  if (!api || typeof api.availability !== 'function' || typeof api.create !== 'function') {
    return null;
  }
  return api;
}

export async function translateLocally(
  text: string,
  signal?: AbortSignal,
  onProgress?: (percent: number) => void,
): Promise<QuickTranslateResult> {
  if (typeof globalThis.isSecureContext === 'boolean' && !globalThis.isSecureContext) {
    return {
      ok: false,
      reason: 'unavailable',
      message: 'Chrome Translator API chỉ hoạt động trên trang HTTPS (hoặc localhost); trang hiện tại đang dùng HTTP.',
    };
  }

  const api = getTranslatorApi();
  if (!api) {
    return {
      ok: false,
      reason: 'unavailable',
      message: 'Trình duyệt hiện tại chưa hỗ trợ Chrome Translator API cục bộ (ja → vi).',
    };
  }

  let translator: ChromeTranslatorInstance | null = null;
  try {
    const availability = await api.availability({ sourceLanguage: 'ja', targetLanguage: 'vi' });
    if (availability === 'unavailable' || availability === 'no') {
      return {
        ok: false,
        reason: 'unavailable',
        message: 'Model dịch cục bộ ja → vi chưa khả dụng trên trình duyệt này.',
      };
    }

    translator = await api.create({
      sourceLanguage: 'ja',
      targetLanguage: 'vi',
      signal,
      monitor(monitor) {
        if (!onProgress) return;
        monitor.addEventListener('downloadprogress', (event) => {
          if (typeof event.loaded === 'number' && Number.isFinite(event.loaded)) {
            const pct = Math.max(0, Math.min(100, Math.round(event.loaded * 100)));
            onProgress(pct);
          }
        });
      },
    });
    const translated = (await translator.translate(text, { signal })).trim();
    if (!translated) {
      return { ok: false, reason: 'error', message: 'Không nhận được bản dịch từ Chrome Translator.' };
    }
    return { ok: true, text: translated, source: 'Chrome Translator' };
  } catch (error) {
    if (signal?.aborted || (error instanceof DOMException && error.name === 'AbortError')) {
      return { ok: false, reason: 'aborted', message: 'Đã hủy dịch nhanh.' };
    }
    return {
      ok: false,
      reason: 'unavailable',
      message: 'Chrome Translator API chưa sẵn sàng. Bạn có thể dùng nguồn AI ở Side Panel.',
    };
  } finally {
    translator?.destroy?.();
  }
}
