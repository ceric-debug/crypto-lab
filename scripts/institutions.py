"""Collecte des métadonnées de flux officiels, sans interpréter leur contenu comme des instructions."""
import argparse
import concurrent.futures
import datetime as dt
import email.utils
import hashlib
from html.parser import HTMLParser
import json
from pathlib import Path
import re
import sys
import tempfile
from urllib.error import HTTPError
from urllib.parse import urljoin, urlsplit, urlunsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener
import xml.etree.ElementTree as ET

LIMIT = 2_500_000
TIMEOUT = 10
AGENT = 'CryptoLab/0.1 (lecteur de flux publics non commercial)'
ASSETS = {
    'BTC': r'\b(?:bitcoin|btc)\b', 'XRP': r'\b(?:xrp|ripple)\b',
    'HBAR': r'\b(?:hedera|hbar)\b', 'WLFI': r'\b(?:world liberty financial|wlfi)\b',
    'DOGE': r'\b(?:dogecoin|doge)\b', 'ADA': r'\b(?:cardano|ada)\b',
}
CUE = re.compile(r'price target|forecast|outlook|could reach|valu(?:e|ation)|project(?:ion|s|ed)', re.I)
MONEY = re.compile(r'(?<![\w$])(?:US\$\s*|\$\s*|USD\s*|EUR\s*|€\s*)([0-9][\d,]*(?:\.\d+)?)\s*(million\b|billion\b|thousand\b|[kmb]\b)?', re.I)
ENDPOINT = re.compile(r'\b(?:at|for|as of)\s+(?:the\s+)?(?:end of\s+|year[- ]end\s+)(20[2-5]\d)\b', re.I)
PUBLISHER_CLAIM = re.compile(
    r'^our (?:published )?(bear|base|bull)[ -]case (?:bitcoin|btc) price target for '
    r'(?:the end of|year[- ]end) (20[2-5]\d) (?:is|remains) '
    r'(?:US\$\s*|\$\s*|USD\s*|EUR\s*|€\s*)[0-9][\d,]*(?:\.\d+)?'
    r'\s*(?:million|billion|thousand|[kmb])?\.?$', re.I)
CONTROL = re.compile(r'[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]')


def stamp():
    return dt.datetime.now(dt.timezone.utc).isoformat(timespec='seconds').replace('+00:00', 'Z')


def read_json(path, default):
    if not path.is_file():
        return default
    with path.open(encoding='utf-8') as file:
        return json.load(file)


def atomic_json(path, value):
    with tempfile.NamedTemporaryFile(mode='w', encoding='utf-8', dir=path.parent, delete=False) as file:
        json.dump(value, file, ensure_ascii=False, indent=2, allow_nan=False)
        file.write('\n')
    temporary = Path(file.name)
    temporary.chmod(0o644)
    temporary.replace(path)


def secure_url(value, hosts):
    try:
        url = urlsplit(value)
        if url.scheme == 'https' and url.hostname in hosts and not url.username and not url.password and url.port in (None, 443):
            return urlunsplit((url.scheme, url.netloc, url.path, url.query, ''))
    except (ValueError, TypeError):
        pass
    return None


class AllowedRedirects(HTTPRedirectHandler):
    def __init__(self, hosts):
        self.hosts = hosts

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        if not secure_url(newurl, self.hosts):
            raise ValueError('Redirection hors des domaines autorisés')
        return super().redirect_request(req, fp, code, msg, headers, newurl)


