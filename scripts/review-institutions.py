"""Fusionne une vérification éditoriale ponctuelle dans l’archive des objectifs."""
import argparse
import datetime as dt
import importlib.util
import math
import re
from pathlib import Path
from urllib.parse import urlsplit

spec = importlib.util.spec_from_file_location('institutions', Path(__file__).with_name('institutions.py'))
institutions = importlib.util.module_from_spec(spec)
spec.loader.exec_module(institutions)


def validate(row):
    required = ['institution', 'symbol', 'price', 'currency', 'publishedAt', 'targetDate',
                'scenario', 'kind', 'sourceUrl', 'source', 'reasoning']
    missing = [key for key in required if not row.get(key)]
    if missing:
        raise ValueError(f'Champs requis absents : {", ".join(missing)}')
    if row['symbol'] not in institutions.ASSETS or row['currency'] not in ('EUR', 'USD'):
        raise ValueError('Actif ou devise hors périmètre')
    if row['scenario'] not in ('central', 'bull', 'bear') or row['kind'] not in ('endpoint', 'peak'):
        raise ValueError('Type ou scénario invalide')
    if type(row['price']) not in (int, float) or not math.isfinite(row['price']) or row['price'] <= 0:
        raise ValueError('Montant invalide')
    published = dt.date.fromisoformat(row['publishedAt'])
    limit = dt.date.fromisoformat(row['targetDate'])
    if published > dt.datetime.now(dt.timezone.utc).date() or limit < published:
        raise ValueError('Publication ou échéance incohérente')
    host = urlsplit(row['sourceUrl']).hostname
    if not host or '.' not in host or not institutions.secure_url(row['sourceUrl'], {host}):
        raise ValueError('Lien de publication HTTPS requis')
    if row['kind'] == 'peak' and row.get('windowStart'):
        window = dt.date.fromisoformat(row['windowStart'])
        if window < published or window > limit:
            raise ValueError('Fenêtre de suivi incohérente')
    allowed = {*required, 'id', 'analyst', 'datePrecision', 'windowStart', 'assumptions', 'relatedForecast',
               'revisedFrom', 'peakDirection'}
    record = {key: value for key, value in row.items() if key in allowed}
    if not re.fullmatch(r'[A-Za-z0-9-]{6,90}', record.get('id', '')):
        raise ValueError('Identifiant stable requis (6 à 90 caractères : lettres, chiffres et tirets)')
    return record


def merge(path, file):
    result = institutions.read_json(path, None)
    if not result or result.get('schemaVersion') != 1:
        raise ValueError('Archive institutionnelle indisponible')
    reviewed = institutions.read_json(file, None)
    if isinstance(reviewed, dict):
        reviewed = reviewed.get('records') if 'records' in reviewed else [reviewed]
    if not reviewed or not isinstance(reviewed, list):
        raise ValueError('Document de validation vide')
    archive = {row['id']: row for row in result['records']}
    for row in reviewed:
        record = validate(row)
        if record['id'] in archive:
            raise ValueError(f"L'identifiant {record['id']} existe. Utiliser un nouvel identifiant et une référence de révision.")
        if record.get('revisedFrom'):
            old = archive.get(record['revisedFrom'])
            if not old or any(old.get(key) != record.get(key) for key in
                              ('institution', 'symbol', 'targetDate', 'currency', 'scenario', 'kind')):
                raise ValueError('Révision incohérente')
            if record['publishedAt'] <= old['publishedAt']:
                raise ValueError('La révision doit être postérieure à l’objectif initial')
            record['previousPrice'] = old['price']
            record['revision'] = 'up' if record['price'] > old['price'] else 'down' if record['price'] < old['price'] else 'unchanged'
        record.update(verification='verified', checkedAt=institutions.stamp(),
                      verificationMethod='Vérification éditoriale de la publication originale')
        archive[record['id']] = record
    result.update(records=list(archive.values()), generatedAt=institutions.stamp())
    institutions.atomic_json(path, result)
    print(f'{len(reviewed)} objectif(s) archivé(s).')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('review', type=Path)
    parser.add_argument('--archive', type=Path, default=Path('data/institutions.json'))
    options = parser.parse_args()
    merge(options.archive, options.review)
