import type { ErrorCode } from '../messages.ts';
import { ProviderError } from '../providers/types.ts';
import type { GrammarAnalyze, GrammarOutcome } from './analyze.ts';
import { normalizeSentence } from './cache.ts';
import type { GrammarRequest } from './requests.ts';

export type GrammarState<T> =
  | { status: 'idle' }
  | { status: 'loading'; requestId: string; sentence: string }
  | { status: 'done'; requestId: string; sentence: string; outcome: GrammarOutcome<T> }
  | { status: 'error'; requestId: string; sentence: string; errorCode: ErrorCode; message: string };

export interface GrammarSession {
  start(request: GrammarRequest): void;
  cancel(): void;
}

interface Running {
  key: string;
  requestId: string;
  controller: AbortController;
}

/** Giữ tối đa một yêu cầu AI đang chạy trong Side Panel (FR-17). */
export function createGrammarSession<T>(
  analyze: GrammarAnalyze<T>,
  onState: (state: GrammarState<T>) => void,
): GrammarSession {
  let running: Running | null = null;

  const run = async (current: Running, sentence: string) => {
    try {
      const outcome = await analyze(sentence, current.controller.signal);
      if (running !== current) return;
      running = null;
      onState({ status: 'done', requestId: current.requestId, sentence, outcome });
    } catch (error) {
      // Yêu cầu đã bị thay hoặc hủy thì kết quả của nó không còn ý nghĩa.
      if (running !== current) return;
      running = null;
      const known = error instanceof ProviderError;
      onState({
        status: 'error',
        requestId: current.requestId,
        sentence,
        errorCode: known ? error.errorCode : 'INTERNAL',
        message: known ? error.message : 'Không phân tích được câu này. Hãy thử lại.',
      });
    }
  };

  return {
    start({ requestId, sentence }) {
      const key = normalizeSentence(sentence);
      // Bấm lại đúng câu đang chạy: chờ tiếp, không gọi AI lần hai.
      if (running?.key === key) {
        running.requestId = requestId;
        onState({ status: 'loading', requestId, sentence });
        return;
      }
      running?.controller.abort();
      running = { key, requestId, controller: new AbortController() };
      onState({ status: 'loading', requestId, sentence });
      void run(running, sentence);
    },
    cancel() {
      if (!running) return;
      running.controller.abort();
      running = null;
      onState({ status: 'idle' });
    },
  };
}
