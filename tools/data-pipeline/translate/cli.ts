// Dịch nghĩa từ điển sang tiếng Việt. Chạy lại lệnh cũ để làm tiếp chỗ dở.
//   npm run translate -- --pilot   mẫu 300 mục (T007) và xuất data/vi/pilot.json để chấm
//   npm run translate -- --all     toàn bộ từ thông dụng và Kanji (T010); xong thì `npm run data` để ghép vào từ điển
// Tùy chọn: --model <tên> --batch <số> --limit <số mục tối đa lần này>. Key đặt ở dòng GEMINI_API_KEY trong file .env.
import { existsSync } from 'node:fs';
import { appendFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs, parseEnv } from 'node:util';
import type { DataMeta, KanjiRecord, TermRecord } from '../types.ts';
import { createGemini, FatalError } from './gemini.ts';
import { sample, selectItems, type Translation } from './items.ts';
import { parseTranslations } from './merge.ts';
import { sourceHash } from './prompt.ts';
import { translateItems } from './run.ts';
import { checkTranslation } from './validate.ts';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const DATA = join(ROOT, 'public', 'data');
const OUT = join(ROOT, 'data', 'vi');
const STORE = join(OUT, 'translations.jsonl');
const PILOT = { terms: 270, kanji: 30, seed: 'T007' };

const { values } = parseArgs({
  options: {
    pilot: { type: 'boolean' },
    all: { type: 'boolean' },
    model: { type: 'string', default: 'gemini-flash-latest' },
    batch: { type: 'string', default: '20' },
    limit: { type: 'string' },
  },
});
const batchSize = Number(values.batch);
const limit = values.limit === undefined ? Infinity : Number(values.limit);
if (values.pilot === values.all || !Number.isInteger(batchSize) || batchSize < 1 || !(limit >= 1)) {
  console.error('Dùng: npm run translate -- --pilot | --all [--model <tên>] [--batch <số>] [--limit <số>]');
  process.exit(2);
}
if (!existsSync(join(DATA, 'meta.json'))) {
  console.error('Chưa có dữ liệu từ điển. Chạy `npm run data` trước.');
  process.exit(2);
}

const readJson = async <T>(path: string) => JSON.parse(await readFile(path, 'utf8')) as T;
const meta = await readJson<DataMeta>(join(DATA, 'meta.json'));
const load = async <T>(files: string[]) => (await Promise.all(files.map((f) => readJson<T[]>(join(DATA, f))))).flat();
const pool = selectItems(await load<TermRecord>(meta.files.terms), await load<KanjiRecord>(meta.files.kanji));
const items = values.pilot
  ? [...sample(pool.terms, PILOT.terms, PILOT.seed), ...sample(pool.kanji, PILOT.kanji, PILOT.seed)]
  : // Kanji ít và được xem nhiều nên dịch trước; từ vựng đã xếp sẵn theo độ thông dụng.
    [...pool.kanji, ...pool.terms];

await mkdir(OUT, { recursive: true });
const store: Map<string, Translation> = existsSync(STORE) ? parseTranslations(await readFile(STORE, 'utf8')) : new Map();
const isDone = (item: (typeof items)[number]) => store.get(item.key)?.source === sourceHash(item);
const todo = items.filter((item) => !isDone(item));
console.log(`${items.length} mục, đã có ${items.length - todo.length}, cần dịch ${todo.length} (${values.model})`);

let failed: { key: string; errors: string[] }[] = [];
if (todo.length) {
  // .env được ưu tiên để thay được key cũ còn nằm trong biến môi trường.
  const envFile = join(ROOT, '.env');
  const local = existsSync(envFile) ? parseEnv(await readFile(envFile, 'utf8')) : {};
  const apiKey = local.GEMINI_API_KEY?.trim() || process.env.GEMINI_API_KEY;
  if (!apiKey) {
    console.error('Thiếu GEMINI_API_KEY. Điền vào file .env ở thư mục gốc.');
    process.exit(2);
  }
  try {
    ({ failed } = await translateItems({
      items: todo.slice(0, limit),
      batchSize,
      translate: createGemini({ apiKey, model: values.model }),
      save: async (rows) => {
        await appendFile(STORE, rows.map((row) => `${JSON.stringify(row)}\n`).join(''));
        for (const row of rows) store.set(row.key, row);
      },
      onProgress: (done, total) => console.log(`  ${done}/${total}`),
    }));
  } catch (error) {
    if (!(error instanceof FatalError)) throw error;
    console.error(`${error.message}\nPhần đã dịch được giữ lại; chạy lại lệnh này để làm tiếp.`);
    process.exit(1);
  }
}

if (values.pilot) {
  const rows = items.filter(isDone).map((item) => {
    const { vi, model } = store.get(item.key)!;
    return { ...item, vi, model, warnings: checkTranslation(item, vi).warnings };
  });
  await writeFile(join(OUT, 'pilot.json'), JSON.stringify(rows, null, 1));
  console.log(`Đã ghi ${rows.length} mục vào data/vi/pilot.json`);
}
for (const { key, errors } of failed) console.error(`Không dịch được ${key}: ${errors.join('; ')}`);
process.exitCode = failed.length ? 1 : 0;
