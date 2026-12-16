import { describe, expect, it } from 'vitest';
import { createJmdictParser, priorityOf } from './jmdict.ts';
import { buildCompounds, parseKanjidic, parseKradfile } from './kanji.ts';
import type { TermRecord } from './types.ts';

const JMDICT = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE JMdict [
<!ENTITY v1 "Ichidan verb">
<!ENTITY vt "transitive verb">
<!ENTITY sK "search-only kanji form">
]>
<!-- JMdict created: 2026-12-16 -->
<JMdict>
<entry>
<ent_seq>1358280</ent_seq>
<k_ele><keb>食べる</keb><ke_pri>ichi1</ke_pri><ke_pri>nf25</ke_pri></k_ele>
<k_ele><keb>喰べる</keb><ke_inf>&sK;</ke_inf></k_ele>
<r_ele><reb>たべる</reb><re_restr>食べる</re_restr></r_ele>
<sense><pos>&v1;</pos><pos>&vt;</pos><gloss>to eat</gloss></sense>
<sense><gloss>to live on</gloss><gloss>to subsist on</gloss></sense>
</entry>
<entry>
<ent_seq>9999999</ent_seq>
<r_ele><reb>ジェイエムディクト</reb></r_ele>
<sense><gloss>Creation Date</gloss></sense>
</entry>
</JMdict>`;

function parse(xml: string, chunkSize: number) {
  const entries: TermRecord[] = [];
  const parser = createJmdictParser((entry) => entries.push(entry));
  for (let i = 0; i < xml.length; i += chunkSize) parser.write(xml.slice(i, i + chunkSize));
  return { entries, ...parser.close() };
}

describe('JMdict', () => {
  it('giữ mã pos, kế thừa pos, bỏ mục ghi ngày; không phụ thuộc cách chia khối', () => {
    const { entries, createdAt } = parse(JMDICT, 7);
    expect(createdAt).toBe('2026-12-16');
    expect(entries).toEqual([
      {
        id: 1358280,
        kanji: ['食べる', '喰べる'],
        kana: ['たべる'],
        senses: [
          { pos: ['v1', 'vt'], en: ['to eat'] },
          { pos: ['v1', 'vt'], en: ['to live on', 'to subsist on'] },
        ],
        priority: 75,
        hidden: ['喰べる'],
        kanaRestr: { たべる: ['食べる'] },
      },
    ]);
  });

  it('chỉ các nhãn thông dụng mới có priority', () => {
    expect(priorityOf([])).toBe(0);
    expect(priorityOf(['news2', 'nf30'])).toBe(0);
    expect(priorityOf(['spec1'])).toBe(50);
    expect(priorityOf(['news1', 'nf03', 'nf10'])).toBe(97);
  });
});

describe('Kanji', () => {
  const components = parseKradfile('# chú thích\n休 : 化 木\n');

  it('đổi bộ thủ thay thế trong KRADFILE', () => {
    expect(components.get('休')).toEqual(['亻', '木']);
  });

  it('đọc âm Hán–Việt, số nét đầu tiên và nghĩa tiếng Anh', () => {
    const xml = `<kanjidic2><header><date_of_creation>2026-12-16</date_of_creation></header>
<character><literal>休</literal>
<radical><rad_value rad_type="classical">9</rad_value><rad_value rad_type="nelson_c">4</rad_value></radical>
<misc><grade>1</grade><stroke_count>6</stroke_count><stroke_count>7</stroke_count><freq>642</freq></misc>
<reading_meaning><rmgroup><reading r_type="ja_on">キュウ</reading><reading r_type="ja_kun">やす.む</reading>
<reading r_type="vietnam">Hưu</reading><meaning>rest</meaning><meaning m_lang="fr">repos</meaning></rmgroup></reading_meaning>
</character></kanjidic2>`;
    const { kanji, createdAt } = parseKanjidic(xml, components);
    expect(createdAt).toBe('2026-12-16');
    expect(kanji[0]).toEqual({
      literal: '休', hanViet: ['Hưu'], on: ['キュウ'], kun: ['やす.む'], meaningsEn: ['rest'],
      strokes: 6, radical: 9, components: ['亻', '木'], grade: 1, freq: 642, compounds: [],
    });
  });

  it('chọn từ ghép thông dụng theo độ phổ biến và giới hạn số lượng', () => {
    const term = (id: number, word: string, priority: number): TermRecord => ({
      id, kanji: [word], kana: ['よみ'], senses: [], priority,
    });
    const compounds = buildCompounds([term(1, '休日', 60), term(2, '休憩', 90), term(3, '休職', 0), term(4, '休', 99)], 1);
    expect(compounds.get('休')).toEqual([{ id: 2, word: '休憩', reading: 'よみ' }]);
  });
});
