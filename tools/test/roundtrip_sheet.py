"""Part of check_auction_roundtrip.js: last season's contract sheet turned into next season's, the way the commissioner
does it by hand (docs/AUCTION_SUMMER.md): a copy of the sheet, one season column off the front and one on the end, the
auction room's two copies pasted under the last row. argv: old.xlsx new.xlsx rows.tsv first_season tidy(0/1)
tidy = 1 also deletes the old rows nobody needs: deals that have ended, and the minors rows of prospects who signed. A row
with a salary still in the new season stays (a player dropped with years left: his old team's dead cap)."""
import sys
import warnings

import openpyxl

warnings.filterwarnings("ignore")
old, new, tsv, y0, tidy = sys.argv[1], sys.argv[2], sys.argv[3], int(sys.argv[4]), sys.argv[5] == "1"
sy = lambda y: f"{y}-{str(y + 1)[2:]}"
wb = openpyxl.load_workbook(old, data_only=True)
ws = wb["Contract Sheet"]
hdr = [c.value for c in ws[1]]
c0 = hdr.index(sy(y0 - 2)) + 1          # last sheet's first season column: the season before last, no longer needed
ws.delete_cols(c0)
hdr = [c.value for c in ws[1]]
ws.cell(1, hdr.index(sy(y0 + 5)) + 2).value = sy(y0 + 6)
for i, h in enumerate(hdr):
    if h and str(h).startswith("Age ("):
        ws.cell(1, i + 1).value = f"Age (9/16/{y0 % 100})"
rows = [r.split("\t") for r in open(tsv, encoding="utf-8").read().split("\n") if r.strip()]
if tidy:
    names = {r[0] for r in rows}
    cy = hdr.index(sy(y0)) + 1
    for r in range(ws.max_row, 1, -1):
        n, ct, v = (ws.cell(r, c).value for c in (1, 7, cy))
        if n and (n in names if ct == "MNR" else not isinstance(v, (int, float))):
            ws.delete_rows(r)
last = max(r for r in range(1, ws.max_row + 1) if ws.cell(r, 1).value)
for i, r in enumerate(rows):
    for j, v in enumerate(r):   # a paste turns "3.42" into a number, as Google Sheets does
        try:
            v = float(v) if v.strip() else None
        except ValueError:
            pass
        ws.cell(last + 1 + i, j + 1).value = v
del wb[f"{y0 - 1} Offseason Action"]     # the season before last's tab; last summer's stays as it was
wb.save(new)
print(len(rows), "rows pasted under row", last)
