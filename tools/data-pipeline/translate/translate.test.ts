import { describe, expect, it, vi } from 'vitest';
import { createGemini, FatalError } from './gemini.ts';
import { sample, selectItems, type Item, type Translation } from './items.ts';
import { applyTranslations, parseTranslations } from './merge.ts';
import { sourceHash } from './prompt.ts';
import { translateItems } from './run.ts';
import { checkTranslation } from './validate.ts';

const item = (key: string, senses = 1): Item => ({
  key, word: '語', reading: 'ご', senses: Array.from({ length: senses }, () => ({ en: ['word'] })),
});

describe('chọn mục', () => {
  it('chỉ lấy từ thông dụng và Kanji jōyō/jinmeiyō, không hiển thị dạng chỉ để tìm', () => {
    const term = { kana: ['たべる'], senses: [{ pos: ['v1'], en: ['to eat'] }] };
    const kanji = { hanViet: [], on: [], kun: [], meaningsEn: ['x'], strokes: 1, radical: 1, components: [], compounds: [] };
    const picked = selectItems(
      [{ ...term, id: 1, kanji: ['喰べる', '食べる'], hidden: ['喰べる'], priority: 50 }, { ...term, id: 2, kanji: [], priority: 0 }],
      [{ ...kanji, literal: '食', grade: 2 }, { ...kanji, literal: '亜', grade: 10 }, { ...kanji, literal: '黻' }],
    );
    expect(picked.terms.map((i) => [i.key, i.word])).toEqual([['t:1', '食べる']]);
    expect(picked.kanji.map((i) => i.key)).toEqual(['k:食', 'k:亜']);
  });

  it('mẫu lặp lại được, không phụ thuộc thứ tự đầu vào', () => {
    const items = Array.from({ length: 50 }, (_, i) => item(`t:${i}`));
    expect(sample([...items].reverse(), 10, 's')).toEqual(sample(items, 10, 's'));
  });
});

describe('ghép bản dịch vào từ điển', () => {
  const term = () => ({ id: 1, kanji: ['食べる'], kana: ['たべる'], priority: 9, senses: [{ pos: ['v1'], en: ['to eat'] }] });
  const kanji = () => ({
    literal: '食', hanViet: [], on: [], kun: [], meaningsEn: ['eat'], strokes: 9, radical: 1, components: [], compounds: [], grade: 2,
  });

  it('ghi vi vào sense và meaningsVi; bỏ bản dịch của dữ liệu nguồn đã đổi', () => {
    const items = selectItems([term()], [kanji()]);
    const jsonl = [
      { key: 't:1', source: sourceHash(items.terms[0]!), model: 'm', vi: [['ăn']] },
      { key: 'k:食', source: 'cũ', model: 'm', vi: [['ăn']] },
    ]
      .map((row) => JSON.stringify(row))
      .join('\n');
    const terms = [term()];
    const chars = [kanji()];
    expect(applyTranslations(terms, chars, parseTranslations(`${jsonl}\n`))).toBe(1);
    expect(terms[0]!.senses[0]).toMatchObject({ vi: ['ăn'] });
    expect(chars[0]).not.toHaveProperty('meaningsVi');
    // Ghép xong không làm đổi hash nguồn, nên lần chạy dịch sau không dịch lại.
    expect(sourceHash(selectItems(terms, chars).terms[0]!)).toBe(sourceHash(items.terms[0]!));
  });
});

describe('kiểm tra bản dịch', () => {
  it('nhận bản dịch tốt, chuẩn hóa NFC và bỏ trùng', () => {
    expect(checkTranslation(item('t:1'), [[' từ '.normalize('NFD'), 'từ']])).toEqual({ vi: [['từ']], errors: [], warnings: [] });
  });

  it.each([
    ['thiếu nghĩa', 2, [['từ']]],
    ['nghĩa trống', 1, [['  ']]],
    ['còn chữ Nhật', 1, [['từ 語']]],
    ['sai kiểu', 1, 'từ'],
    ['quá dài', 1, [['từ '.repeat(60)]]],
  ])('từ chối: %s', (_, senses, raw) => {
    expect(checkTranslation(item('t:1', senses), raw).errors).not.toEqual([]);
  });

  it('cảnh báo khi giữ nguyên tiếng Anh', () => {
    expect(checkTranslation(item('t:1'), [['Word']]).warnings).toHaveLength(2);
  });
});

describe('chạy theo lô', () => {
  it('lưu phần đạt, dịch lại phần lỗi bằng lô nhỏ hơn, báo mục vẫn hỏng', async () => {
    const sizes: number[] = [];
    const saved: Translation[] = [];
    const { failed } = await translateItems({
      items: ['a', 'b', 'c', 'd'].map((key) => item(key)),
      batchSize: 4,
      translate: async (batch) => {
        sizes.push(batch.length);
        // b hỏng khi đi chung lô, d luôn hỏng.
        return {
          model: 'm',
          rows: batch.filter(({ key }) => key !== 'd').map(({ key }) => ({ key, senses: key === 'b' && batch.length > 2 ? [] : [['từ']] })),
        };
      },
      save: async (rows) => void saved.push(...rows),
    });
    expect(sizes).toEqual([4, 2, 1]);
    expect(saved.map(({ key }) => key)).toEqual(['a', 'c', 'b']);
    expect(failed).toEqual([{ key: 'd', errors: ['model bỏ sót mục này'] }]);
  });
});

describe('Gemini', () => {
  const ok = { modelVersion: 'flash-x', candidates: [{ finishReason: 'STOP', content: { parts: [{ text: 'nghĩ', thought: true }, { text: '[{"key":"a","senses":[["từ"]]}]' }] } }] };
  const setup = (...replies: [number, unknown][]) => {
    const fetch = vi.fn(async (_url: unknown, _init?: RequestInit) => {
      const [status, body] = replies.shift()!;
      return new Response(JSON.stringify(body), { status });
    });
    const sleep = vi.fn(async () => {});
    return { fetch, sleep, translate: createGemini({ apiKey: 'bí-mật', model: 'flash', fetch: fetch as typeof globalThis.fetch, sleep }) };
  };

  it('chờ theo retryDelay rồi thử lại khi bị giới hạn theo phút', async () => {
    const { translate, sleep, fetch } = setup([429, { error: { details: [{ retryDelay: '30s' }] } }], [200, ok]);
    expect(await translate([item('a')])).toEqual({ model: 'flash-x', rows: [{ key: 'a', senses: [['từ']] }] });
    expect(sleep).toHaveBeenCalledWith(30_000);
    expect(String(fetch.mock.calls[0]![0])).not.toContain('bí-mật');
  });

  it.each([
    ['key sai', 401, {}],
    ['hết hạn mức ngày', 429, { error: { details: [{ violations: [{ quotaId: 'RequestsPerDay' }] }, { retryDelay: '5s' }] } }],
  ])('dừng ngay khi %s', async (_, status, body) => {
    const { translate, fetch } = setup([status, body]);
    await expect(translate([item('a')])).rejects.toThrow(FatalError);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('trả rỗng khi đầu ra bị cắt để bên gọi chia nhỏ lô', async () => {
    const { translate } = setup([200, { candidates: [{ finishReason: 'MAX_TOKENS', content: { parts: [{ text: '[{"key"' }] } }] }]);
    expect((await translate([item('a')])).rows).toEqual([]);
  });
});
