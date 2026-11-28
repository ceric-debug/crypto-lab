#!/usr/bin/env python3
"""Reject an invalid public feed before GitHub Pages publication."""
from datetime import date, datetime
import json
import math
from pathlib import Path
import sys

SYMBOLS = {"BTC", "XRP", "HBAR", "WLFI", "DOGE", "ADA"}


def number(value):
    return type(value) in (int, float) and math.isfinite(value)


def verify(path):
    snapshot = json.loads((path / "snapshot.json").read_text(encoding="utf-8"))
    if snapshot.get("schemaVersion") != 1:
        raise ValueError("Version du schéma inconnue")
    rows = snapshot.get("assets", [])
    if {row.get("symbol") for row in rows} != SYMBOLS or len(rows) != len(SYMBOLS):
        raise ValueError("Actifs manquants ou dupliqués")
    if not any(row["market"].get("usd") for row in rows):
        raise ValueError("Aucune cotation publique à publier")
    for row in rows:
        code, market = row["symbol"], row["market"]
        if not market:
            continue
        for currency in ("usd", "eur"):
            price = market[currency]
            if not number(price) or price <= 0:
                raise ValueError(f"{code} · cotation invalide")
        if market.get("source") != "Coin Metrics Community":
            raise ValueError(f"{code} · source sans autorisation de republication")
        datetime.fromisoformat(market["updatedAt"].replace("Z", "+00:00"))
        historyfile = path / "history" / f"{code}.json"
        if not historyfile.exists():
            continue
        history = json.loads(historyfile.read_text(encoding="utf-8"))
        if history.get("symbol") != code or history.get("source") != "Coin Metrics Community":
            raise ValueError(f"{code} · provenance historique invalide")
        dates = [date.fromisoformat(point["date"]) for point in history["points"]]
        if dates != sorted(set(dates)) or any(not number(point["close"]) or point["close"] <= 0 for point in history["points"]):
            raise ValueError(f"{code} · observations historiques invalides")
    return sum(len(json.loads(file.read_text(encoding="utf-8"))["points"]) for file in (path / "history").glob("*.json"))


if __name__ == "__main__":
    root = Path(sys.argv[1] if len(sys.argv) > 1 else "data")
    print(f"Flux validé · {verify(root)} clôtures historiques")
