// Tải nguồn EDRDG, lọc và xuất dữ liệu đóng gói vào public/data/.
// Chạy: npm run data            (dùng lại file đã tải trong data/raw)
//       npm run data -- --refresh (tải bản mới nhất)
import { createHash } from 'node:crypto';
import { createReadStream, existsSync } from 'node:fs';
import { mkdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createGunzip, gunzipSync, gzipSync } from 'node:zlib';
import { createJmdictParser } from './jmdict.ts';
import { buildCompounds, parseKanjidic, parseKradfile } from './kanji.ts';
import { applyTranslations, parseTranslations } from './translate/merge.ts';
import type { DataMeta, TermRecord } from './types.ts';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const RAW = join(ROOT, 'data', 'raw');
const OUT = join(ROOT, 'public', 'data');
const TERMS_PER_FILE = 10_000;
const KANJI_PER_FILE = 5_000;
const LICENSE = 'CC BY-SA 4.0 — https://www.edrdg.org/edrdg/licence.html';

const SOURCES = {
  jmdict: { name: 'JMdict_e', url: 'https://www.edrdg.org/pub/Nihongo/JMdict_e.gz' },
  kanjidic: { name: 'KANJIDIC2', url: 'https://www.edrdg.org/kanjidic/kanjidic2.xml.gz' },
  krad: { name: 'KRADFILE', url: 'https://www.edrdg.org/pub/Nihongo/kradfile.gz' },
};

/** Ngưỡng chặn file tải hỏng hoặc bị cắt cụt. */
const MINIMUM = { terms: 200_000, kanji: 13_000, decomposed: 6_000 };

async function download(url: string, refresh: boolean): Promise<string> {
  const target = join(RAW, url.split('/').pop()!);
  if (!refresh && existsSync(target)) return target;
  console.log('Đang tải', url);
  const response = await fetch(url, { signal: AbortSignal.timeout(300_000) });
  if (!response.ok) throw new Error(`${url} trả ${response.status}`);
  await writeFile(`${target}.part`, Buffer.from(await response.arrayBuffer()));
  await rename(`${target}.part`, target);
  return target;
}

const sha256 = async (path: string) => createHash('sha256').update(await readFile(path)).digest('hex');

function requireAtLeast(label: string, actual: number, minimum: number) {
  if (actual < minimum) throw new Error(`${label}: chỉ có ${actual}, cần ít nhất ${minimum}. File nguồn có thể bị hỏng.`);
}

const refresh = process.argv.includes('--refresh');
await mkdir(RAW, { recursive: true });
const paths = {
  jmdict: await download(SOURCES.jmdict.url, refresh),
  kanjidic: await download(SOURCES.kanjidic.url, refresh),
  krad: await download(SOURCES.krad.url, refresh),
};

console.log('Đang đọc JMdict');
const terms: TermRecord[] = [];
const jmdict = createJmdictParser((term) => terms.push(term));
for await (const chunk of createReadStream(paths.jmdict).pipe(createGunzip()).setEncoding('utf8')) {
  jmdict.write(chunk as string);
}
const { createdAt: jmdictDate } = jmdict.close();
// Từ thông dụng đứng trước; thứ tự cố định để dictVersion ổn định.
terms.sort((a, b) => b.priority - a.priority || a.id - b.id);

console.log('Đang đọc KANJIDIC2 và KRADFILE');
const components = parseKradfile(new TextDecoder('euc-jp').decode(gunzipSync(await readFile(paths.krad))));
const { kanji, createdAt: kanjiDate } = parseKanjidic(
  gunzipSync(await readFile(paths.kanjidic)).toString('utf8'),
  components,
);
const compounds = buildCompounds(terms);
for (const record of kanji) record.compounds = compounds.get(record.literal) ?? [];

requireAtLeast('Mục từ', terms.length, MINIMUM.terms);
requireAtLeast('Kanji', kanji.length, MINIMUM.kanji);
requireAtLeast('Kanji có thành phần', components.size, MINIMUM.decomposed);

const translations = join(ROOT, 'data', 'vi', 'translations.jsonl');
const translated = existsSync(translations)
  ? applyTranslations(terms, kanji, parseTranslations(await readFile(translations, 'utf8')))
  : 0;

console.log('Đang ghi dữ liệu');
const staging = `${OUT}.tmp`;
await rm(staging, { recursive: true, force: true });
await mkdir(staging, { recursive: true });
const version = createHash('sha256');
let gzipBytes = 0;

async function writeChunks(prefix: string, records: unknown[], size: number) {
  const names: string[] = [];
  for (let start = 0; start < records.length; start += size) {
    const name = `${prefix}-${String(names.length).padStart(2, '0')}.json`;
    const body = JSON.stringify(records.slice(start, start + size));
    await writeFile(join(staging, name), body);
    version.update(body);
    gzipBytes += gzipSync(body).length;
    names.push(name);
  }
  return names;
}

const files = {
  terms: await writeChunks('terms', terms, TERMS_PER_FILE),
  kanji: await writeChunks('kanji', kanji, KANJI_PER_FILE),
};

const common = terms.filter((term) => term.priority > 0);
const joyo = kanji.filter((record) => record.grade !== undefined && record.grade <= 8);
const meta: DataMeta = {
  dictVersion: version.digest('hex').slice(0, 12),
  license: LICENSE,
  sources: [
    { ...SOURCES.jmdict, date: jmdictDate, sha256: await sha256(paths.jmdict) },
    { ...SOURCES.kanjidic, date: kanjiDate, sha256: await sha256(paths.kanjidic) },
    { ...SOURCES.krad, date: (await stat(paths.krad)).mtime.toISOString().slice(0, 10), sha256: await sha256(paths.krad) },
  ],
  counts: {
    terms: terms.length,
    commonTerms: common.length,
    commonSenses: common.reduce((sum, term) => sum + term.senses.length, 0),
    kanji: kanji.length,
    kanjiWithHanViet: kanji.filter((record) => record.hanViet.length).length,
    joyo: joyo.length,
    joyoWithHanViet: joyo.filter((record) => record.hanViet.length).length,
    kanjiWithComponents: kanji.filter((record) => record.components.length).length,
    translated,
  },
  files,
};
await writeFile(join(staging, 'meta.json'), JSON.stringify(meta, null, 2));
await writeFile(
  join(staging, 'LICENSE.txt'),
  `Dữ liệu trong thư mục này lấy từ JMdict, KANJIDIC2 và KRADFILE, thuộc Electronic Dictionary\n` +
    `Research and Development Group (EDRDG), đã được lọc và chuyển sang JSON. Nghĩa tiếng Việt do máy dịch từ các dữ liệu này, phát hành cùng giấy phép.\n` +
    `Giấy phép: ${LICENSE}\n`,
);
await rm(OUT, { recursive: true, force: true });
await rename(staging, OUT);

console.table(meta.counts);
console.log(`dictVersion ${meta.dictVersion} · ${files.terms.length + files.kanji.length} file · ${(gzipBytes / 1e6).toFixed(1)} MB gzip`);
