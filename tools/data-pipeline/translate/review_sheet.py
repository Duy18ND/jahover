"""Tạo bảng chấm Excel từ data/vi/pilot.json.

Chạy: python tools/data-pipeline/translate/review_sheet.py <pilot.json> <bảng.xlsx>
Cần openpyxl. Không ghi đè bảng đã có để khỏi mất điểm đã chấm.
"""
import json
import sys
from pathlib import Path

from openpyxl import Workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.worksheet.datavalidation import DataValidation

HEADERS = ["#", "Từ", "Cách đọc", "Loại từ", "Nghĩa tiếng Anh", "Nghĩa tiếng Việt", "Cảnh báo", "Chấm", "Ghi chú / sửa thành", "Mã"]
WIDTHS = [5, 14, 18, 14, 46, 46, 24, 10, 36, 13]
GRADES = ["Đúng", "Gượng", "Sai"]
TARGET = 0.9

source, target = Path(sys.argv[1]), Path(sys.argv[2])
if target.exists():
    sys.exit(f"{target} đã tồn tại. Đổi tên hoặc xóa trước khi tạo lại.")
rows = json.loads(source.read_text(encoding="utf-8"))
if not rows:
    sys.exit("Không có mục nào để chấm.")

line = Side(style="thin", color="D1D5DB")
border = Border(left=line, right=line, top=line, bottom=line)
wrap = Alignment(wrap_text=True, vertical="top")
head_fill, input_fill = PatternFill("solid", fgColor="1F2937"), PatternFill("solid", fgColor="FEF6E4")

wb = Workbook()
summary = wb.active
summary.title = "Ket_Qua"
ws = wb.create_sheet("Cham")
ws.append(HEADERS)
for cell, width in zip(ws[1], WIDTHS):
    cell.font, cell.fill = Font(bold=True, color="FFFFFF"), head_fill
    ws.column_dimensions[cell.column_letter].width = width


def numbered(senses):
    texts = ["; ".join(s) for s in senses]
    return texts[0] if len(texts) == 1 else "\n".join(f"{i}. {t}" for i, t in enumerate(texts, 1))


for n, row in enumerate(rows, 1):
    pos = sorted({p for s in row["senses"] for p in s.get("pos", [])}) or ["Kanji"]
    reading = row["reading"] + (f"\n[{row['hanViet']}]" if row.get("hanViet") else "")
    english = numbered([s["en"] for s in row["senses"]])
    vietnamese = numbered(row["vi"])
    ws.append([n, row["word"], reading, ", ".join(pos), english, vietnamese, "\n".join(row["warnings"]), None, None, row["key"]])
    for cell in ws[n + 1]:
        cell.alignment, cell.border = wrap, border
        # Chuỗi bắt đầu bằng "=" vẫn là chữ, không phải công thức.
        if isinstance(cell.value, str):
            cell.data_type = "s"
    ws.cell(n + 1, 2).font = Font(name="Yu Gothic", size=13)
    for column in (8, 9):
        ws.cell(n + 1, column).fill = input_fill
    lines = max(sum(len(part) // 44 + 1 for part in text.split("\n")) for text in (english, vietnamese))
    ws.row_dimensions[n + 1].height = max(30, 15 * lines)

last = len(rows) + 1
grades = DataValidation(type="list", formula1=f'"{",".join(GRADES)}"', allow_blank=True, showErrorMessage=True)
ws.add_data_validation(grades)
grades.add(f"H2:H{last}")
ws.freeze_panes = "C2"
ws.auto_filter.ref = f"A1:J{last}"

count = lambda grade: f'=COUNTIF(Cham!$H$2:$H${last},"{grade}")'
for record in [
    ["Bảng chấm bản dịch thử (T008)", None],
    ["Model", ", ".join(sorted({r["model"] for r in rows}))],
    ["Tổng số mục", len(rows)],
    ["Đúng — đúng nghĩa, tự nhiên", count("Đúng")],
    ["Gượng — đúng nghĩa, câu chữ chưa hay", count("Gượng")],
    ["Sai — sai hoặc thiếu ít nhất một nghĩa", count("Sai")],
    ["Chưa chấm", "=B3-B4-B5-B6"],
    ["Tỷ lệ đúng nghĩa (Đúng + Gượng)", "=IF(B3=B7,0,(B4+B5)/(B3-B7))"],
    ["Ngưỡng cần đạt", TARGET],
    ["Kết luận", '=IF(B7>0,"Chưa chấm xong",IF(B8>=B9,"ĐẠT","CHƯA ĐẠT"))'],
    [None, None],
    ["Chấm ở cột H của sheet Cham. Mục có nhiều nghĩa: chỉ cần một nghĩa sai là chấm Sai.", None],
]:
    summary.append(record)
summary["A1"].font = Font(bold=True, size=14)
summary["B8"].number_format = summary["B9"].number_format = "0.0%"
summary["A10"].font = summary["B10"].font = Font(bold=True)
summary.column_dimensions["A"].width, summary.column_dimensions["B"].width = 44, 30

target.parent.mkdir(parents=True, exist_ok=True)
wb.save(target)
print(f"Đã tạo {target} với {len(rows)} mục")
