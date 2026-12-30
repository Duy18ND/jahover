import type { KanjiRecord } from '../tools/data-pipeline/types.ts';
import type { DictionaryStatus } from './db/import.ts';
import type { GrammarResult } from './grammar/prompt.ts';
import type { LookupResult } from './japanese/lookup.ts';
import type { PhraseOfflineStudy } from './japanese/study.ts';
import type { PageSettings } from './settings.ts';
import { sanitizeSourceUrl } from './notebook.ts';

/** Các mã lỗi chuẩn theo SRS Chương 7, cộng thêm INVALID_INPUT cho kiểm đầu vào. */
export type ErrorCode =
  | 'DICT_NOT_READY'
  | 'TEXT_TOO_LONG'
  | 'NO_API_KEY'
  | 'RATE_LIMITED'
  | 'NETWORK'
  | 'BAD_AI_OUTPUT'
  | 'ABORTED'
  | 'INVALID_INPUT'
  | 'INTERNAL';

/** Phong bì phản hồi thống nhất giữa các thành phần (SRS Chương 7). */
export type MessageResponse<T = unknown> =
  | { success: true; data: T; message: string }
  | { success: false; data: null; message: string; errorCode: ErrorCode };

export const ok = <T>(data: T, message = ''): MessageResponse<T> => ({
  success: true,
  data,
  message,
});

export const fail = (errorCode: ErrorCode, message: string): MessageResponse<never> => ({
  success: false,
  data: null,
  message,
  errorCode,
});

export interface SaveWordPayload {
  term: string;
  reading: string;
  meaning: string;
  sentence: string;
  url: string;
}

export interface SaveWordResult {
  id: number;
  updated: boolean;
}

export interface PhraseStudyResult {
  phrase: PhraseOfflineStudy;
  kanji: KanjiRecord[];
}

export type SentenceAiStudyResult =
  | { status: 'ok'; result: GrammarResult; sourceLabel: string; cached: boolean }
  | { status: 'no_key' }
  | { status: 'needs_consent'; destination: string }
  | { status: 'error'; errorCode: ErrorCode; message: string };

export type RuntimeMessage =
  | { type: 'LOOKUP'; text: string }
  | { type: 'KANJI_GET'; literal: string }
  | { type: 'KANJI_BATCH'; literals: string[] }
  | { type: 'PHRASE_STUDY'; text: string }
  | { type: 'SENTENCE_AI_STUDY'; sentence: string; acceptConsent?: boolean }
  | { type: 'GRAMMAR_OPEN'; sentence: string }
  | { type: 'GRAMMAR_CANCEL'; requestId: string }
  | ({ type: 'WORD_SAVE' } & SaveWordPayload)
  | { type: 'SETTINGS_GET'; host: string }
  | { type: 'DICT_ENSURE' };

export interface MessageResultMap {
  LOOKUP: LookupResult;
  KANJI_GET: KanjiRecord | null;
  KANJI_BATCH: KanjiRecord[];
  PHRASE_STUDY: PhraseStudyResult;
  SENTENCE_AI_STUDY: SentenceAiStudyResult;
  GRAMMAR_OPEN: { requestId: string };
  GRAMMAR_CANCEL: { cancelled: boolean };
  WORD_SAVE: SaveWordResult;
  SETTINGS_GET: PageSettings;
  DICT_ENSURE: { started: true; status: DictionaryStatus | null };
}

export const MAX_LOOKUP_INPUT = 200;
export const MAX_KANJI_BATCH = 40;
export const MAX_GRAMMAR_SENTENCE = 500;
const MAX_HOST_LENGTH = 255;
const MAX_REQUEST_ID_LENGTH = 128;
const MAX_TERM_LENGTH = 100;
const MAX_READING_LENGTH = 200;
const MAX_MEANING_LENGTH = 2000;
const MAX_SENTENCE_LENGTH = 1000;
const MAX_URL_LENGTH = 2048;

