import { lettersOnly, type GrammarResult } from '../../core/grammar/prompt.ts';
import type { EvalSentence } from './sentences.ts';

const KANA = /[\p{Script=Hiragana}\p{Script=Katakana}]/u;
const HAN = /\p{Script=Han}/u;
/** Model nhỏ đôi khi lẫn chữ của ngôn ngữ khác vào lời giải thích. */
const STRAY = /[\p{Script=Hangul}\p{Script=Arabic}\p{Script=Cyrillic}\p{Script=Thai}]/u;

/** Các điểm máy kiểm được; mảng rỗng là đạt. Độ đúng của nghĩa vẫn phải do người chấm. */
export function checkResult(item: EvalSentence, result: GrammarResult): string[] {
  const issues: string[] = [];
  const reading = result.chunks.map((chunk) => chunk.reading).join('');
  for (const expected of item.readings) if (!reading.includes(expected)) issues.push(`cách đọc thiếu ${expected}`);
  for (const chunk of result.chunks) if (!chunk.reading && lettersOnly(chunk.text)) issues.push(`${chunk.text}: cách đọc trống hoặc bị loại`);

  const particles = result.particles.map((entry) => entry.particle.replace(/[～〜~]/g, ''));
  for (const expected of item.particles) if (!particles.includes(expected)) issues.push(`thiếu trợ từ ${expected}`);
  for (const expected of item.patterns) {
    if (!result.patterns.some((entry) => expected.test(entry.pattern))) issues.push(`thiếu mẫu ${expected.source}`);
  }
  for (const key of ['natural', 'literal'] as const) {
    if (KANA.test(result[key]) || HAN.test(result[key])) issues.push(`${key} lẫn chữ Nhật`);
  }
  if (STRAY.test(JSON.stringify(result))) issues.push('lẫn chữ của ngôn ngữ khác');
  return issues;
}
