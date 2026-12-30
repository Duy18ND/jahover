import {
  hasRequiredApiKey,
  needsPrivacyConsent,
  withAcceptedPrivacy,
  type AIConfig,
} from '../../core/aiConfig.ts';
import type { JahoverDb } from '../../core/db/schema.ts';
import { createGrammarAnalyzer, type GrammarAnalyze, type GrammarOutcome } from '../../core/grammar/analyze.ts';
import { grammarCacheKey, type GrammarHistoryItem } from '../../core/grammar/cache.ts';
import { grammarPrompt, type GrammarResult } from '../../core/grammar/prompt.ts';
import { connectGrammarPanel, type GrammarRequest, type WatchableStore } from '../../core/grammar/requests.ts';
import { createGrammarSession, type GrammarSession, type GrammarState } from '../../core/grammar/session.ts';
import type { ErrorCode } from '../../core/messages.ts';
import { createAIProvider } from '../../core/providers/index.ts';
import type { AIProvider, ProviderConfig } from '../../core/providers/types.ts';

export type SidePanelState =
  | { status: 'idle' }
  | { status: 'consent'; requestId: string; sentence: string }
  | { status: 'loading'; requestId: string; sentence: string }
  | { status: 'done'; requestId: string; sentence: string; outcome: GrammarOutcome<GrammarResult> }
  | { status: 'error'; requestId: string; sentence: string; errorCode: ErrorCode; message: string }
  | { status: 'aborted'; requestId: string; sentence: string };

export interface SidePanelControllerDeps {
  db: JahoverDb;
  windowId: number;
  store: WatchableStore;
  initialConfig: AIConfig;
  saveConfig: (config: AIConfig) => Promise<void>;
  onState: (state: SidePanelState) => void;
  /** Cho phép thay nguồn AI trong test; mặc định dùng `createAIProvider`. */
  createProvider?: (config: ProviderConfig) => AIProvider;
  page?: Pick<EventTarget, 'addEventListener' | 'removeEventListener'>;
}

export interface SidePanelController {
  /** Gọi khi người dùng bấm "Đồng ý & Tiếp tục" trên thẻ xác nhận FR-24. */
  acceptPrivacy(): Promise<void>;
  /** Gọi khi người dùng bấm "Hủy yêu cầu" trong lúc đang tải (FR-17). */
  cancelByUser(): void;
  /** Gọi lại phân tích cho câu gần nhất (khi gặp lỗi hoặc sau khi hủy). */
  retry(): void;
  /** Mở lại một câu trong Lịch sử: không gọi AI, vẫn cho phép "Phân tích lại". */
  showCachedEntry(item: GrammarHistoryItem): void;
  /** Bỏ qua cache của câu hiện tại và gọi AI phân tích lại từ đầu. */
  reanalyze(): Promise<void>;
  /** Quay về trạng thái trống sau khi đóng thông báo hủy. */
  dismissAborted(): void;
  /** Cập nhật cấu hình AI trực tiếp khi Trang Cài đặt thay đổi `aiConfig`. */
  updateConfig(config: AIConfig): void;
  /** Gỡ toàn bộ listener và hủy yêu cầu đang chạy. */
  dispose(): void;
}

function fromSessionState(state: GrammarState<GrammarResult>): SidePanelState {
  switch (state.status) {
    case 'idle':
      return { status: 'idle' };
    case 'loading':
      return { status: 'loading', requestId: state.requestId, sentence: state.sentence };
    case 'done':
      return { status: 'done', requestId: state.requestId, sentence: state.sentence, outcome: state.outcome };
    case 'error':
      return {
        status: 'error',
        requestId: state.requestId,
        sentence: state.sentence,
        errorCode: state.errorCode,
        message: state.message,
      };
  }
}

/**
 * Nối đủ `createGrammarAnalyzer` + `grammarPrompt` + `createGrammarSession` + `connectGrammarPanel`,
 * bổ sung cổng xác nhận riêng tư lần đầu (FR-24), hủy bởi người dùng (ABORTED) và phân tích lại bỏ qua cache.
 */
