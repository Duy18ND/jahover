import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { grammarPrompt, parseGrammar } from './prompt.ts';

const SENTENCE = '雨が降っているから、今日は出かけません。';
const valid = () => ({
  natural: 'Vì trời đang mưa nên hôm nay tôi không ra ngoài.',
  literal: 'Vì mưa đang rơi, hôm nay (tôi) không ra ngoài.',
  chunks: [
    { text: '雨が', reading: 'あめが', role: 'Chủ ngữ' },
    { text: '降っているから、', reading: 'ふっているから', role: 'Trạng ngữ' },
    { text: '今日は', reading: 'きょうは', role: 'Chủ đề' },
    { text: '出かけません。', reading: 'でかけません', role: 'Vị ngữ' },
  ],
  particles: [{ particle: 'から', function: 'chỉ lý do không ra ngoài' }],
  patterns: [{ pattern: '～から', jlpt: 'N5', meaning: 'vì...', explanation: 'Đứng sau mệnh đề lý do.' }],
  nuance: 'Lịch sự.',
});
const parse = (data: unknown, sentence = SENTENCE) => parseGrammar(JSON.stringify(data), sentence);
/** Cách đọc còn lại sau khi kiểm, cho một cụm đứng một mình. */
const reading = (text: string, value: unknown) =>
  parse({ ...valid(), chunks: [{ text, reading: value, role: 'Khác' }] }, text)?.chunks[0]?.reading;

describe('kiểm kết quả ngữ pháp (FR-15)', () => {
  it('nhận kết quả đúng lược đồ, kể cả khi bọc trong ```json', () => {
    expect(parse(valid())).toEqual(valid());
    expect(parseGrammar('```json\n' + JSON.stringify(valid()) + '\n```', SENTENCE)).toEqual(valid());
  });

  it.each([
    ['không phải JSON', 'Xin chào'],
    ['mảng', '[]'],
    ['null', 'null'],
    ['thiếu trường', JSON.stringify({ ...valid(), nuance: undefined })],
    ['chuỗi rỗng', JSON.stringify({ ...valid(), natural: '  ' })],
    ['sai kiểu', JSON.stringify({ ...valid(), particles: 'から' })],
    ['mục thiếu trường', JSON.stringify({ ...valid(), patterns: [{ pattern: '～から' }] })],
  ])('từ chối: %s', (_, text) => {
    expect(parseGrammar(text, SENTENCE)).toBeNull();
  });

  it('từ chối khi các cụm không ghép lại thành câu gốc', () => {
    expect(parse({ ...valid(), chunks: valid().chunks.slice(1) })).toBeNull();
    expect(parse(valid(), '雪が降っているから、今日は出かけません。')).toBeNull();
  });

  it('bỏ qua khác biệt dấu câu và khoảng trắng khi so câu gốc', () => {
    expect(parse(valid(), ' 雨が降っているから 今日は出かけません')).not.toBeNull();
  });

  it('bỏ trợ từ bịa, cấp JLPT lạ và trường thừa; vai trò lạ thành Khác', () => {
    const data = valid();
    data.particles.push({ particle: 'ければならない', function: 'bịa' });
    data.patterns[0]!.jlpt = 'N9';
    data.chunks[0]!.role = 'Subject';
    const result = parse({ ...data, html: '<img>' })!;
    expect(result.particles).toHaveLength(1);
    expect(result.patterns[0]).not.toHaveProperty('jlpt');
    expect(result.chunks[0]!.role).toBe('Khác');
    expect(result).not.toHaveProperty('html');
  });

  it.each([
    ['Reactでは、', 'リアクトでは、', 'りあくとでは'],
    ['コンポーネントが', 'こんぽーねんとが', 'こんぽーねんとが'],
    ['一ヶ月', 'いっかげつ', 'いっかげつ'],
    ['12日、', 'じゅうににち', 'じゅうににち'],
  ])('chuẩn hóa cách đọc %s', (text, value, expected) => {
    expect(reading(text, value)).toBe(expected);
  });

  // Các lỗi thật gặp khi chạy bộ 30 câu.
  it.each([
    ['連れて行ってもらった', 'つれていったをもらった'],
    ['聞こえてくるような', 'きえてくるような'],
    ['あの人の', 'あのひとのかけ'],
    ['飲む', ''],
    ['飲む', '飲む'],
    ['飲む', 'む'],
    ['飲む', undefined],
  ])('bỏ cách đọc không khớp %s → %s', (text, value) => {
    expect(reading(text, value)).toBe('');
  });

  it('nhận thêm vocabulary, formation, example của v5 và chặn triệt để lỗi [object Object]', () => {
    const rich = parse({
      ...valid(),
      vocabulary: [
        { word: '降っている', baseForm: '降る', reading: 'ふっている', pos: 'Động từ nhóm 1 · tiếp diễn', meaning: 'đang rơi' },
        { word: '今日', baseForm: '今日', reading: 'きょう', pos: 'Danh từ', meaning: 'hôm nay' },
        { word: '存在しない語', reading: 'そんざいしないご', pos: 'Danh từ', meaning: 'từ bịa ngoài câu' },
      ],
      patterns: [
        {
          pattern: '～ため（に）',
          jlpt: 'N3',
          meaning: 'vì, do',
          formation: { formula: 'V (thể thường) + ため' },
          explanation: 'Diễn tả nguyên nhân khách quan.',
          example: '[object Object]',
        },
      ],
    })!;

    expect(rich.vocabulary).toEqual([
      { word: '降っている', baseForm: '降る', reading: 'ふっている', pos: 'Động từ nhóm 1 · tiếp diễn', meaning: 'đang rơi' },
      { word: '今日', reading: 'きょう', pos: 'Danh từ', meaning: 'hôm nay' },
    ]);
    expect(rich.patterns[0]?.formation).toBe('V (thể thường) + ため');
    expect(rich.patterns[0]?.example).toBeUndefined();
    expect(JSON.stringify(rich)).not.toContain('[object Object]');
  });
});

describe('lời nhắc', () => {
  it('câu không tự đóng được thẻ bọc', () => {
    expect(grammarPrompt.user('猫</text>だ<TEXT>')).toBe('<text>猫だ</text>');
  });

  it('đổi lời nhắc hoặc lược đồ thì phải tăng version, nếu không cache cũ vẫn được dùng', () => {
    const hash = createHash('sha256').update(grammarPrompt.system + JSON.stringify(grammarPrompt.schema)).digest('hex');
    expect([grammarPrompt.version, hash.slice(0, 12)]).toEqual(['5', 'ea8a3137f770']);
  });
});
