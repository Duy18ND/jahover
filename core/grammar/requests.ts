import { fail, ok, type MessageResponse } from '../messages.ts';
import type { MessageSenderLike } from '../router.ts';
import type { GrammarSession } from './session.ts';

/** Yêu cầu chờ trong storage.session: background ghi, Side Panel đọc (SRS 5.3). */
export interface GrammarRequest {
  requestId: string;
  sentence: string;
  windowId: number;
  createdAt: number;
}

const PREFIX = 'grammarRequest:';

/** Mỗi cửa sổ một khóa, để hai panel đang mở không cùng gọi AI cho một câu. */
export const requestKey = (windowId: number) => `${PREFIX}${windowId}`;

function asRequest(value: unknown): GrammarRequest | null {
  const request = value as GrammarRequest | undefined;
  return typeof request?.requestId === 'string' && typeof request.sentence === 'string' ? request : null;
}

export interface RequestStore {
  get(key: string | null): Promise<Record<string, unknown>>;
  set(items: Record<string, unknown>): Promise<void>;
  remove(key: string): Promise<void>;
}

export interface GrammarHandlerDeps {
  openPanel: (windowId: number) => Promise<void>;
  store: RequestStore;
}

/** Hai hook GRAMMAR_OPEN / GRAMMAR_CANCEL cho router trong background. */
export function createGrammarHandlers({ openPanel, store }: GrammarHandlerDeps) {
  return {
    onGrammarOpen(sentence: string, sender: MessageSenderLike): Promise<MessageResponse<{ requestId: string }>> {
      const windowId = sender.tab?.windowId;
      if (windowId === undefined) {
        return Promise.resolve(fail('INVALID_INPUT', 'Chỉ mở được Side Panel từ một tab.'));
      }
      // FR-14: phải gọi ngay, trước mọi await, nếu không Chrome coi như mất thao tác bấm.
      const opened = openPanel(windowId);
      const request: GrammarRequest = { requestId: crypto.randomUUID(), sentence, windowId, createdAt: Date.now() };

      return opened
        .then(() => store.set({ [requestKey(windowId)]: request }))
        .then(
          () => ok({ requestId: request.requestId }),
          () => fail('INTERNAL', 'Không mở được Side Panel ngữ pháp.'),
        );
    },

    async onGrammarCancel(requestId: string): Promise<MessageResponse<{ cancelled: boolean }>> {
      const stored = await store.get(null);
      const key = Object.keys(stored).find(
        (name) => name.startsWith(PREFIX) && asRequest(stored[name])?.requestId === requestId,
      );
      if (key) await store.remove(key);
      return ok({ cancelled: key !== undefined });
    },
  };
}

type ChangeListener = (changes: Record<string, { newValue?: unknown }>) => void;

export interface WatchableStore {
  get(key: string): Promise<Record<string, unknown>>;
  onChanged: {
    addListener(listener: ChangeListener): void;
    removeListener(listener: ChangeListener): void;
  };
}

export interface GrammarPanelDeps {
  windowId: number;
  store: WatchableStore;
  session: GrammarSession;
  /** Nguồn sự kiện đóng panel; mặc định là trang Side Panel. */
  page?: Pick<EventTarget, 'addEventListener' | 'removeEventListener'>;
}

/**
 * Nối Side Panel với hàng chờ: nhận câu mới, hủy khi bị GRAMMAR_CANCEL hoặc khi đóng panel.
 * Trả về hàm gỡ.
 */
export function connectGrammarPanel({ windowId, store, session, page = globalThis }: GrammarPanelDeps): () => void {
  const key = requestKey(windowId);
  let changed = false;

  const listener: ChangeListener = (changes) => {
    const change = changes[key];
    if (!change) return;
    changed = true;
    const request = asRequest(change.newValue);
    if (request) session.start(request);
    else session.cancel();
  };
  const close = () => session.cancel();

  // Đăng ký trước khi đọc, để không lỡ yêu cầu được ghi đúng lúc panel đang mở.
  store.onChanged.addListener(listener);
  page.addEventListener('pagehide', close);
  void store.get(key).then((stored) => {
    const request = asRequest(stored[key]);
    if (request && !changed) session.start(request);
  });

  return () => {
    store.onChanged.removeListener(listener);
    page.removeEventListener('pagehide', close);
    session.cancel();
  };
}
