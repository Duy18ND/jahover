/**
 * Bộ nhận diện tức thì (< 2 ms, 100% offline, 0 tốn quota AI) các mẫu ngữ pháp và trợ từ tiếng Nhật N5–N1.
 * Phục vụ hiển thị ngay mục "Cấu trúc ngữ pháp & trợ từ" khi người dùng chạm/click vào từ hoặc cụm trên trang.
 */

export interface OfflineGrammarNote {
  id: string;
  /** Nhãn mẫu hiển thị trong pill (vd: ~から~まで, ~ため(に), ~ている / ~ています). */
  pattern: string;
  /** Tiêu đề nghĩa ngắn tiếng Việt (vd: Từ... đến..., Vì / Do — nguyên nhân). */
  title: string;
  /** Cấp độ JLPT tham khảo. */
  jlpt?: 'N5' | 'N4' | 'N3' | 'N2' | 'N1';
  /** Công thức ghép ngắn gọn. */
  formation?: string;
  /** Giải thích rõ ràng bằng tiếng Việt. */
  explanation: string;
}

interface GrammarRule extends OfflineGrammarNote {
  /** Khớp trên từ/cụm hoặc câu. */
  test: RegExp;
  /** Nếu có, kiểm tra thêm ngữ cảnh toàn câu để ưu tiên mẫu ghép đôi (vd から...まで, から...に). */
  sentenceTest?: RegExp;
  /** Độ ưu tiên: mẫu dài/cụ thể xếp trước trợ từ đơn. */
  priority: number;
}

