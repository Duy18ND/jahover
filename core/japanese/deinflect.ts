/**
 * Khôi phục thể chia về dạng từ điển (FR-06).
 *
 * Mỗi luật đổi đuôi `from` thành `to`. `out` là loại của chuỗi nhận được: mã pos của
 * JMdict (v1, v5k, adj-i, ...) hoặc dạng trung gian trong MIDWAY. `in` là những loại mà
 * chuỗi đầu vào phải thuộc về; chuỗi người dùng trỏ vào chưa biết loại nên khớp mọi luật.
 */
interface Rule {
  from: string;
  to: string;
  in: readonly string[];
  out: readonly string[];
  reason: string;
}

export interface Candidate {
  text: string;
  /** null: chuỗi nguyên gốc, khớp mọi từ loại. Ngược lại mục từ phải có một trong các pos này. */
  pos: readonly string[] | null;
  /** Từ dạng gốc ra dạng đang thấy, ví dụ ["bị động / khả năng", "phủ định", "quá khứ"]. */
  reasons: string[];
}

const STEM = ['stem'];
const TE = ['te'];
const TA = ['ta'];
const MASU = ['masu'];
const MIDWAY = new Set([...STEM, ...TE, ...TA, ...MASU]);
/** Đi tiếp từ các dạng này thì tên của chính nó không đáng nêu: 食べている là "đang", không phải "thể て, đang". */
const SILENT = new Set([...STEM, ...TE, ...TA]);
/** Luật chỉ áp dụng cho chuỗi nguyên gốc, không nối tiếp được từ luật khác. */
const END: string[] = [];

const ICHIDAN = ['v1', 'v1-s'];
const ADJ = ['adj-i', 'adj-ix', 'aux-adj'];

const NEGATIVE = 'phủ định';
const PAST = 'quá khứ';
const POLITE = 'lịch sự';
const PASSIVE_POTENTIAL = 'bị động / khả năng';

const rules: Rule[] = [];
const add = (from: string, to: string, inTypes: readonly string[], out: readonly string[], reason: string) =>
  rules.push({ from, to, in: inTypes, out, reason });

/** Cách chia của một kiểu động từ. Mọi trường là đuôi thay cho `dict`, đuôi từ điển. */
interface Paradigm {
  dict: string;
  pos: readonly string[];
  /** Gốc đứng trước ない: 書か(ない). */
  negative: string;
  /** Gốc đứng trước ず, ぬ khi khác với `negative`: せ(ず) của する. */
  zu?: string;
  stem: string;
  /** Gốc đứng trước ば. */
  conditional: string;
  volitional: string;
  imperatives: string[];
  passive: string;
  passiveReason: string;
  potentials?: string[];
  causative: string;
  shortCausative: string;
}

function addVerb(p: Paradigm) {
  const { dict, pos } = p;
  const zu = p.zu ?? p.negative;
  add(`${p.negative}ない`, dict, ['adj-i'], pos, NEGATIVE);
  add(`${p.negative}ん`, dict, END, pos, `${NEGATIVE} (khẩu ngữ)`);
  add(`${zu}ず`, dict, END, pos, `${NEGATIVE} (ず)`);
  add(`${zu}ずに`, dict, END, pos, 'mà không');
  add(`${zu}ぬ`, dict, END, pos, `${NEGATIVE} (ぬ)`);
  add(`${zu}ねば`, dict, END, pos, 'phải (ねば)');
  add(p.stem, dict, STEM, pos, 'gốc ます');
  add(`${p.conditional}ば`, dict, END, pos, 'điều kiện (ば)');
  add(p.volitional, dict, END, pos, 'ý chí / rủ rê');
  for (const form of p.imperatives) add(form, dict, END, pos, 'mệnh lệnh');
  add(p.passive, dict, ['v1'], pos, p.passiveReason);
  for (const form of p.potentials ?? []) add(form, dict, ['v1'], pos, 'khả năng');
  add(p.causative, dict, ['v1'], pos, 'sai khiến');
  add(p.shortCausative, dict, ['v5s'], pos, 'sai khiến');
  add(`${dict}な`, dict, END, pos, 'cấm đoán');
  add(`${dict}まい`, dict, END, pos, 'phủ định suy đoán (まい)');
}

function addTeTa(te: string, ta: string, dict: string, pos: readonly string[]) {
  add(te, dict, TE, pos, 'thể て');
  add(ta, dict, TA, pos, PAST);
}

