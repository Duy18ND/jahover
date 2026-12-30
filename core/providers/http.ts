import { ProviderError } from './types.ts';

/** Quy đổi lỗi HTTP về mã chuẩn. Không đưa nội dung phản hồi thô vào thông báo để tránh lộ dữ liệu. */
export function errorFromStatus(provider: string, status: number): ProviderError {
  if (status === 401 || status === 403) {
    return new ProviderError('NO_API_KEY', `${provider} từ chối khóa API (HTTP ${status}). Hãy kiểm tra lại khóa trong Cài đặt.`);
  }
  if (status === 429) {
    return new ProviderError('RATE_LIMITED', `${provider} đang hết hạn mức (HTTP 429). Hãy chờ ít phút hoặc đổi model / nguồn AI khác.`);
  }
  if (status >= 500) {
    return new ProviderError('NETWORK', `${provider} đang gặp sự cố (HTTP ${status}). Hãy thử lại sau.`);
  }
  if (status === 404) {
    return new ProviderError('NETWORK', `${provider} không tìm thấy model đã chọn (HTTP 404). Hãy chọn model khác trong Cài đặt.`);
  }
  return new ProviderError('NETWORK', `${provider} từ chối yêu cầu (HTTP ${status}). Kiểm tra tên model và cấu hình.`);
}

function collectErrorSignals(body: unknown): string {
  if (typeof body !== 'object' || body === null) return '';
  const root = body as Record<string, unknown>;
  const err = typeof root.error === 'object' && root.error !== null ? (root.error as Record<string, unknown>) : root;
  const parts: string[] = [];
  for (const key of ['status', 'code', 'type', 'message']) {
    if (typeof err[key] === 'string' || typeof err[key] === 'number') parts.push(String(err[key]));
  }
  if (Array.isArray(err.details)) {
    for (const detail of err.details) {
      if (typeof detail === 'object' && detail !== null) {
        const rec = detail as Record<string, unknown>;
        if (typeof rec.reason === 'string') parts.push(rec.reason);
      }
    }
  }
  return parts.join(' ');
}

/**
 * Phân loại lỗi HTTP dựa trên mã trạng thái và tín hiệu chuẩn trong JSON (ví dụ Gemini trả HTTP 400 cho API_KEY_INVALID).
 * Tuyệt đối chỉ trả thông điệp tĩnh tiếng Việt, không bao giờ ghép chuỗi thô từ phản hồi mạng (NFR-06).
 */
export async function errorFromResponse(
  provider: string,
  response: Response,
  signal?: AbortSignal,
): Promise<ProviderError> {
  const { status } = response;
  if (status === 401 || status === 403) return errorFromStatus(provider, status);

  let signals = '';
  try {
    const body = await response.clone().json();
    signals = collectErrorSignals(body);
  } catch (error) {
    if (isAbort(error, signal)) throw new ProviderError('ABORTED', 'Đã hủy yêu cầu.');
  }

  if (
    /\bAPI_KEY_INVALID\b|\bAPI_KEY_EXPIRED\b|API key not valid|API key expired|invalid[ _-]?api[ _-]?key/i.test(signals)
  ) {
    return new ProviderError(
      'NO_API_KEY',
      `${provider} từ chối khóa API (khóa không hợp lệ hoặc đã hết hạn). Hãy kiểm tra lại khóa trong Cài đặt.`,
    );
  }

  if (status === 429 || /\bRESOURCE_EXHAUSTED\b|quota exceeded|rate[ _-]?limit/i.test(signals)) {
    return new ProviderError(
      'RATE_LIMITED',
      `${provider} đang hết hạn mức cho model này (HTTP ${status}). Hãy đổi sang model khác hoặc chờ hạn mức hồi lại.`,
    );
  }

  if (
    status === 404 ||
    /model[s/].*(not found|no longer available|not supported)|is not found for API version/i.test(signals)
  ) {
    return new ProviderError(
      'NETWORK',
      `${provider} báo model đã chọn không khả dụng (HTTP ${status}). Hãy chọn model khác trong Cài đặt.`,
    );
  }

  return errorFromStatus(provider, status);
}

export function isAbort(error: unknown, signal?: AbortSignal): boolean {
  return signal?.aborted === true || (error instanceof DOMException && error.name === 'AbortError');
}

/** Gọi fetch, đổi lỗi mạng và hủy yêu cầu về ProviderError. */
export async function send(
  provider: string,
  request: typeof fetch,
  url: string,
  init: RequestInit,
): Promise<Response> {
  try {
    return await request(url, init);
  } catch (error) {
    if (isAbort(error, init.signal ?? undefined)) throw new ProviderError('ABORTED', 'Đã hủy yêu cầu.');
    throw new ProviderError('NETWORK', `Không kết nối được tới ${provider}. Kiểm tra mạng hoặc địa chỉ endpoint.`);
  }
}

export async function readJson(provider: string, response: Response, signal?: AbortSignal): Promise<unknown> {
  try {
    return await response.json();
  } catch (error) {
    if (isAbort(error, signal)) throw new ProviderError('ABORTED', 'Đã hủy yêu cầu.');
    throw new ProviderError('BAD_AI_OUTPUT', `${provider} trả về dữ liệu không đọc được.`);
  }
}
