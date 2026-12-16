export interface Sense {
  pos: string[];
  en: string[];
  misc?: string[];
  field?: string[];
  info?: string[];
  /** Nghĩa tiếng Việt do máy dịch (T010). */
  vi?: string[];
  /** Nghĩa chỉ áp dụng cho các cách viết này. */
  onlyKanji?: string[];
  onlyKana?: string[];
}

export interface TermRecord {
  /** ent_seq của JMdict. */
  id: number;
  kanji: string[];
  kana: string[];
  senses: Sense[];
  /** 0 = không thông dụng; càng lớn càng phổ biến. */
  priority: number;
  /** Dạng chỉ dùng để tìm, không hiển thị (sK, sk). */
  hidden?: string[];
  /** Cách đọc chỉ đi với một số chữ viết. */
  kanaRestr?: Record<string, string[]>;
  /** Cách đọc không phải của chữ Kanji nào trong mục. */
  noKanji?: string[];
}

export interface Compound {
  id: number;
  word: string;
  reading: string;
}

export interface KanjiRecord {
  literal: string;
  hanViet: string[];
  on: string[];
  kun: string[];
  meaningsEn: string[];
  meaningsVi?: string[];
  strokes: number;
  /** Số bộ thủ Khang Hy (1–214). */
  radical: number;
  components: string[];
  /** 1–6, 8: jōyō; 9, 10: jinmeiyō. */
  grade?: number;
  freq?: number;
  compounds: Compound[];
}

export interface DataMeta {
  dictVersion: string;
  license: string;
  sources: { name: string; url: string; date: string; sha256: string }[];
  counts: Record<string, number>;
  files: { terms: string[]; kanji: string[] };
}
