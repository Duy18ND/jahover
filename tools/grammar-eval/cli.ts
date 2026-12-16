// Chạy bộ 30 câu qua đúng prompt và bộ kiểm mà extension dùng (T021).
//   npm run eval:grammar -- [--model <tên>] [--provider gemini|groq|openrouter|ollama] [--only E01,E06]
// Kết quả lưu ở data/grammar-eval/<model>.jsonl; chạy lại lệnh cũ để làm tiếp câu còn thiếu.
// Key lấy từ .env: GEMINI_API_KEY, GROQ_API_KEY, OPENROUTER_API_KEY.
import { existsSync } from 'node:fs';
import { appendFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs, parseEnv } from 'node:util';
import { grammarPrompt, type GrammarResult } from '../../core/grammar/prompt.ts';
import { createAIProvider, ProviderError, type ProviderId } from '../../core/providers/index.ts';
import { checkResult } from './check.ts';
import { SENTENCES } from './sentences.ts';

interface Row {
  id: string;
  promptVersion: string;
  model: string;
  ms: number;
  /** 1 là đúng ngay lần đầu; `result` null là sai cả hai lần. */
  attempts: number;
  result: GrammarResult | null;
  rejected: string[];
}

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const OUT = join(ROOT, 'data', 'grammar-eval');
const { values } = parseArgs({
  options: {
    provider: { type: 'string', default: 'gemini' },
    model: { type: 'string', default: 'gemini-flash-lite-latest' },
    only: { type: 'string' },
  },
});

const envFile = join(ROOT, '.env');
const env = { ...process.env, ...(existsSync(envFile) ? parseEnv(await readFile(envFile, 'utf8')) : {}) };
const provider = createAIProvider({
  provider: values.provider as ProviderId,
  model: values.model,
  apiKey: env[`${values.provider.toUpperCase()}_API_KEY`],
});

const name = join(OUT, values.model.replace(/[^\w.-]/g, '_'));
await mkdir(OUT, { recursive: true });
const rows = new Map<string, Row>();
if (existsSync(`${name}.jsonl`)) {
  for (const line of (await readFile(`${name}.jsonl`, 'utf8')).split('\n').filter(Boolean)) {
    const row = JSON.parse(line) as Row;
    if (row.promptVersion === grammarPrompt.version) rows.set(row.id, row);
  }
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
/** Chỉ chờ rồi thử lại một lần khi lỗi mạng hoặc quá số lượt mỗi phút; vẫn lỗi thì dừng hẳn. */
async function complete(user: string) {
  const ask = async () => {
    const started = Date.now();
    const reply = await provider.complete({
      system: grammarPrompt.system,
      user,
      schema: grammarPrompt.schema,
      signal: AbortSignal.timeout(180_000),
    });
    return { ...reply, ms: Date.now() - started };
  };
  try {
    return await ask();
  } catch (error) {
    if (!(error instanceof ProviderError) || error.errorCode === 'NO_API_KEY') throw error;
    console.log(`  ${error.message} Chờ 60 giây rồi thử lại.`);
    await sleep(60_000);
    return await ask();
  }
}

const only = values.only?.split(',');
const chosen = SENTENCES.filter((item) => !only || only.includes(item.id));
try {
  for (const item of chosen.filter(({ id }) => !rows.has(id))) {
    const row: Row = { id: item.id, promptVersion: grammarPrompt.version, model: values.model, ms: 0, attempts: 0, result: null, rejected: [] };
    while (row.attempts < 2 && !row.result) {
      const reply = await complete(grammarPrompt.user(item.text));
      row.ms += reply.ms;
      row.model = reply.model;
      row.attempts++;
      row.result = grammarPrompt.parse(reply.text, item.text);
      if (!row.result) row.rejected.push(reply.text);
    }
    rows.set(item.id, row);
    await appendFile(`${name}.jsonl`, `${JSON.stringify(row)}\n`);
    console.log(`  ${item.id} ${row.ms}ms ${row.result ? `hợp lệ (lần ${row.attempts})` : 'KHÔNG HỢP LỆ'}`);
  }
} catch (error) {
  if (!(error instanceof ProviderError)) throw error;
  console.error(`${error.message}\nPhần đã chạy được giữ lại; chạy lại lệnh này để làm tiếp.`);
  process.exitCode = 1;
}

const done = SENTENCES.flatMap((item) => (rows.has(item.id) ? [{ item, row: rows.get(item.id)! }] : []));
const valid = done.filter(({ row }) => row.result);
const clean = valid.filter(({ item, row }) => checkResult(item, row.result!).length === 0);
const times = done.map(({ row }) => row.ms).sort((a, b) => a - b);
const summary = [
  `Đã chạy ${done.length}/${SENTENCES.length} câu`,
  `JSON hợp lệ ${valid.length}/${done.length} (đúng ngay lần đầu ${valid.filter(({ row }) => row.attempts === 1).length})`,
  `qua hết kiểm máy ${clean.length}/${done.length}`,
  `thời gian trung vị ${((times[Math.floor(times.length / 2)] ?? 0) / 1000).toFixed(1)} giây, lâu nhất ${((times.at(-1) ?? 0) / 1000).toFixed(1)} giây`,
].join(' · ');

const report = done.map(({ item, row }) => {
  const head = `## ${item.id} · ${item.level}\n\n**${item.text}**\n\n- Phải đúng: ${item.key}\n`;
  if (!row.result) return `${head}- KHÔNG HỢP LỆ\n`;
  const { natural, literal, chunks, particles, patterns, nuance } = row.result;
  const issues = checkResult(item, row.result);
  return [
    `${head}- Kiểm máy: ${issues.length ? issues.join('; ') : 'đạt'}`,
    `- Tự nhiên: ${natural}`,
    `- Sát nghĩa: ${literal}`,
    `- Cụm: ${chunks.map((chunk) => `${chunk.text}[${chunk.reading}] ${chunk.role}`).join(' | ')}`,
    ...particles.map((entry) => `- Trợ từ ${entry.particle}: ${entry.function}`),
    ...patterns.map((entry) => `- Mẫu ${entry.pattern} (${entry.jlpt ?? '–'}): ${entry.meaning}. ${entry.explanation}`),
    `- Sắc thái: ${nuance}\n`,
  ].join('\n');
});
await writeFile(`${name}.md`, `# Đánh giá prompt ngữ pháp v${grammarPrompt.version} · ${values.model}\n\n${summary}\n\n${report.join('\n')}`);
console.log(summary);
for (const { item, row } of done) {
  const issues = row.result ? checkResult(item, row.result) : ['không hợp lệ'];
  if (issues.length) console.log(`  ${item.id}: ${issues.join('; ')}`);
}