// ---- Động từ nhóm 1: đuôi từ điển, hàng a, i, e, o, thể て, thể た ----
const GODAN = [
  ['う', 'わ', 'い', 'え', 'お', 'って', 'った', 'v5u'],
  ['く', 'か', 'き', 'け', 'こ', 'いて', 'いた', 'v5k'],
  ['ぐ', 'が', 'ぎ', 'げ', 'ご', 'いで', 'いだ', 'v5g'],
  ['す', 'さ', 'し', 'せ', 'そ', 'して', 'した', 'v5s'],
  ['つ', 'た', 'ち', 'て', 'と', 'って', 'った', 'v5t'],
  ['ぬ', 'な', 'に', 'ね', 'の', 'んで', 'んだ', 'v5n'],
  ['ぶ', 'ば', 'び', 'べ', 'ぼ', 'んで', 'んだ', 'v5b'],
  ['む', 'ま', 'み', 'め', 'も', 'んで', 'んだ', 'v5m'],
  ['る', 'ら', 'り', 'れ', 'ろ', 'って', 'った', 'v5r'],
] as const;
/** Các động từ chỉ bất quy tắc ở thể て/た. */
const IRREGULAR_TE: Record<string, string> = { v5u: 'v5u-s', v5k: 'v5k-s' };

for (const [dict, a, i, e, o, te, ta, regular] of GODAN) {
  const pos = regular === 'v5r' ? [regular, 'v5r-i'] : [regular, IRREGULAR_TE[regular]].filter((x) => x !== undefined);
  addVerb({
    dict, pos, negative: a, stem: i, conditional: e, volitional: `${o}う`, imperatives: [e],
    passive: `${a}れる`, passiveReason: 'bị động', potentials: [`${e}る`],
    causative: `${a}せる`, shortCausative: `${a}す`,
  });
  // 書かされる = bị bắt viết. Nhóm す không có dạng rút gọn này.
  if (dict !== 'す') add(`${a}される`, dict, ['v1'], pos, 'bị bắt phải');
  addTeTa(te, ta, dict, regular === 'v5r' ? pos : [regular]);
}
for (const iku of ['行', '逝', 'い', 'ゆ']) addTeTa(`${iku}って`, `${iku}った`, `${iku}く`, ['v5k-s']);
addTeTa('うて', 'うた', 'う', ['v5u-s']);

// Kính ngữ くださる, なさる, いらっしゃる, おっしゃる, ござる: gốc ます là い.
for (const before of ['さ', 'ゃ', 'ざ']) {
  const dict = `${before}る`;
  const pos = ['v5aru'];
  add(`${before}い`, dict, STEM, pos, 'gốc ます');
  add(`${before}らない`, dict, ['adj-i'], pos, NEGATIVE);
  add(`${before}れば`, dict, END, pos, 'điều kiện (ば)');
  add(`${before}ろう`, dict, END, pos, 'ý chí / rủ rê');
  add(`${before}れる`, dict, ['v1'], pos, 'khả năng');
  addTeTa(`${before}って`, `${before}った`, dict, pos);
}

// ---- Động từ nhóm 2 ----
addVerb({
  dict: 'る', pos: ICHIDAN, negative: '', stem: '', conditional: 'れ', volitional: 'よう', imperatives: ['ろ', 'よ'],
  passive: 'られる', passiveReason: PASSIVE_POTENTIAL, potentials: ['れる'],
  causative: 'させる', shortCausative: 'さす',
});
addTeTa('て', 'た', 'る', ICHIDAN);
add('くれ', 'くれる', END, ['v1-s'], 'mệnh lệnh');
add('まい', 'る', END, ICHIDAN, 'phủ định suy đoán (まい)');

// ---- 来る ----
for (const [ko, ki, ku] of [['こ', 'き', 'く'], ['来', '来', '来']] as const) {
  const dict = `${ku}る`;
  addVerb({
    dict, pos: ['vk'], negative: ko, stem: ki, conditional: `${ku}れ`, volitional: `${ko}よう`, imperatives: [`${ko}い`],
    passive: `${ko}られる`, passiveReason: PASSIVE_POTENTIAL, potentials: [`${ko}れる`],
    causative: `${ko}させる`, shortCausative: `${ko}さす`,
  });
  addTeTa(`${ki}て`, `${ki}た`, dict, ['vk']);
}