export type ParseResult =
  | { ok: true; message: RuntimeMessage }
  | { ok: false; errorCode: ErrorCode; message: string };

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function isSafeHttpUrl(raw: string): boolean {
  if (raw === '') return true;
  if (raw.length > MAX_URL_LENGTH) return false;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function invalid(message: string): ParseResult {
  return { ok: false, errorCode: 'INVALID_INPUT', message };
}

/**
 * Kiểm tra kiểu dữ liệu và giới hạn kích thước của mọi thông điệp runtime
 * trước khi background xử lý (SRS Chương 7, NFR-06).
 */
export function parseRuntimeMessage(raw: unknown): ParseResult {
  if (!isPlainRecord(raw) || typeof raw.type !== 'string') {
    return invalid('Thông điệp không hợp lệ.');
  }

  switch (raw.type) {
    case 'LOOKUP': {
      if (typeof raw.text !== 'string' || raw.text.length === 0) {
        return invalid('Thiếu chuỗi cần tra (text).');
      }
      if (raw.text.length > MAX_LOOKUP_INPUT) {
        return invalid(`Chuỗi tra cứu vượt quá ${MAX_LOOKUP_INPUT} ký tự.`);
      }
      return { ok: true, message: { type: 'LOOKUP', text: raw.text } };
    }

    case 'KANJI_GET': {
      if (typeof raw.literal !== 'string' || [...raw.literal].length !== 1) {
        return invalid('KANJI_GET yêu cầu đúng một ký tự.');
      }
      return { ok: true, message: { type: 'KANJI_GET', literal: raw.literal } };
    }

    case 'KANJI_BATCH': {
      if (!Array.isArray(raw.literals) || raw.literals.length > MAX_KANJI_BATCH) {
        return invalid(`KANJI_BATCH yêu cầu mảng tối đa ${MAX_KANJI_BATCH} ký tự.`);
      }
      const literals: string[] = [];
      for (const item of raw.literals) {
        if (typeof item !== 'string' || [...item].length !== 1) {
          return invalid('Mỗi phần tử trong KANJI_BATCH phải là đúng một ký tự.');
        }
        literals.push(item);
      }
      return { ok: true, message: { type: 'KANJI_BATCH', literals } };
    }

    case 'PHRASE_STUDY': {
      if (typeof raw.text !== 'string' || raw.text.trim().length === 0) {
        return invalid('Thiếu cụm hoặc câu cần phân tích offline.');
      }
      if ([...raw.text].length > MAX_GRAMMAR_SENTENCE) {
        return {
          ok: false,
          errorCode: 'TEXT_TOO_LONG',
          message: `Đoạn chọn vượt quá giới hạn ${MAX_GRAMMAR_SENTENCE} ký tự.`,
        };
      }
      return { ok: true, message: { type: 'PHRASE_STUDY', text: raw.text } };
    }

    case 'SENTENCE_AI_STUDY': {
      if (typeof raw.sentence !== 'string' || raw.sentence.trim().length === 0) {
        return invalid('Thiếu câu tiếng Nhật cần phân tích.');
      }
      if ([...raw.sentence].length > MAX_GRAMMAR_SENTENCE) {
        return {
          ok: false,
          errorCode: 'TEXT_TOO_LONG',
          message: `Đoạn chọn vượt quá giới hạn ${MAX_GRAMMAR_SENTENCE} ký tự.`,
        };
      }
      return {
        ok: true,
        message: {
          type: 'SENTENCE_AI_STUDY',
          sentence: raw.sentence,
          ...(raw.acceptConsent === true ? { acceptConsent: true } : {}),
        },
      };
    }

    case 'GRAMMAR_OPEN': {
      if (typeof raw.sentence !== 'string' || raw.sentence.trim().length === 0) {
        return invalid('Thiếu câu tiếng Nhật cần phân tích.');
      }
      if ([...raw.sentence].length > MAX_GRAMMAR_SENTENCE) {
        return {
          ok: false,
          errorCode: 'TEXT_TOO_LONG',
          message: `Đoạn chọn vượt quá giới hạn ${MAX_GRAMMAR_SENTENCE} ký tự.`,
        };
      }
      return { ok: true, message: { type: 'GRAMMAR_OPEN', sentence: raw.sentence } };
    }

    case 'GRAMMAR_CANCEL': {
      if (
        typeof raw.requestId !== 'string' ||
        raw.requestId.trim().length === 0 ||
        raw.requestId.length > MAX_REQUEST_ID_LENGTH
      ) {
        return invalid('Mã yêu cầu (requestId) không hợp lệ.');
      }
      return { ok: true, message: { type: 'GRAMMAR_CANCEL', requestId: raw.requestId } };
    }

    case 'WORD_SAVE': {
      const { term, reading, meaning, sentence, url } = raw;
      if (
        typeof term !== 'string' ||
        typeof reading !== 'string' ||
        typeof meaning !== 'string' ||
        typeof sentence !== 'string' ||
        typeof url !== 'string'
      ) {
        return invalid('WORD_SAVE yêu cầu đủ các trường chuỗi.');
      }
      const cleanTerm = term.trim();
      const cleanReading = reading.trim();
      if (!cleanTerm || cleanTerm.length > MAX_TERM_LENGTH) {
        return invalid('Từ vựng cần lưu không hợp lệ.');
      }
      if (cleanReading.length > MAX_READING_LENGTH) {
        return invalid('Cách đọc quá dài.');
      }
      if (meaning.length > MAX_MEANING_LENGTH) {
        return invalid('Nghĩa quá dài.');
      }
      if (sentence.length > MAX_SENTENCE_LENGTH) {
        return invalid('Câu ngữ cảnh quá dài.');
      }
      if (!isSafeHttpUrl(url.trim())) {
        return invalid('URL nguồn chỉ chấp nhận http:// hoặc https://.');
      }
      return {
        ok: true,
        message: {
          type: 'WORD_SAVE',
          term: cleanTerm,
          reading: cleanReading,
          meaning: meaning.trim(),
          sentence: sentence.trim(),
          url: sanitizeSourceUrl(url.trim()),
        },
      };
    }

    case 'SETTINGS_GET': {
      if (typeof raw.host !== 'string' || raw.host.length > MAX_HOST_LENGTH) {
        return invalid('Tên miền (host) không hợp lệ.');
      }
      return { ok: true, message: { type: 'SETTINGS_GET', host: raw.host } };
    }

    case 'DICT_ENSURE':
      return { ok: true, message: { type: 'DICT_ENSURE' } };

    default:
      return invalid(`Loại thông điệp không được hỗ trợ: ${raw.type}`);
  }
}
