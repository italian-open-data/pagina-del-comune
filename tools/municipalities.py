"""Writes data/municipalities.json, the list the search needs: ISTAT code, name, code of the province.

Usage: python3 tools/municipalities.py <database>
The database is italian-open-data.sqlite, in the latest release of italian-open-data. Run it again when a municipality changes.
"""
import json
import pathlib
import sqlite3
import sys

db = sqlite3.connect(f"file:{sys.argv[1]}?mode=ro", uri=True)
rows = db.execute(
    "SELECT m.istat_code, m.name, coalesce(p.code, p.name) FROM municipality m "
    "JOIN province p ON p.istat_code = m.province_code ORDER BY m.name, m.istat_code").fetchall()
text = "[\n" + ",\n".join(json.dumps(r, ensure_ascii=False, separators=(",", ":")) for r in rows) + "\n]\n"
pathlib.Path(__file__).parent.parent.joinpath("data/municipalities.json").write_text(text, encoding="utf8")
print(len(rows), "municipalities")