// ---- する, ずる ----
const SURU = ['vs-i', 'vs-s'];
addVerb({
  dict: 'する', pos: SURU, negative: 'し', zu: 'せ', stem: 'し', conditional: 'すれ', volitional: 'しよう',
  imperatives: ['しろ', 'せよ'], passive: 'される', passiveReason: 'bị động', causative: 'させる', shortCausative: 'さす',
});
addTeTa('して', 'した', 'する', SURU);
// Danh từ + する: từ điển chỉ có danh từ, với pos "vs".
add('する', '', SURU, ['vs'], 'động từ する');
for (const dekiru of ['できる', '出来る']) add(dekiru, '', ['v1'], ['vs'], 'khả năng');

addVerb({
  dict: 'ずる', pos: ['vz'], negative: 'じ', zu: 'ぜ', stem: 'じ', conditional: 'ずれ', volitional: 'じよう',
  imperatives: ['じろ', 'ぜよ'], passive: 'ぜられる', passiveReason: 'bị động', causative: 'じさせる', shortCausative: 'じさす',
});
addTeTa('じて', 'じた', 'ずる', ['vz']);

// ---- Tính từ い ----
add('くない', 'い', ['adj-i'], ADJ, NEGATIVE);
add('くありません', 'い', MASU, ADJ, `${NEGATIVE}, ${POLITE}`);
add('く', 'い', END, ADJ, 'trạng từ (く)');
add('くて', 'い', TE, ADJ, 'thể て');
add('かった', 'い', TA, ADJ, PAST);
add('ければ', 'い', END, ADJ, 'điều kiện (ば)');
add('かろう', 'い', END, ADJ, 'suy đoán');
add('そう', 'い', END, ADJ, 'có vẻ');
add('さ', 'い', END, ADJ, 'danh từ hóa (さ)');
add('がる', 'い', ['v5r'], ADJ, 'tỏ ra (がる)');
for (const sugiru of ['すぎる', '過ぎる']) {
  add(sugiru, 'い', ['v1'], ADJ, 'quá mức');
  add(sugiru, '', ['v1'], STEM, 'quá mức');
}

// ない và các dạng nói tắt
add('なさそう', 'ない', END, ['adj-i'], 'có vẻ');
add('なさすぎる', 'ない', ['v1'], ['adj-i'], 'quá mức');
add('ないで', 'ない', TE, ['adj-i'], 'đừng / mà không');
for (const form of ['なきゃ', 'なくちゃ', 'なけりゃ']) add(form, 'ない', END, ['adj-i'], 'phải');
for (const form of ['ねえ', 'ねぇ']) add(form, 'ない', END, ['adj-i'], 'khẩu ngữ');

// ---- Nối vào gốc ます ----
add('ます', '', MASU, STEM, POLITE);
add('ました', 'ます', TA, MASU, PAST);
add('まして', 'ます', TE, MASU, 'thể て');
add('ません', 'ます', MASU, MASU, NEGATIVE);
add('ませんでした', 'ません', TA, MASU, PAST);
add('ましょう', 'ます', END, MASU, 'ý chí / rủ rê');
add('ませ', 'ます', END, MASU, 'mệnh lệnh');
add('たい', '', ['adj-i'], STEM, 'muốn');
add('たがる', '', ['v5r'], STEM, 'muốn (ngôi ba)');
add('そう', '', END, STEM, 'có vẻ sắp');
add('ながら', '', END, STEM, 'trong khi');
add('つつ', '', END, STEM, 'trong khi (つつ)');
add('なさい', '', END, STEM, 'mệnh lệnh nhẹ');
add('っぱなし', '', END, STEM, 'để nguyên');
for (const form of ['やすい', '易い']) add(form, '', ['adj-i'], STEM, 'dễ');
for (const form of ['にくい', '難い', 'づらい', 'がたい']) add(form, '', ['adj-i'], STEM, 'khó');

// ---- Nối vào thể た ----
for (const ta of ['た', 'だ']) {
  add(`${ta}ら`, ta, END, TA, 'điều kiện (たら)');
  add(`${ta}り`, ta, END, TA, 'liệt kê (たり)');
  add(`${ta}ろう`, ta, END, TA, 'suy đoán');
}

