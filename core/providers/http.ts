import { ProviderError } from './types.ts';

/** Quy đổi lỗi HTTP về mã chuẩn. Không đưa nội dung phản hồi thô vào thông báo để tránh lộ dữ liệu. */
export function errorFromStatus(provider: string, status: number): ProviderError {
  if (status === 401 || status === 403) {
    return new ProviderError('NO_API_KEY', `${provider} từ chối khóa API (HTTP ${status}). Hãy kiểm tra lại khóa trong Cài đặt.`);
  }
  if (status === 429) {
    return new ProviderError('RATE_LIMITED', `${provider} đang hết hạn mức (HTTP 429). Hãy chờ ít phút hoặc đổi nguồn AI.`);
  }
  if (status >= 500) {
    return new ProviderError('NETWORK', `${provider} đang gặp sự cố (HTTP ${status}). Hãy thử lại sau.`);
  }
  return new ProviderError('NETWORK', `${provider} từ chối yêu cầu (HTTP ${status}). Kiểm tra tên model và cấu hình.`);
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
