"""Scrive dati/comuni.json, l'elenco che serve alla ricerca: codice ISTAT, nome, sigla della provincia.

Uso: python3 strumenti/comuni.py <database>
Il database è italian-open-data.sqlite, nell'ultima release di italian-open-data. Va rifatto quando cambia un comune.
"""
import json
import pathlib
import sqlite3
import sys

db = sqlite3.connect(f"file:{sys.argv[1]}?mode=ro", uri=True)
righe = db.execute(
    "SELECT m.istat_code, m.name, coalesce(p.code, p.name) FROM municipality m "
    "JOIN province p ON p.istat_code = m.province_code ORDER BY m.name, m.istat_code").fetchall()
testo = "[\n" + ",\n".join(json.dumps(r, ensure_ascii=False, separators=(",", ":")) for r in righe) + "\n]\n"
pathlib.Path(__file__).parent.parent.joinpath("dati/comuni.json").write_text(testo, encoding="utf8")
print(len(righe), "comuni")