class PlainText(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.parts = []
        self.hidden = 0

    def handle_starttag(self, tag, attrs):
        if tag in ('script', 'style', 'template'):
            self.hidden += 1

    def handle_endtag(self, tag):
        if tag in ('script', 'style', 'template'):
            self.hidden = max(0, self.hidden - 1)

    def handle_data(self, text):
        if not self.hidden:
            self.parts.append(text)


def clean(value, limit):
    parser = PlainText()
    parser.feed(value or '')
    return ' '.join(CONTROL.sub(' ', ' '.join(parser.parts)).split())[:limit]


def localname(tag):
    return tag.rsplit('}', 1)[-1]


def child_text(node, *names):
    return next((' '.join(child.itertext()) for child in node if localname(child.tag) in names), '')


def publication_date(value):
    try:
        return dt.datetime.fromisoformat(value.replace('Z', '+00:00')).date().isoformat()
    except ValueError:
        try:
            return email.utils.parsedate_to_datetime(value).date().isoformat()
        except (ValueError, TypeError, OverflowError):
            return None


def extract_candidate(body, symbols, published):
    if not CUE.search(body) or len(symbols) != 1:
        return None
    candidates = []
    for sentence in re.split(r'(?<=[.!?])\s+', body):
        amounts, horizons = list(MONEY.finditer(sentence)), list(ENDPOINT.finditer(sentence))
        if len(amounts) != 1 or len(horizons) != 1 or not CUE.search(sentence):
            continue
        if not re.search(ASSETS[symbols[0]], sentence, re.I):
            continue
        amount = amounts[0]
        year = horizons[0][1]
        expiry = year + '-12-31'
        if not published or expiry < published:
            continue
        currency = 'EUR' if amount[0].upper().startswith(('EUR', '€')) else 'USD'
        scale = {'k': 1_000, 'm': 1_000_000, 'b': 1_000_000_000}.get((amount[2] or '')[:1].lower(), 1)
        if (amount[2] or '').lower() == 'thousand':
            scale = 1_000
        price = float(amount[1].replace(',', '')) * scale
        if 0 < price < 1e12:
            scenarios = [name for name in ('bear', 'base', 'bull') if re.search(r'\b' + name + r'[ -]case\b', sentence, re.I)]
            candidates.append({'price': price, 'currency': currency, 'targetDate': expiry,
                               'scenario': (scenarios[0].replace('base', 'central') if len(scenarios) == 1 else None)})
    return candidates[0] if len(candidates) == 1 else None


def publisher_record(source, publication, text, analyst):
    # A podcast can report a guest's target. Only a standalone first-person
    # assertion with a named author, an endpoint and one case is promotable.
    candidate = publication.get('candidate')
    if not source.get('publisherClaims') or not analyst or not candidate or not candidate.get('scenario'):
        return None
    if not re.fullmatch(r"[A-Za-zÀ-ÿ][A-Za-zÀ-ÿ.' -]{2,95}", analyst) or not any(char == ' ' for char in analyst):
        return None
    claim = [sentence.strip() for sentence in re.split(r'(?<=[.!?])\s+', text)
             if PUBLISHER_CLAIM.fullmatch(sentence.strip())]
    if len(claim) != 1 or extract_candidate(claim[0], publication['symbols'], publication['publishedAt']) != candidate:
        return None
    identifier = hashlib.sha256((publication['id'] + '|' + json.dumps(candidate, sort_keys=True)).encode()).hexdigest()[:20]
    return dict(candidate, id='rss-' + identifier, institution=publication['institution'], analyst=analyst,
                symbol=publication['symbols'][0], publishedAt=publication['publishedAt'], kind='endpoint',
                datePrecision='year', source=publication['title'], sourceUrl=publication['sourceUrl'],
                reasoning=None, assumptions=[], verification='verified', checkedAt=publication['checkedAt'],
                verificationMethod='Phrase explicite à la première personne dans un flux officiel autorisé')


def parse_feed(body, source, now):
    if b'<!DOCTYPE' in body.upper() or b'<!ENTITY' in body.upper():
        raise ValueError('DTD ou entités externes interdites')
    root = ET.fromstring(body)
    if localname(root.tag) not in ('rss', 'feed', 'RDF'):
        raise ValueError('Document différent d’un flux RSS/Atom')
    hosts = set(source.get('linkHosts', [])) | {urlsplit(source['url']).hostname}
    entries = []
    for node in (entry for entry in root.iter() if localname(entry.tag) in ('item', 'entry')):
        title = clean(child_text(node, 'title'), 180)
        raw_text = clean(child_text(node, 'description', 'summary', 'content'), 3000)
        date = publication_date(child_text(node, 'published', 'pubDate', 'date') or child_text(node, 'updated'))
        links = (child.get('href', '') or child.text or '' for child in node
                 if localname(child.tag) == 'link' and child.get('rel', 'alternate') == 'alternate')
        url = next((safe for link in links if (safe := secure_url(urljoin(source['url'], link.strip()), hosts))), None)
        if not url or not title or (date and date > now[:10]):
            continue
        category = source['category']
        symbols = [symbol for symbol in source['symbols'] if re.search(ASSETS[symbol], title + ' ' + raw_text, re.I)]
        if category == 'protocol':
            symbols = source['symbols']
        elif not symbols and not (category == 'regulatory' and re.search(r'\b(?:crypto|stablecoin|digital assets?)\b', title, re.I)):
            continue
        record = {'id': hashlib.sha256((source['id'] + '|' + url).encode()).hexdigest()[:20],
                  'institution': source['institution'], 'title': title, 'sourceUrl': url,
                  'publishedAt': date, 'checkedAt': now, 'symbols': symbols, 'category': category,
                  'status': 'verified' if category in ('regulatory', 'protocol') else 'review'}
        if category == 'institutional':
            detected = extract_candidate(title + '. ' + raw_text, symbols, date)
            if detected:
                record['candidate'] = detected
                analyst = clean(child_text(node, 'creator', 'author'), 100)
                target = publisher_record(source, record, title + '. ' + raw_text, analyst)
                if target:
                    record['verifiedTarget'] = target
                    record['status'] = 'verified'
        entries.append(record)
    return entries


def fetch(source, previous, now):
    url = source['url']
    hosts = {urlsplit(url).hostname, *source.get('linkHosts', [])}
    if not secure_url(url, hosts):
        raise ValueError('Adresse de flux invalide')
    headers = {'User-Agent': AGENT, 'Accept': 'application/rss+xml, application/atom+xml, application/xml, text/xml'}
    for key, header in [('etag', 'If-None-Match'), ('lastModified', 'If-Modified-Since')]:
        if previous.get(key):
            headers[header] = previous[key]
    try:
        with build_opener(AllowedRedirects(hosts)).open(Request(url, headers=headers), timeout=TIMEOUT) as response:
            body = response.read(LIMIT + 1)
            if len(body) > LIMIT:
                raise ValueError('Flux trop volumineux')
            return parse_feed(body, source, now), {'etag': response.headers.get('ETag'),
                      'lastModified': response.headers.get('Last-Modified'), 'checkedAt': now, 'status': 'verified'}
    except HTTPError as error:
        if error.code == 304:
            return [], dict(previous, checkedAt=now, status='verified')
        raise ValueError('HTTP ' + str(error.code)) from None


def run(data, config, offline):
    now = stamp()
    path = data / 'institutions.json'
    result = read_json(path, {'schemaVersion': 1, 'records': [], 'publications': []})
    if result.get('schemaVersion') != 1:
        raise ValueError('Version du fichier institutionnel inconnue')
    sources = read_json(config, [])
    publications = {item['id']: item for item in result.get('publications', [])}
    archive = {item['id']: item for item in result['records']}
    existing = {item['id']: item for item in result.get('coverage', [])}
    coverage = {}
    for source in sources:
        coverage[source['id']] = dict({'id': source['id'], 'institution': source['institution'],
            'reference': source.get('reference', source['url']), 'symbols': source['symbols'],
            'status': 'unavailable', 'mode': source['type']}, **{key: value for key, value in existing.get(source['id'], {}).items()
                     if key in ('status', 'checkedAt', 'lastSuccess', 'etag', 'lastModified', 'error')})
    if not offline:
        feeds = [source for source in sources if source['type'] == 'rss']
        with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
            pending = {pool.submit(fetch, source, coverage[source['id']], now): source['id'] for source in feeds}
            for future in concurrent.futures.as_completed(pending):
                key = pending[future]
                try:
                    rows, updates = future.result()
                    for row in rows:
                        target = row.pop('verifiedTarget', None)
                        if target and target['id'] not in archive:
                            keys = ('institution', 'symbol', 'targetDate', 'currency', 'scenario', 'kind')
                            revisions = [record for record in archive.values()
                                if all(record[key] == target[key] for key in keys)
                                and record['publishedAt'] < target['publishedAt']]
                            previous = max(revisions, key=lambda record: (record['publishedAt'], record['id']), default=None)
                            if previous is not None:
                                target.update(previousPrice=previous['price'], revisedFrom=previous['id'],
                                    revision=('up' if target['price'] > previous['price'] else
                                              'down' if target['price'] < previous['price'] else 'unchanged'))
                            archive[target['id']] = target
                        publications[row['id']] = row
                    coverage[key].pop('error', None)
                    coverage[key].update(updates, lastSuccess=now)
                except (ValueError, OSError, ET.ParseError) as error:
                    detail = str(error)[:130]
                    coverage[key].update(status='unavailable', checkedAt=now, error=detail)
                    print(f'{key}: {detail}', file=sys.stderr)
    result.update(generatedAt=now, records=list(archive.values()),
        publications=sorted(publications.values(), key=lambda row: (row.get('publishedAt') or '', row['id']), reverse=True),
        coverage=list(coverage.values()))
    atomic_json(path, result)
    print(f"Veille: {len(result['records'])} objectifs archivés, {len(publications)} publications et {len(coverage)} sources.")


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--data', type=Path, default=Path('data'))
    parser.add_argument('--sources', type=Path, default=Path(__file__).with_name('institutions-sources.json'))
    parser.add_argument('--offline', action='store_true')
    args = parser.parse_args()
    args.data.mkdir(parents=True, exist_ok=True)
    run(args.data, args.sources, args.offline)
