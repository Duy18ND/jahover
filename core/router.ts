import type { JahoverDb } from './db/schema.ts';
import type { DictionaryStatus } from './db/import.ts';
import { findTerms, getKanji, getKanjiBatch, isDictionaryReady, saveWord } from './db/query.ts';
import { lookup } from './japanese/lookup.ts';
import { composePhraseOffline, extractUniqueKanji } from './japanese/study.ts';
import { fail, ok, parseRuntimeMessage, type MessageResponse, type SentenceAiStudyResult } from './messages.ts';
import { settingsForHost, type Settings } from './settings.ts';

export interface MessageSenderLike {
  id?: string;
  tab?: { id?: number; windowId?: number };
}

export interface RouterDeps {
  runtimeId: string;
  db: JahoverDb;
  ensureDictionary: () => Promise<void>;
  getSettings: () => Promise<Partial<Settings> | undefined>;
  /** Tiến trình nạp; content script không tự đọc được storage.local nên phải hỏi qua DICT_ENSURE. */
  getDictionaryStatus?: () => Promise<DictionaryStatus | null>;
  /** Các hook cho M2 (T022 — Side Panel ngữ pháp) & v0.3 (Modal phân tích trực tiếp trên trang). */
  onGrammarOpen?: (sentence: string, sender: MessageSenderLike) => Promise<MessageResponse<{ requestId: string }>>;
  onGrammarCancel?: (requestId: string) => Promise<MessageResponse<{ cancelled: boolean }>>;
  onSentenceAiStudy?: (sentence: string, acceptConsent?: boolean) => Promise<MessageResponse<SentenceAiStudyResult>>;
}

export interface MessageRouter {
  /**
   * Xử lý một thông điệp đến background.
   * Trả `null` nếu `sender.id` không khớp extension (bỏ qua hoàn toàn).
   */
  handle(raw: unknown, sender: MessageSenderLike): Promise<MessageResponse> | null;
  /** Đồng bộ cờ sẵn sàng trong bộ nhớ SW để tránh đọc `meta` lặp lại trên mỗi LOOKUP. */
  setDictionaryReady(ready: boolean): void;
}

/**
 * Tạo bộ định tuyến thông điệp cho Background Service Worker (T016, SRS Chương 7).
 * Mọi thông điệp hợp lệ đều trả phong bì `{ success, data, message, errorCode? }`.
 */
export function createMessageRouter(deps: RouterDeps): MessageRouter {
  let dictReadyCache = false;

  const verifyDictionaryReady = async (): Promise<boolean> => {
    if (dictReadyCache) return true;
    const ready = await isDictionaryReady(deps.db);
    if (ready) dictReadyCache = true;
    return ready;
  };

  const dispatch = async (raw: unknown, sender: MessageSenderLike): Promise<MessageResponse> => {
    const parsed = parseRuntimeMessage(raw);
    if (!parsed.ok) return fail(parsed.errorCode, parsed.message);

    const msg = parsed.message;
    try {
      switch (msg.type) {
        case 'DICT_ENSURE': {
          void deps.ensureDictionary();
          return ok({ started: true as const, status: (await deps.getDictionaryStatus?.()) ?? null });
        }

        case 'SETTINGS_GET': {
          const stored = await deps.getSettings();
          return ok(settingsForHost(stored, msg.host));
        }

        case 'LOOKUP': {
          if (!(await verifyDictionaryReady())) {
            void deps.ensureDictionary();
            return fail('DICT_NOT_READY', 'Từ điển đang được nạp lần đầu, vui lòng thử lại sau giây lát.');
          }
          const result = await lookup(msg.text, (forms) => findTerms(deps.db, forms));
          return ok(result);
        }

        case 'KANJI_GET': {
          if (!(await verifyDictionaryReady())) {
            void deps.ensureDictionary();
            return fail('DICT_NOT_READY', 'Từ điển đang được nạp lần đầu, vui lòng thử lại sau giây lát.');
          }
          const record = await getKanji(deps.db, msg.literal);
          return ok(record);
        }

        case 'KANJI_BATCH': {
          if (!(await verifyDictionaryReady())) {
            void deps.ensureDictionary();
            return fail('DICT_NOT_READY', 'Từ điển đang được nạp lần đầu, vui lòng thử lại sau giây lát.');
          }
          const records = await getKanjiBatch(deps.db, msg.literals);
          return ok(records);
        }

        case 'PHRASE_STUDY': {
          if (!(await verifyDictionaryReady())) {
            void deps.ensureDictionary();
            return fail('DICT_NOT_READY', 'Từ điển đang được nạp lần đầu, vui lòng thử lại sau giây lát.');
          }
          const literals = extractUniqueKanji(msg.text);
          const kanji = await getKanjiBatch(deps.db, literals);
          const kanjiMap = new Map(kanji.map((k) => [k.literal, k]));
          const phrase = await composePhraseOffline(msg.text, (forms) => findTerms(deps.db, forms), kanjiMap);
          return ok({ phrase, kanji });
        }

        case 'SENTENCE_AI_STUDY': {
          if (!deps.onSentenceAiStudy) {
            return ok({ status: 'no_key' as const });
          }
          return await deps.onSentenceAiStudy(msg.sentence, msg.acceptConsent);
        }

        case 'WORD_SAVE': {
          const saved = await saveWord(deps.db, {
            term: msg.term,
            reading: msg.reading,
            meaning: msg.meaning,
            sentence: msg.sentence,
            url: msg.url,
          });
          return ok(saved);
        }

        case 'GRAMMAR_OPEN': {
          if (!deps.onGrammarOpen) {
            return fail('ABORTED', 'Chức năng phân tích ngữ pháp chưa được kích hoạt.');
          }
          return await deps.onGrammarOpen(msg.sentence, sender);
        }

        case 'GRAMMAR_CANCEL': {
          if (!deps.onGrammarCancel) {
            return ok({ cancelled: false });
          }
          return await deps.onGrammarCancel(msg.requestId);
        }
      }
    } catch {
      // Không rò rỉ stack trace hoặc thông tin nội bộ ra content script (NFR-06).
      return fail('INTERNAL', 'Không thể xử lý yêu cầu lúc này.');
    }
  };

  return {
    handle(raw: unknown, sender: MessageSenderLike) {
      if (sender.id !== deps.runtimeId) return null;
      return dispatch(raw, sender);
    },
    setDictionaryReady(ready: boolean) {
      dictReadyCache = ready;
    },
  };
}
