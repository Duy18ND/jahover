import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { createDb, type JahoverDb, type SavedWord } from './db/schema.ts';
import { saveWord } from './db/query.ts';
import { CSV_COLUMNS, filterWords, neutralizeCell, toCsv } from './notebook.ts';

const word = (id: number, over: Partial<SavedWord> = {}): SavedWord => ({
  id,
  term: `語${id}`,
  reading: `ご${id}`,
  meaning: `nghĩa ${id}`,
  sentence: `câu ${id}`,
  url: 'https://example.com/a',
  createdAt: Date.UTC(2026, 11, 16, 3, 0, 0),
  ...over,
});

describe('filterWords (FR-20)', () => {
  const list = [
    word(1, { term: '食べる', reading: 'たべる', meaning: 'ăn' }),
    word(2, { term: '締め切り', reading: 'しめきり', meaning: 'Hạn chót', sentence: '締め切りが近い' }),
    word(3, { term: '影響', meaning: 'ảnh hưởng', url: 'https://www3.nhk.or.jp/' }),
  ];

  it('trả toàn bộ khi từ khóa rỗng và tìm theo mọi trường, không phân biệt hoa thường', () => {
    expect(filterWords(list, '  ')).toHaveLength(3);
    expect(filterWords(list, 'たべ').map((w) => w.id)).toEqual([1]);
    expect(filterWords(list, 'HẠN CHÓT').map((w) => w.id)).toEqual([2]);
    expect(filterWords(list, '近い').map((w) => w.id)).toEqual([2]);
    expect(filterWords(list, 'nhk').map((w) => w.id)).toEqual([3]);
    expect(filterWords(list, 'không có')).toEqual([]);
  });
});

describe('neutralizeCell (FR-21)', () => {
  it.each(['=1+1', '+84', '-2', '@SUM(A1)', '\t=cmd', '\r=cmd'])('vô hiệu hóa ô bắt đầu bằng %j', (value) => {
    expect(neutralizeCell(value)).toBe(`'${value}`);
  });

  it('giữ nguyên ô bình thường, kể cả có dấu = ở giữa', () => {
    expect(neutralizeCell('食べる')).toBe('食べる');
    expect(neutralizeCell('a=b')).toBe('a=b');
    expect(neutralizeCell('')).toBe('');
  });
});

describe('toCsv', () => {
  it('có BOM UTF-8, đúng thứ tự cột cố định và giữ nguyên tiếng Nhật, tiếng Việt', () => {
    const csv = toCsv([word(1, { term: '食べる', meaning: 'ăn; sống nhờ' })]);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    const [header, row] = csv.slice(1).split('\r\n');
    expect(header).toBe(CSV_COLUMNS.join(','));
    expect(row).toBe('"食べる","ご1","ăn; sống nhờ","câu 1","https://example.com/a","2026-12-16T03:00:00.000Z"');
  });

  it('thoát dấu nháy kép, giữ dấu phẩy và xuống dòng trong ô, vô hiệu hóa công thức', () => {
    const csv = toCsv([
      word(1, { meaning: 'a "b", c\nd', sentence: '=HYPERLINK("http://x")', term: '-1' }),
    ]);
    expect(csv).toContain('"\'-1"');
    expect(csv).toContain('"a ""b"", c\nd"');
    expect(csv).toContain('"\'=HYPERLINK(""http://x"")"');
  });

  it('vô hiệu hóa cả dấu công thức toàn độ rộng và ký tự xuống dòng đứng đầu', () => {
    for (const cell of ['＝1+1', '＋1', '－1', '＠SUM(A1)', '\n=1+1']) expect(neutralizeCell(cell)).toBe(`'${cell}`);
    expect(neutralizeCell('ー')).toBe('ー');
  });

  it('danh sách rỗng chỉ có dòng tiêu đề', () => {
    expect(toCsv([])).toBe(`\uFEFF${CSV_COLUMNS.join(',')}\r\n`);
  });
});

describe('Sổ từ trên IndexedDB (FR-19, FR-20)', () => {
  let db: JahoverDb;
  afterEach(() => db.delete());

  it('xóa nhiều mục theo id và giữ các mục còn lại', async () => {
    db = createDb(`notebook-${Math.random()}`);
    const ids: number[] = [];
    for (const term of ['一', '二', '三']) {
      ids.push((await saveWord(db, { term, reading: '', meaning: '', sentence: '', url: '' })).id);
    }
    await db.saved_words.bulkDelete([ids[0]!, ids[2]!]);
    expect((await db.saved_words.toArray()).map((w) => w.term)).toEqual(['二']);
  });
});