export function createSidePanelController({
  db,
  windowId,
  store,
  initialConfig,
  saveConfig,
  onState,
  createProvider = createAIProvider,
  page,
}: SidePanelControllerDeps): SidePanelController {
  let config = initialConfig;
  let state: SidePanelState = { status: 'idle' };
  let lastRequest: GrammarRequest | null = null;
  let suppressSessionIdle = false;
  let disposed = false;

  const emit = (next: SidePanelState) => {
    if (disposed) return;
    state = next;
    onState(next);
  };

  const analyze: GrammarAnalyze<GrammarResult> = (sentence, signal) => {
    const provider = createProvider(config);
    const run = createGrammarAnalyzer({
      db,
      provider,
      model: config.model,
      prompt: grammarPrompt,
    });
    return run(sentence, signal);
  };

  const innerSession = createGrammarSession<GrammarResult>(analyze, (next) => {
    if (suppressSessionIdle && next.status === 'idle') return;
    emit(fromSessionState(next));
  });

  const cancelInnerQuietly = () => {
    suppressSessionIdle = true;
    try {
      innerSession.cancel();
    } finally {
      suppressSessionIdle = false;
    }
  };

  const startRequest = (request: GrammarRequest) => {
    lastRequest = request;
    // Chỉ hỏi xác nhận riêng tư khi đã có key (nếu thiếu key thì đi thẳng để báo NO_API_KEY).
    if (hasRequiredApiKey(config) && needsPrivacyConsent(config)) {
      cancelInnerQuietly();
      emit({ status: 'consent', requestId: request.requestId, sentence: request.sentence });
      return;
    }
    innerSession.start(request);
  };

  const panelSession: GrammarSession = {
    start(request) {
      startRequest(request);
    },
    cancel() {
      cancelInnerQuietly();
      emit({ status: 'idle' });
    },
  };

  const disconnect = connectGrammarPanel({
    windowId,
    store,
    session: panelSession,
    page,
  });

  return {
    async acceptPrivacy() {
      const next = withAcceptedPrivacy(config);
      config = next;
      await saveConfig(next);
      if (disposed) return;
      if (state.status === 'consent' && lastRequest) {
        innerSession.start(lastRequest);
      }
    },

    cancelByUser() {
      if (state.status !== 'loading') return;
      const { requestId, sentence } = state;
      cancelInnerQuietly();
      emit({ status: 'aborted', requestId, sentence });
    },

    retry() {
      if (!lastRequest) return;
      startRequest({
        ...lastRequest,
        requestId: crypto.randomUUID(),
        createdAt: Date.now(),
      });
    },

    async reanalyze() {
      if (!lastRequest) return;
      const request: GrammarRequest = {
        ...lastRequest,
        requestId: crypto.randomUUID(),
        createdAt: Date.now(),
      };
      if (hasRequiredApiKey(config) && needsPrivacyConsent(config)) {
        lastRequest = request;
        cancelInnerQuietly();
        emit({ status: 'consent', requestId: request.requestId, sentence: request.sentence });
        return;
      }
      const hash = await grammarCacheKey(request.sentence, config.model, grammarPrompt.version);
      await db.grammar_cache.delete(hash).catch(() => {});
      if (disposed) return;
      lastRequest = request;
      innerSession.start(request);
    },

    showCachedEntry(item) {
      cancelInnerQuietly();
      const request: GrammarRequest = {
        requestId: crypto.randomUUID(),
        sentence: item.sentence,
        windowId,
        createdAt: Date.now(),
      };
      lastRequest = request;
      void db.grammar_cache.update(item.hash, { lastUsed: Date.now() }).catch(() => {});
      emit({
        status: 'done',
        requestId: request.requestId,
        sentence: item.sentence,
        outcome: { kind: 'structured', result: item.result, model: item.model, cached: true },
      });
    },

    dismissAborted() {
      if (state.status === 'aborted') {
        emit({ status: 'idle' });
      }
    },

    updateConfig(nextConfig) {
      config = nextConfig;
    },

    dispose() {
      disposed = true;
      suppressSessionIdle = true;
      disconnect();
    },
  };
}