// ---- Nối vào thể て ----
for (const [te, cha, chi, to] of [['て', 'ちゃ', 'ち', 'と'], ['で', 'じゃ', 'じ', 'ど']] as const) {
  const after = (endings: string[], inTypes: readonly string[], reason: string) => {
    for (const ending of endings) add(te + ending, te, inTypes, TE, reason);
  };
  after(['いる', 'る', '居る'], ['v1'], 'đang / trạng thái');
  after(['おる'], ['v5r'], 'đang / trạng thái');
  after(['いらっしゃる', 'らっしゃる'], ['v5aru'], 'đang (kính ngữ)');
  after(['ある', '有る'], ['v5r-i'], 'đã được làm sẵn');
  after(['しまう', '仕舞う'], ['v5u'], 'mất rồi / xong hết');
  add(`${cha}う`, te, ['v5u'], TE, 'mất rồi / xong hết');
  add(`${chi}まう`, te, ['v5u'], TE, 'mất rồi / xong hết');
  after(['おく', '置く'], ['v5k'], 'làm sẵn');
  add(`${to}く`, te, ['v5k'], TE, 'làm sẵn');
  after(['みる', '見る'], ['v1'], 'thử');
  after(['くる', '来る'], ['vk'], 'dần / rồi đến');
  after(['いく', '行く'], ['v5k-s'], 'dần đi');
  // Dạng rút gọn てく, てって, てった của ていく. Dùng v5k-s để không nhận nhầm ていた là てく + た.
  after(['く'], ['v5k-s'], 'dần đi');
  after(['って'], TE, 'dần đi');
  add(`${te}った`, `${te}く`, TA, ['v5k-s'], PAST);
  after(['あげる', '上げる'], ['v1'], 'làm cho ai');
  after(['くれる'], ICHIDAN, 'ai đó làm cho mình');
  after(['もらう', '貰う'], ['v5u'], 'được ai làm cho');
  after(['いただく', '頂く'], ['v5k'], 'được ai làm cho (khiêm nhường)');
  after(['やる'], ['v5r'], 'làm cho (suồng sã)');
  after(['くださる', '下さる'], ['v5aru'], 'ai đó làm cho mình (kính ngữ)');
  after(['ください', '下さい'], END, 'hãy');
  after(['ほしい', '欲しい'], ['adj-i'], 'muốn ai làm');
  after(['から'], END, 'sau khi');
  after(['も'], END, 'dù / cũng được');
  after(['は'], END, 'nếu (ては)');
  add(cha, te, END, TE, 'nếu (ては)');
}

const byLastChar = new Map<string, Rule[]>();
const anyEnding: Rule[] = [];
for (const rule of rules) {
  const last = rule.from.at(-1);
  if (last === undefined) anyEnding.push(rule);
  else byLastChar.set(last, [...(byLastChar.get(last) ?? []), rule]);
}

/** Chuỗi rất dài như 食べさせられたくなかった cần 7 bước; mức này chỉ để chặn lặp. */
const MAX_STEPS = 12;

interface Node {
  text: string;
  pos: readonly string[] | null;
  /** Lý do theo thứ tự từ ngoài vào trong. */
  reasons: string[];
  steps: number;
}

/** Mọi dạng từ điển có thể có của `text`, kể cả chính nó. Nơi gọi phải đối chiếu `pos` với từ điển. */
export function deinflect(text: string): Candidate[] {
  const queue: Node[] = [{ text, pos: null, reasons: [], steps: 0 }];
  const seen = new Set<string>();

  // Duyệt theo chiều rộng nên cách giải thích ngắn nhất đến trước.
  for (let i = 0; i < queue.length; i++) {
    const { text: current, pos, reasons, steps } = queue[i]!;
    if (steps === MAX_STEPS) continue;
    const silent = reasons.length > 0 && pos?.some((type) => SILENT.has(type));
    for (const rule of [...(byLastChar.get(current.at(-1) ?? '') ?? []), ...anyEnding]) {
      if (!current.endsWith(rule.from)) continue;
      if (pos && !rule.in.some((type) => pos.includes(type))) continue;
      const next = current.slice(0, current.length - rule.from.length) + rule.to;
      const id = `${next}|${rule.out.join()}`;
      if (!next || seen.has(id)) continue;
      seen.add(id);
      queue.push({ text: next, pos: rule.out, reasons: silent ? reasons : [...reasons, rule.reason], steps: steps + 1 });
    }
  }

  return queue
    .filter(({ pos }) => !pos?.some((type) => MIDWAY.has(type)))
    .map(({ text: form, pos, reasons }) => ({ text: form, pos, reasons: reasons.toReversed() }));
}
