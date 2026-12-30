import { describe, expect, it } from 'vitest';
import { matchOfflineGrammar } from './grammarCatalog.ts';

describe('matchOfflineGrammar', () => {
  const SENTENCE =
    '明日の午後2時から予定されている新商品の会議は、参加者が増えたため、3階の「会議室A」から5階の「大会議室」に変更します。';

  it('bắt đúng mẫu ghép ~から~まで / AからBに変更する khi chạm vào cụm から5 trong câu', () => {
    const notes = matchOfflineGrammar('から5', SENTENCE);
    expect(notes[0]?.pattern).toBe('~から~まで');
    expect(notes[0]?.title).toContain('Từ... đến...');
  });

  it('bắt đúng ~ため(に) và ~されている trên các cụm ngữ pháp phổ biến', () => {
    expect(matchOfflineGrammar('増えたため', SENTENCE)[0]?.pattern).toBe('~ため(に)');
    expect(matchOfflineGrammar('予定されている', SENTENCE)[0]?.pattern).toContain('されている');
  });

  it('nhận diện cả câu dài với các mẫu quan trọng nhất xếp đầu', () => {
    const notes = matchOfflineGrammar(SENTENCE, SENTENCE, 5);
    expect(notes.length).toBeGreaterThanOrEqual(3);
    expect(notes.some((n) => n.pattern.includes('から'))).toBe(true);
    expect(notes.some((n) => n.pattern.includes('ため'))).toBe(true);
  });
});
