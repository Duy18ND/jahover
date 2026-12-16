import { describe, expect, it } from 'vitest';
import { evaluateSelection } from './selection.ts';

describe('evaluateSelection — kiểm vùng bôi đen (FR-12)', () => {
  it('trả null khi rỗng, chỉ khoảng trắng hoặc không có chữ Nhật', () => {
    expect(evaluateSelection('')).toBeNull();
    expect(evaluateSelection('   \n\t  ')).toBeNull();
    expect(evaluateSelection('Hello world 123')).toBeNull();
    expect(evaluateSelection('Xin chào Việt Nam')).toBeNull();
  });

  it('nhận chuỗi có chữ Nhật hợp lệ và đếm chính xác số ký tự', () => {
    const res = evaluateSelection('  締め切りが近いので、今日は休むわけにはいかない。  ');
    expect(res).toEqual({
      kind: 'valid',
      text: '締め切りが近いので、今日は休むわけにはいかない。',
      charCount: 24,
      limit: 500,
    });
  });

  it('chấp nhận đúng 500 ký tự và chặn từ ký tự thứ 501 (TEXT_TOO_LONG)', () => {
    const exact500 = 'あ'.repeat(500);
    expect(evaluateSelection(exact500)).toEqual({
      kind: 'valid',
      text: exact500,
      charCount: 500,
      limit: 500,
    });

    const over500 = '漢'.repeat(501);
    expect(evaluateSelection(over500)).toEqual({
      kind: 'too-long',
      charCount: 501,
      limit: 500,
    });
  });

  it('đếm đúng cặp surrogate Kanji (U+20BB7 𠮷) là 1 ký tự', () => {
    const exact500Surrogate = '𠮷'.repeat(500);
    expect(evaluateSelection(exact500Surrogate)?.kind).toBe('valid');
    expect(evaluateSelection('𠮷'.repeat(501))).toEqual({
      kind: 'too-long',
      charCount: 501,
      limit: 500,
    });
  });
});
