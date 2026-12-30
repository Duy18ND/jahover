import type { JahoverDb } from '../db/schema.ts';
import type { AIProvider } from '../providers/types.ts';
import { grammarCacheKey, normalizeSentence, readGrammarCache, writeGrammarCache } from './cache.ts';

/** Lời nhắc và bộ kiểm lược đồ do T021 cung cấp. */
export interface GrammarPrompt<T> {
  /** Đổi lời nhắc hoặc lược đồ thì tăng số này để bỏ cache cũ. */
  version: string;
  system: string;
  /** Tin nhắn gửi AI cho một câu. */
  user(sentence: string): string;
  schema: Record<string, unknown>;
  /** Trả `null` khi văn bản không đúng lược đồ hoặc không khớp câu gốc. */
  parse(text: string, sentence: string): T | null;
}

export type GrammarOutcome<T> =
  | { kind: 'structured'; result: T; model: string; cached: boolean }
  /** AI trả sai lược đồ cả hai lần: hiện văn bản thô, không lưu cache (FR-18). */
  | { kind: 'raw'; text: string; model: string };

export interface GrammarAnalyzerDeps<T> {
  db: JahoverDb;
  provider: AIProvider;
  model: string;
  prompt: GrammarPrompt<T>;
}

export type GrammarAnalyze<T> = (sentence: string, signal: AbortSignal) => Promise<GrammarOutcome<T>>;

export function createGrammarAnalyzer<T>({ db, provider, model, prompt }: GrammarAnalyzerDeps<T>): GrammarAnalyze<T> {
  return async (sentence, signal) => {
    const hash = await grammarCacheKey(sentence, model, prompt.version);
    // Cache hỏng hoặc đầy không được chặn việc phân tích.
    const hit = await readGrammarCache(db, hash).catch(() => null);
    if (hit) return { kind: 'structured', result: hit.result as T, model: hit.model, cached: true };

    const ask = () => {
      signal.throwIfAborted();
      return provider.complete({ system: prompt.system, user: prompt.user(sentence), schema: prompt.schema, signal });
    };

    let reply = await ask();
    let result = prompt.parse(reply.text, sentence);
    if (result === null) {
      reply = await ask();
      result = prompt.parse(reply.text, sentence);
      if (result === null) return { kind: 'raw', text: reply.text, model };
    }

    const activeModel = reply.model || model;
    const now = Date.now();
    await writeGrammarCache(db, {
      hash,
      sentence: normalizeSentence(sentence),
      result,
      model: activeModel,
      promptVersion: prompt.version,
      createdAt: now,
      lastUsed: now,
    }).catch(() => {});
    return { kind: 'structured', result, model: activeModel, cached: false };
  };
}
