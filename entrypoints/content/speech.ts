/** Kiểm tra và phát âm tiếng Nhật qua Web Speech API (FR-09). */

function pickJapaneseVoice(): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  const japanese = voices.filter((v) => /^ja(-|_|$)/i.test(v.lang));
  if (!japanese.length) return null;
  // Ưu tiên giọng cục bộ để phát tức thì và hoạt động cả khi offline (NFR-08).
  return japanese.find((v) => v.localService) ?? japanese[0]!;
}

export function hasJapaneseVoice(): boolean {
  return pickJapaneseVoice() !== null;
}

/** Đăng ký lắng nghe sự kiện Chrome nạp xong danh sách giọng nói (bất đồng bộ). */
export function subscribeJapaneseVoice(onChange: (available: boolean) => void): () => void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    onChange(false);
    return () => {};
  }
  const check = () => onChange(hasJapaneseVoice());
  check();
  window.speechSynthesis.addEventListener('voiceschanged', check);
  return () => window.speechSynthesis.removeEventListener('voiceschanged', check);
}

export function speakJapanese(text: string): boolean {
  const voice = pickJapaneseVoice();
  if (!voice || !text.trim()) return false;
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = voice.lang || 'ja-JP';
  utterance.voice = voice;
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(utterance);
  return true;
}