const RULES: readonly GrammarRule[] = [
  {
    id: 'kara-made',
    pattern: '~から~まで',
    title: 'Từ... đến...',
    jlpt: 'N5',
    formation: 'Danh từ (thời gian / địa điểm) + から + Danh từ + まで / に',
    explanation: 'Chỉ điểm bắt đầu (から) và giới hạn hoặc điểm kết thúc (まで / に) về thời gian hoặc không gian.',
    test: /から/,
    sentenceTest: /から.{1,40}(?:まで|に(?:変更|移動|移る|変わる|行く|来る))/,
    priority: 95,
  },
  {
    id: 'ni-henkou',
    pattern: 'A から B に変更する',
    title: 'Đổi từ A sang B',
    jlpt: 'N4',
    formation: 'Danh từ A + から + Danh từ B + に + 変更する',
    explanation: 'Cấu trúc thông báo điều chỉnh lịch trình, địa điểm hoặc phương án từ A sang lựa chọn mới B.',
    test: /変更|から/,
    sentenceTest: /から.{1,35}に変更/,
    priority: 92,
  },
  {
    id: 'nakereba-naranai',
    pattern: '~なければならない',
    title: 'Phải làm gì...',
    jlpt: 'N4',
    formation: 'Động từ thể ない (bỏ い) + ければならない / ければなりません',
    explanation: 'Diễn tả nghĩa vụ, quy định hoặc việc bắt buộc phải thực hiện.',
    test: /なければなら|なければいけ|なきゃ|なくちゃ/,
    priority: 94,
  },
  {
    id: 'nakutemo-ii',
    pattern: '~なくてもいい',
    title: 'Không cần... cũng được',
    jlpt: 'N5',
    formation: 'Động từ thể ない (bỏ い) + くてもいい',
    explanation: 'Diễn tả việc không bắt buộc phải thực hiện hành động đó.',
    test: /なくてもいい|なくても構わ|なくても大丈夫/,
    priority: 93,
  },
  {
    id: 'wake-niwa-ikanai',
    pattern: '~わけにはいかない',
    title: 'Không thể... được (vì lý do xã hội / đạo lý)',
    jlpt: 'N3',
    formation: 'Động từ nguyên dạng / thể ない + わけにはいかない',
    explanation: 'Dù có khả năng thực hiện nhưng vì hoàn cảnh, trách nhiệm hoặc quy tắc nên không thể làm vậy.',
    test: /わけにはいか|訳にはいか/,
    priority: 94,
  },
  {
    id: 'wake-dewa-nai',
    pattern: '~わけではない',
    title: 'Không hẳn là... / Không có nghĩa là...',
    jlpt: 'N3',
    formation: 'Thể thường (A-na + な / N + という) + わけではない',
    explanation: 'Phủ định một phần để tránh hiểu lầm tuyệt đối hóa vấn đề.',
    test: /わけではな|訳ではな|わけじゃな/,
    priority: 92,
  },
  {
    id: 'zaru-wo-enai',
    pattern: '~ざるを得ない',
    title: 'Đành phải... / Buộc phải...',
    jlpt: 'N2',
    formation: 'Động từ thể ない (bỏ ない) + ざるを得ない（する → せざるを得ない）',
    explanation: 'Dù không muốn nhưng hoàn cảnh bắt buộc không còn lựa chọn nào khác.',
    test: /ざるを得ない|ざるをえない/,
    priority: 94,
  },
  {
    id: 'ni-kanshite',
    pattern: '~に関して / ~に関する',
    title: 'Liên quan đến... / Về...',
    jlpt: 'N3',
    formation: 'Danh từ + に関して / に関する + Danh từ',
    explanation: 'Cách diễn đạt trang trọng của について, dùng nhiều trong văn bản công sở và thông báo.',
    test: /に関して|に関する|に関し/,
    priority: 90,
  },
  {
    id: 'ni-tsuite',
    pattern: '~について',
    title: 'Về... (chủ đề bàn luận / tìm hiểu)',
    jlpt: 'N4',
    formation: 'Danh từ + について（の + Danh từ）',
    explanation: 'Nêu đối tượng hoặc chủ đề của việc nói, viết, suy nghĩ, nghiên cứu.',
    test: /について/,
    priority: 89,
  },
  {
    id: 'ni-yotte',
    pattern: '~によって / ~による',
    title: 'Do bởi / Tùy theo / Bằng phương tiện',
    jlpt: 'N3',
    formation: 'Danh từ + によって / による + Danh từ',
    explanation: 'Chỉ tác nhân trong câu bị động, nguyên nhân khách quan, phương thức thực hiện hoặc sự khác biệt tùy đối tượng.',
    test: /によって|による|により/,
    priority: 89,
  },
  {
    id: 'ni-taishite',
    pattern: '~に対して / ~に対する',
    title: 'Đối với... / Trái ngược với...',
    jlpt: 'N3',
    formation: 'Danh từ + に対して',
    explanation: 'Chỉ đối tượng hướng tới của thái độ/hành động, hoặc đặt hai sự việc đối lập nhau.',
    test: /に対して|に対する|に対し/,
    priority: 89,
  },
  {
    id: 'ni-totte',
    pattern: '~にとって',
    title: 'Đối với... (xét trên lập trường / góc nhìn)',
    jlpt: 'N3',
    formation: 'Danh từ (người / tổ chức) + にとって',
    explanation: 'Đánh giá mức độ quan trọng, khó dễ hay ý nghĩa từ góc nhìn của đối tượng đứng trước.',
    test: /にとって/,
    priority: 89,
  },
  {
    id: 'to-shite',
    pattern: '~として',
    title: 'Với tư cách là... / Xem như là...',
    jlpt: 'N3',
    formation: 'Danh từ + として',
    explanation: 'Xác định vai trò, danh nghĩa, tư cách hoặc phân loại của chủ thể.',
    test: /として/,
    priority: 86,
  },
  {
    id: 'ni-mo-kakawarazu',
    pattern: '~にもかかわらず',
    title: 'Mặc dù... nhưng vẫn...',
    jlpt: 'N2',
    formation: 'Danh từ / Thể thường + にもかかわらず',
    explanation: 'Diễn tả kết quả trái ngược với dự đoán từ điều kiện đứng trước (văn phong trang trọng hơn のに).',
    test: /にもかかわらず|にも関わらず/,
    priority: 92,
  },
  {
    id: 'okage-de',
    pattern: '~おかげで',
    title: 'Nhờ có... nên...',
    jlpt: 'N3',
    formation: 'V/A thể thường (A-na + な, N + の) + おかげで',
    explanation: 'Nêu nguyên nhân dẫn đến kết quả tích cực, hàm ý biết ơn.',
    test: /おかげで|おかげだ|陰で/,
    priority: 88,
  },
  {
    id: 'sei-de',
    pattern: '~せいで',
    title: 'Tại vì... (đổ lỗi kết quả xấu)',
    jlpt: 'N3',
    formation: 'V/A thể thường (A-na + な, N + の) + せいで',
    explanation: 'Nêu nguyên nhân gây ra kết quả không mong muốn, mang sắc thái trách móc.',
    test: /せいで|せいだ|せいか/,
    priority: 88,
  },
  {
    id: 'tame-ni',
    pattern: '~ため(に)',
    title: 'Vì / Do (nguyên nhân) · Để (mục đích)',
    jlpt: 'N3',
    formation: 'V (thể thường) / A-i / A-na + な / N + の + ため(に)',
    explanation: 'Khi đi sau động từ quá khứ hoặc trạng thái (như 増えたため) chỉ nguyên nhân khách quan trang trọng; khi đi sau V nguyên dạng chỉ mục đích ("để làm gì").',
    test: /ため/,
    priority: 87,
  },
  {
    id: 'sarete-iru',
    pattern: '~されている / ~されています',
    title: 'Đang được... (bị động + tiếp diễn / trạng thái)',
    jlpt: 'N4',
    formation: 'Danh từ する → される → されている',
    explanation: 'Diễn tả sự việc đã được lên kế hoạch, sắp đặt hoặc thực hiện bởi một chủ thể chung và trạng thái đó hiện vẫn đang duy trì.',
    test: /されている|されています|されてい/,
    priority: 88,
  },
  {
    id: 'te-iru',
    pattern: '~ている / ~ています',
    title: 'Đang làm... / Trạng thái kết quả kéo dài',
    jlpt: 'N5',
    formation: 'Động từ chia thể て + いる / います',
    explanation: 'Diễn tả hành động đang diễn ra, thói quen lặp lại hoặc trạng thái kết quả của hành động vẫn còn tiếp diễn.',
    test: /[てで](?:いる|います|いた|いました|いない|いません)/,
    priority: 84,
  },
  {
    id: 'te-shimau',
    pattern: '~てしまう / ~ちゃう',
    title: 'Lỡ làm mất... / Hoàn tất toàn bộ',
    jlpt: 'N4',
    formation: 'Động từ thể て + しまう（khẩu ngữ: ちゃう / じゃう）',
    explanation: 'Diễn tả sự việc đã hoàn tất triệt để hoặc lỡ xảy ra ngoài ý muốn (thường kèm tiếc nuối).',
    test: /[てで]しま[うっわい]|ちゃ[うっわい]|じゃ[うっわい]/,
    priority: 85,
  },
  {
    id: 'te-oku',
    pattern: '~ておく',
    title: 'Làm sẵn... / Cứ để nguyên...',
    jlpt: 'N4',
    formation: 'Động từ thể て + おく（khẩu ngữ: ～とく）',
    explanation: 'Thực hiện trước một hành động để chuẩn bị cho việc sắp tới.',
    test: /[てで]お[くきいたけ]/,
    priority: 84,
  },
  {
    id: 'te-miru',
    pattern: '~てみる',
    title: 'Thử làm gì...',
    jlpt: 'N4',
    formation: 'Động từ thể て + みる / みます',
    explanation: 'Làm thử một hành động để xem kết quả ra sao.',
    test: /[てで]み(?:る|ます|た|ました|よう|たい)/,
    priority: 84,
  },
  {
    id: 'te-mo-ii',
    pattern: '~てもいい',
    title: 'Được phép... / Làm... cũng được',
    jlpt: 'N5',
    formation: 'Động từ / Tính từ thể て + もいい（ですか）',
    explanation: 'Xin phép hoặc cho phép thực hiện một hành động.',
    test: /[てで]もいい|[てで]もよろしい|[てで]も構わ/,
    priority: 85,
  },
  {
    id: 'te-wa-ikenai',
    pattern: '~てはいけない',
    title: 'Không được phép...',
    jlpt: 'N5',
    formation: 'Động từ thể て + はいけない / はいけません',
    explanation: 'Cấm đoán hoặc nhắc nhở quy tắc không được làm.',
    test: /[てで]はいけ(?:ない|ません)|[てで]はなら(?:ない|ぬ)/,
    priority: 86,
  },
  {
    id: 'ta-koto-ga-aru',
    pattern: '~たことがある',
    title: 'Đã từng làm gì...',
    jlpt: 'N5',
    formation: 'Động từ thể た + ことがある / ことがあります',
    explanation: 'Diễn tả kinh nghiệm đã từng trải qua trong quá khứ.',
    test: /[ただ]ことがあ(?:る|り|った)/,
    priority: 87,
  },
  {
    id: 'tsumori',
    pattern: '~つもりだ',
    title: 'Dự định làm gì...',
    jlpt: 'N4',
    formation: 'Động từ nguyên dạng / thể ない + つもりだ / つもりです',
    explanation: 'Bày tỏ ý định hoặc kế hoạch khá chắc chắn của người nói.',
    test: /つもり/,
    priority: 86,
  },
  {
    id: 'yotei',
    pattern: '~予定だ',
    title: 'Theo lịch dự kiến...',
    jlpt: 'N4',
    formation: 'Động từ nguyên dạng / Danh từ + の + 予定だ',
    explanation: 'Nêu kế hoạch hoặc lịch trình đã được ấn định.',
    test: /予定/,
    priority: 80,
  },
  {
    id: 'you-ni-naru',
    pattern: '~ようになる',
    title: 'Trở nên có thể / Bắt đầu thành thói quen...',
    jlpt: 'N4',
    formation: 'Động từ nguyên dạng / khả năng / thể ない + ようになる',
    explanation: 'Chỉ sự thay đổi dần dần về năng lực, thói quen hoặc tình trạng so với trước đây.',
    test: /ようにな(?:る|り|った)/,
    priority: 86,
  },
  {
    id: 'you-ni-suru',
    pattern: '~ようにする',
    title: 'Cố gắng duy trì / Lưu ý làm gì...',
    jlpt: 'N4',
    formation: 'Động từ nguyên dạng / thể ない + ようにする',
    explanation: 'Diễn tả nỗ lực có ý thức để hình thành thói quen hoặc đảm bảo một trạng thái.',
    test: /ように(?:する|して|します|した)/,
    priority: 86,
  },
  {
    id: 'nagara',
    pattern: '~ながら',
    title: 'Vừa... vừa... / Tuy... nhưng...',
    jlpt: 'N4',
    formation: 'Động từ bỏ ます + ながら',
    explanation: 'Một chủ thể thực hiện đồng thời hai hành động (hành động chính nằm ở vế sau); hoặc diễn tả sự tương phản ("tuy... nhưng").',
    test: /ながら/,
    priority: 83,
  },
  {
    id: 'beki-da',
    pattern: '~べきだ',
    title: 'Nên làm gì (theo lẽ phải / trách nhiệm)',
    jlpt: 'N3',
    formation: 'Động từ nguyên dạng + べきだ（する → すべき / するべき）',
    explanation: 'Đưa ra lời khuyên mạnh hoặc nhận định điều đúng đắn cần làm.',
    test: /べき(?:だ|です|では|じゃ)|すべき/,
    priority: 85,
  },
  {
    id: 'rashii',
    pattern: '~らしい',
    title: 'Nghe nói là... / Đúng chất...',
    jlpt: 'N4',
    formation: 'Thể thường + らしい / Danh từ + らしい',
    explanation: 'Phỏng đoán dựa trên thông tin nghe được hoặc dấu hiệu khách quan; khi gắn sau danh từ còn mang nghĩa "đúng bản chất của...".',
    test: /らし(?:い|く|かった)/,
    priority: 82,
  },
  {
    id: 'mitai-youda',
    pattern: '~ようだ / ~みたいだ',
    title: 'Hình như... / Giống như là...',
    jlpt: 'N4',
    formation: 'Thể thường (N + の, A-na + な) + ようだ / Thể thường + みたいだ',
    explanation: 'Suy đoán chủ quan từ quan sát cảm tính hoặc so sánh ví von.',
    test: /みたい(?:だ|です|な|に)|よう(?:だ|です|な|に)/,
    priority: 80,
  },
  {
    id: 'yasui-nikui',
    pattern: '~やすい / ~にくい',
    title: 'Dễ làm... / Khó làm...',
    jlpt: 'N4',
    formation: 'Động từ bỏ ます + やすい (dễ) / にくい (khó)',
    explanation: 'Ghép sau gốc động từ để biến thành tính từ đuôi -i chỉ tính chất dễ hay khó thực hiện.',
    test: /やす(?:い|く)|にく(?:い|く)/,
    priority: 81,
  },
  {
    id: 'sugiru',
    pattern: '~すぎる',
    title: 'Quá mức...',
    jlpt: 'N4',
    formation: 'Động từ bỏ ます / Tính từ bỏ い・な + すぎる',
    explanation: 'Diễn tả hành động hoặc tính chất vượt quá giới hạn bình thường.',
    test: /すぎ(?:る|ます|た|て|ない)/,
    priority: 82,
  },
  {
    id: 'tai',
    pattern: '~たい / ~たいです',
    title: 'Muốn làm gì...',
    jlpt: 'N5',
    formation: 'Động từ bỏ ます + たい（です）',
    explanation: 'Bày tỏ mong muốn cá nhân của người nói (biến đổi như tính từ đuôi -i).',
    test: /た(?:い|くない|かった)(?:です|だ|。|、|$)/,
    priority: 76,
  },
  {
    id: 'passive-potential',
    pattern: '~れる / ~られる',
    title: 'Thể Bị động (được/bị) hoặc Khả năng (có thể)',
    jlpt: 'N4',
    formation: 'Nhóm 1: cột u → cột a + れる (khả năng: cột e + る) · Nhóm 2: bỏ る + られる',
    explanation: 'Diễn tả chủ thể được/bị người khác tác động, khả năng thực hiện hành động, hoặc kính ngữ nhẹ.',
    test: /(?:られ|(?<![入出忘濡流])れ)(?:る|ます|た|ました|ない|ません|て|なかった)/,
    priority: 75,
  },
  {
    id: 'node',
    pattern: '~ので',
    title: 'Vì... nên... (lịch sự, mềm mỏng)',
    jlpt: 'N5',
    formation: 'Thể thường (Danh từ / Tính từ -na + な) + ので',
    explanation: 'Nêu lý do một cách nhẹ nhàng, khách quan; rất hay dùng khi xin phép, giải thích hoặc từ chối khéo.',
    test: /ので/,
    priority: 82,
  },
  {
    id: 'noni',
    pattern: '~のに',
    title: 'Mặc dù... vậy mà... / Để làm gì...',
    jlpt: 'N4',
    formation: 'Thể thường (N/A-na + な) + のに · V nguyên dạng + のに (mục đích)',
    explanation: 'Thể hiện sự bất ngờ, tiếc nuối khi kết quả trái với kỳ vọng; hoặc chỉ mục đích sử dụng/đánh giá (dùng để...).',
    test: /のに/,
    priority: 82,
  },
  {
    id: 'kara',
    pattern: '~から',
    title: 'Từ (mốc đầu) · Vì (nguyên nhân)',
    jlpt: 'N5',
    formation: 'Danh từ + から (từ mốc thời gian/nơi chốn) · Mệnh đề + から (vì...)',
    explanation: 'Đi sau danh từ chỉ điểm xuất phát về thời gian, không gian hoặc nguồn gốc; đi sau động từ/tính từ chỉ nguyên nhân, lý do.',
    test: /から/,
    priority: 65,
  },
  {
    id: 'made',
    pattern: '~まで',
    title: 'Đến / Cho đến (giới hạn kết thúc)',
    jlpt: 'N5',
    formation: 'Danh từ / Động từ nguyên dạng + まで',
    explanation: 'Chỉ điểm kết thúc hoặc giới hạn tối đa của thời gian, khoảng cách hay phạm vi.',
    test: /まで/,
    priority: 65,
  },
  {
    id: 'dake-shika',
    pattern: '~だけ / ~しか~ない',
    title: 'Chỉ... mà thôi',
    jlpt: 'N5',
    formation: 'Danh từ / V thể thường + だけ · Danh từ + しか + phủ định',
    explanation: 'だけ chỉ giới hạn trung tính ("chỉ chừng đó"); しか luôn đi kèm phủ định để nhấn mạnh sự ít ỏi ("chỉ có mỗi...").',
    test: /だけ|しか/,
    priority: 68,
  },
  // Các trợ từ cốt lõi (chỉ khớp khi là trợ từ thực sự trong cụm/câu)
  {
    id: 'particle-wa',
    pattern: 'Trợ từ は',
    title: 'Đánh dấu chủ đề của câu (đọc là "wa")',
    jlpt: 'N5',
    explanation: 'Nêu chủ đề mà câu đang bàn tới hoặc nhấn mạnh sự đối chiếu giữa hai vế.',
    test: /は/,
    priority: 40,
  },
  {
    id: 'particle-ga',
    pattern: 'Trợ từ が',
    title: 'Đánh dấu chủ ngữ / Đối tượng trạng thái · Nối vế "nhưng"',
    jlpt: 'N5',
    explanation: 'Xác định chủ thể trực tiếp thực hiện hành động/trạng thái (như 参加者が増えた), đối tượng của khả năng/sở thích, hoặc nối hai mệnh đề.',
    test: /が/,
    priority: 40,
  },
  {
    id: 'particle-wo',
    pattern: 'Trợ từ を',
    title: 'Đánh dấu tân ngữ trực tiếp (đọc là "o")',
    jlpt: 'N5',
    explanation: 'Chỉ đối tượng chịu tác động trực tiếp của ngoại động từ, hoặc nơi rời đi / băng qua.',
    test: /を/,
    priority: 40,
  },
  {
    id: 'particle-ni',
    pattern: 'Trợ từ に',
    title: 'Đích đến · Thời điểm cụ thể · Đối tượng nhận / Kết quả biến đổi',
    jlpt: 'N5',
    explanation: 'Đánh dấu thời điểm xác định, nơi tồn tại, đích hướng tới hoặc kết quả sau khi thay đổi (như 大会議室に変更します).',
    test: /に/,
    priority: 38,
  },
  {
    id: 'particle-de',
    pattern: 'Trợ từ で',
    title: 'Nơi diễn ra hành động · Phương tiện · Nguyên nhân / Phạm vi',
    jlpt: 'N5',
    explanation: 'Chỉ địa điểm xảy ra hoạt động (会議室で配ります), công cụ/ngôn ngữ sử dụng, hoặc lý do.',
    test: /で/,
    priority: 38,
  },
  {
    id: 'particle-no',
    pattern: 'Trợ từ の',
    title: 'Sở hữu / Định ngữ bổ nghĩa giữa hai danh từ',
    jlpt: 'N5',
    explanation: 'Nối danh từ đứng trước để làm rõ thuộc tính, thời gian, tầng/vị trí hoặc sở hữu cho danh từ đứng sau (明日の会議, 3階の会議室).',
    test: /の/,
    priority: 36,
  },
  {
    id: 'particle-e',
    pattern: 'Trợ từ へ',
    title: 'Hướng di chuyển / Người nhận (đọc là "e")',
    jlpt: 'N5',
    explanation: 'Chỉ phương hướng chuyển động tới một địa điểm hoặc đối tượng nhận thư/thông báo (社員の皆さまへ — Gửi tới toàn thể nhân viên).',
    test: /へ/,
    priority: 38,
  },
];

