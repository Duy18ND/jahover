/** Chuyển mã từ loại JMdict phổ biến sang nhãn tiếng Việt gọn (FR-07). */
const POS_MAP: Record<string, string> = {
  n: 'Danh từ',
  'n-adv': 'Danh từ phó từ',
  'n-suf': 'Hậu tố danh từ',
  'n-pref': 'Tiền tố danh từ',
  'n-t': 'Danh từ thời gian',
  pn: 'Đại từ',
  v1: 'Động từ Ichidan',
  'v1-s': 'Động từ Ichidan',
  vk: 'Động từ 来る',
  vs: 'Danh từ + する',
  'vs-i': 'Động từ する',
  'vs-s': 'Động từ する',
  vz: 'Động từ ずる',
  'adj-i': 'Tính từ -i',
  'adj-ix': 'Tính từ -i',
  'adj-na': 'Tính từ -na',
  'adj-no': 'Tính từ の',
  'adj-pn': 'Định từ',
  'adj-f': 'Định ngữ danh từ',
  'adj-t': 'Tính từ たる',
  adv: 'Phó từ',
  'adv-to': 'Phó từ と',
  prt: 'Trợ từ',
  conj: 'Liên từ',
  cop: 'Hệ từ',
  int: 'Thán từ',
  exp: 'Cụm diễn đạt',
  pref: 'Tiền tố',
  suf: 'Hậu tố',
  ctr: 'Lượng từ',
  num: 'Số từ',
  aux: 'Trợ động từ',
  'aux-v': 'Trợ động từ',
  'aux-adj': 'Trợ tính từ',
  vt: 'Tha động từ',
  vi: 'Tự động từ',
};

export function formatPos(code: string): string {
  if (POS_MAP[code]) return POS_MAP[code]!;
  if (code.startsWith('v5')) return 'Động từ Godan';
  if (code.startsWith('v4')) return 'Động từ cổ';
  if (code.startsWith('v2')) return 'Động từ cổ';
  return code;
}

const KANJI_CHAR = /\p{Script=Han}/u;

export function isKanjiChar(char: string): boolean {
  return KANJI_CHAR.test(char);
}
