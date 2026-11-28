#!/usr/bin/env python3
"""Promote verified editorial records from the default branch into the durable feed."""
import argparse
from pathlib import Path

from institutions import atomic_json, read_json


def run(editorial, destination):
    seed = read_json(editorial, None)
    archive = read_json(destination, None)
    if seed is None:
        raise ValueError("Source d’archive éditoriale indisponible")
    if archive is None:
        atomic_json(destination, seed)
        return
    if seed.get("schemaVersion") != 1 or archive.get("schemaVersion") != 1:
        raise ValueError("Version de l’archive institutionnelle inconnue")
    edition = {row["id"]: row for row in seed["records"] if row.get("verification") == "verified"}
    records = {row["id"]: row for row in archive["records"]}
    changed = 0
    for key, source in edition.items():
        target = records.get(key)
        if target is None or source.get("checkedAt", "") > target.get("checkedAt", ""):
            records[key] = source
            changed += 1
    if changed:
        archive["records"] = list(records.values())
        atomic_json(destination, archive)
    print(f"Archive éditoriale : {changed} objectif(s) intégré(s).")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("editorial", type=Path)
    parser.add_argument("destination", type=Path)
    args = parser.parse_args()
    run(args.editorial, args.destination)