/**
 * Nhận diện tức thì các cấu trúc ngữ pháp & trợ từ xuất hiện trong `focusText` (kèm đối chiếu ngữ cảnh `fullSentence`).
 * Dùng cho cả chế độ `Từ / Cụm` (ưu tiên cấu trúc nằm trong cụm đang chạm) và `Cả câu` (bản xem nhanh offline trước khi AI trả về).
 */
export function matchOfflineGrammar(
  focusText: string,
  fullSentence?: string,
  maxItems = 5,
): OfflineGrammarNote[] {
  const target = focusText.trim();
  if (!target) return [];
  const context = (fullSentence?.trim() || target);

  const matched: GrammarRule[] = [];
  for (const rule of RULES) {
    if (!rule.test.test(target)) continue;
    if (rule.sentenceTest && !rule.sentenceTest.test(context)) continue;
    // Nếu đã khớp ~から~まで thì không lặp lại thẻ ~から đơn lẻ nữa.
    if (rule.id === 'kara' && matched.some((m) => m.id === 'kara-made')) continue;
    // Nếu đã khớp ~されている thì không lặp lại ~ている và ~られる rời rạc trên cụm ngắn.
    if ((rule.id === 'te-iru' || rule.id === 'passive-potential') && matched.some((m) => m.id === 'sarete-iru')) {
      continue;
    }
    matched.push(rule);
  }

  matched.sort((a, b) => b.priority - a.priority);

  // Trên cụm dài có cấu trúc ngữ pháp rõ (priority >= 65), hạn chế liệt kê tràn lan trợ từ đơn lẻ trừ khi còn chỗ.
  const hasHighPattern = matched.some((m) => m.priority >= 65);
  const filtered =
    hasHighPattern && [...target].length > 12
      ? matched.filter((m) => m.priority >= 60)
      : matched;

  return filtered.slice(0, maxItems).map(({ id, pattern, title, jlpt, formation, explanation }) => ({
    id,
    pattern,
    title,
    ...(jlpt ? { jlpt } : {}),
    ...(formation ? { formation } : {}),
    explanation,
  }));
}
