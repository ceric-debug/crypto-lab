#!/usr/bin/env python3
"""Collect public, non-commercial Crypto Lab data with the Python standard library."""
import argparse
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
import json
import math
from pathlib import Path
import tempfile
from urllib.error import HTTPError
from urllib.parse import urlencode, urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener

import public_sources

UTC = timezone.utc
ASSETS = {
    "BTC": "Bitcoin", "XRP": "XRP", "HBAR": "Hedera",
    "WLFI": "World Liberty Financial", "DOGE": "Dogecoin", "ADA": "Cardano",
}
SOURCE = "Coin Metrics Community"
COIN_METRICS = "https://community-api.coinmetrics.io/v4/timeseries/asset-metrics"
COIN_METRICS_DOCS = "https://github.com/coinmetrics/product-docs/blob/master/docs/access-our-data/api/README.md"
LICENCE = "https://creativecommons.org/licenses/by-nc/4.0/"
REFERENCE_FIELDS = "ReferenceRateUSD,ReferenceRateEUR"
DAILY_FIELDS = "PriceUSD,ReferenceRateEUR,CapMrktEstUSD,CapMrktCurUSD,SplyCur,volume_reported_spot_usd_1d"


def stamp(value):
    return value.astimezone(UTC).isoformat(timespec="seconds").replace("+00:00", "Z")


def instant(value):
    try:
        if not isinstance(value, str):
            return None
        if value.endswith("Z"):
            value = value[:-1][:26] + "+00:00"
        date = datetime.fromisoformat(value)
        return date.replace(tzinfo=UTC) if date.tzinfo is None else date.astimezone(UTC)
    except (TypeError, ValueError):
        return None


def number(value, minimum=None):
    try:
        result = float(value) if not isinstance(value, bool) else math.nan
    except (TypeError, ValueError, OverflowError):
        return None
    return result if math.isfinite(result) and (minimum is None or result >= minimum) else None


def read(target, default):
    try:
        return json.loads(target.read_text(encoding="utf-8"))
    except (FileNotFoundError, ValueError):
        return default


def write(target, value):
    target.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", dir=target.parent, delete=False) as staged:
        json.dump(value, staged, ensure_ascii=False, allow_nan=False, indent=2)
        staged.write("\n")
    Path(staged.name).chmod(0o644)
    Path(staged.name).replace(target)


class SameHostRedirect(HTTPRedirectHandler):
    def redirect_request(self, request, response, code, message, headers, new_url):
        old, new = urlsplit(request.full_url), urlsplit(new_url)
        if new.scheme != "https" or old.hostname != new.hostname or new.port not in (None, 443):
            raise HTTPError(request.full_url, code, "Redirection hors source", headers, response)
        return super().redirect_request(request, response, code, message, headers, new_url)


class Collector:
    def __init__(self, path, now, force):
        self.path = path
        self.now = now
        self.force = force
        self.state = read(path / "collection.json", {"sources": {}, "journal": []})
        self.snapshot = read(path / "snapshot.json", {})
        self.opener = build_opener(SameHostRedirect())

    def due(self, key, interval):
        source = self.state["sources"].get(key, {})
        cooldown = instant(source.get("pauseUntil"))
        if cooldown and self.now < cooldown:
            return False
        attempted = instant(source.get("lastAttemptAt"))
        return self.force or not attempted or self.now - attempted >= interval

    def discover(self, key, interval, action):
        if not self.due(key, interval):
            return None
        source = self.state["sources"].setdefault(key, {})
        source["lastAttemptAt"] = stamp(self.now)
        month = self.now.strftime("%Y-%m")
        if source.get("month") != month:
            source.update(month=month, requests=0)
        source["requests"] += 1
        try:
            result = action()
            source.update(status="ok", lastSuccessAt=stamp(self.now), pauseUntil=None, error=None)
            return result
        except (OSError, ValueError, LookupError, TypeError, OverflowError) as error:
            status = getattr(error, "code", 0)
            pause = timedelta(minutes=30) if status == 429 else interval
            if status == 429:
                retry = error.headers.get("Retry-After", "")
                try:
                    retry_at = self.now + timedelta(seconds=int(retry))
                except (ValueError, OverflowError):
                    try:
                        retry_at = parsedate_to_datetime(retry)
                    except (TypeError, ValueError, OverflowError):
                        retry_at = None
                if retry_at and retry_at.tzinfo is not None:
                    pause = max(pause, min(retry_at - self.now, timedelta(days=1)))
            headline = f"HTTP {status}" if status else type(error).__name__
            source.update(status="erreur", pauseUntil=stamp(self.now + pause), error=headline)
            self.state["journal"].append({"date": stamp(self.now), "source": key, "detail": headline})
            print(f"{key}: {headline}")
            return None

    def body(self, url, payload=None):
        if urlsplit(url).scheme != "https":
            raise ValueError("HTTPS requis")
        request = Request(url, data=payload, headers={
            "User-Agent": "CryptoLab-Community/1.0",
            "Accept": "application/json, text/csv, application/xml, text/html, text/calendar",
            **({"Content-Type": "application/json"} if payload else {}),
        })
        with self.opener.open(request, timeout=9) as response:
            raw = response.read(6_000_001)
        if len(raw) > 6_000_000:
            raise ValueError("Réponse trop volumineuse")
        return raw

    def cm(self, metrics, frequency, start, symbols=ASSETS, page_size=1000):
        query = urlencode({
            "assets": ",".join(symbol.lower() for symbol in symbols), "metrics": metrics,
            "frequency": frequency, "start_time": start, "page_size": page_size,
        })
        result = json.loads(self.body(f"{COIN_METRICS}?{query}"))
        rows = result.get("data")
        if not isinstance(rows, list) or not rows or result.get("next_page_url"):
            raise ValueError("Réponse incomplète")
        validated = defaultdict(list)
        for row in rows:
            if not isinstance(row, dict):
                continue
            symbol = str(row.get("asset")).upper()
            time = instant(row.get("time"))
            if symbol not in symbols or not time or time > self.now + timedelta(minutes=2):
                continue
            validated[symbol].append((time, row))
        if not validated:
            raise ValueError("Série non reconnue")
        return {s: sorted(values, key=lambda item: item[0]) for s, values in validated.items()}

    def fetch_history(self):
        exists = all((self.path / "history" / f"{symbol}.json").is_file() for symbol in ASSETS)
        start = self.now.date() - timedelta(days=8 if exists else 750)
        data = self.discover("Coin Metrics · historique", timedelta(hours=23, minutes=55),
                             lambda: self.cm(DAILY_FIELDS, "1d", start.isoformat(), page_size=5000))
        archive = {}
        for symbol in ASSETS:
            target = self.path / "history" / f"{symbol}.json"
            previous = read(target, {})
            points = {point["date"]: point for point in previous.get("points", [])}
            if data and symbol in data:
                changed = False
                eur_by_time = {time: number(row.get("ReferenceRateEUR"), 0) for time, row in data[symbol]}
                for time, row in data[symbol]:
                    close = number(row.get("PriceUSD"), 0)
                    if not close:
                        continue
                    day = time.date().isoformat()
                    # Daily PriceUSD covers the UTC day. The next midnight EUR reference is aligned to its close.
                    close_eur = eur_by_time.get(time + timedelta(days=1))
                    volume = number(row.get("volume_reported_spot_usd_1d"), 0)
                    cap = number(row.get("CapMrktEstUSD"), 0)
                    supply = number(row.get("SplyCur"), 0)
                    point = {"date": day, "open": None, "high": None, "low": None, "close": close,
                             "closeEur": close_eur, "volume": volume, "marketCap": cap,
                             "totalSupply": supply}
                    if point != points.get(day):
                        points[day] = point
                        changed = True
                if changed:
                    previous = {"symbol": symbol, "source": SOURCE, "url": COIN_METRICS_DOCS,
                                "licence": LICENCE, "frequency": "1d", "currency": "USD",
                                "updatedAt": stamp(self.now), "points": [points[date] for date in sorted(points)]}
                    write(target, previous)
            archive[symbol] = previous.get("points", [])
        return archive

    def fetch_market(self, histories):
        minute_start = (self.now - timedelta(minutes=73)).replace(second=0, microsecond=0)
        hour_start = (self.now - timedelta(hours=26)).replace(minute=0, second=0, microsecond=0)
        minute = self.discover("Coin Metrics · prix minute", timedelta(minutes=4),
                               lambda: self.cm(REFERENCE_FIELDS, "1m", stamp(minute_start)))
        hourly = self.discover("Coin Metrics · prix horaire", timedelta(minutes=4),
                               lambda: self.cm(REFERENCE_FIELDS, "1h", stamp(hour_start)))
        results = {asset["symbol"]: asset for asset in self.snapshot.get("assets", [])
                   if isinstance(asset, dict) and asset.get("symbol") in ASSETS}
        for symbol, name in ASSETS.items():
            asset = results.get(symbol, {"name": name, "symbol": symbol, "image": None, "market": {}})
            daily = histories.get(symbol, [])
            if minute and symbol in minute:
                market = build_market(minute[symbol], (hourly or {}).get(symbol, []), daily)
                if market and market["updatedAt"] >= (asset["market"].get("updatedAt") or ""):
                    asset["market"] = market
            asset.setdefault("market", {})
            results[symbol] = asset
        self.snapshot["assets"] = [results[symbol] for symbol in ASSETS]
        dated = [item["market"].get("updatedAt") for item in results.values() if item["market"].get("updatedAt")]
        self.snapshot["marketUpdatedAt"] = max(dated, default=None)

    def run(self):
        histories = self.fetch_history()
        self.fetch_market(histories)
        public_sources.enrich(self)
        self.state["journal"] = self.state["journal"][-100:]
        self.state["updatedAt"] = stamp(self.now)
        self.snapshot.update({
            "schemaVersion": 1, "generatedAt": stamp(self.now), "sources": public_sources.SOURCES,
            "collection": self.state["sources"],
        })
        snapshot_missing_defaults = {
            "fx": {"usdToEur": None, "updatedAt": None, "source": "BCE"}, "macro": [], "onchain": {},
            "fundamentals": {}, "tokenomics": {}, "events": [], "alerts": [],
        }
        for field, default in snapshot_missing_defaults.items():
            self.snapshot.setdefault(field, default)
        self.snapshot["alerts"] = market_alerts(self.snapshot["assets"], self.snapshot["alerts"])
        print(f"Prix disponibles : {sum(bool(asset['market'].get('usd')) for asset in self.snapshot['assets'])}/6")
        write(self.path / "collection.json", self.state)
        write(self.path / "snapshot.json", self.snapshot)


def value_before(rows, target, field, tolerance):
    return next((number(row.get(field), 0) for time, row in reversed(rows) if 0 <= (target - time).total_seconds() <= tolerance
                 and number(row.get(field), 0)), None)


def daily_before(rows, target, field):
    day = (target.date() - timedelta(days=1)).isoformat()
    return next((number(row.get(field), 0) for row in reversed(rows) if row["date"] == day), None)


def percent(current, previous):
    return (current / previous - 1) * 100 if current is not None and previous else None


def build_market(minutes, hours, daily):
    time, current = minutes[-1]
    usd = number(current.get("ReferenceRateUSD"), 0)
    eur = number(current.get("ReferenceRateEUR"), 0)
    if not usd or not eur:
        return None
    fields = {"usd": usd, "eur": eur, "updatedAt": stamp(time), "source": SOURCE, "url": COIN_METRICS_DOCS}
    for currency, value, daily_field in [("USD", usd, "close"), ("EUR", eur, "closeEur")]:
        suffix = "Eur" if currency == "EUR" else ""
        reference = f"ReferenceRate{currency}"
        comparisons = {
            "1h": value_before(minutes, time - timedelta(hours=1), reference, 180),
            "24h": value_before(hours, time - timedelta(hours=24), reference, 3600),
            "7d": daily_before(daily, time - timedelta(days=7), daily_field),
            "30d": daily_before(daily, time - timedelta(days=30), daily_field),
            "1y": daily_before(daily, time - timedelta(days=365), daily_field),
        }
        fields.update({f"change{period}{suffix}": percent(value, previous) for period, previous in comparisons.items()})
    latest_daily = daily[-1] if daily else {}
    estimated_cap = latest_daily.get("marketCap")
    daily_close = latest_daily.get("close")
    daily_close_eur = latest_daily.get("closeEur")
    daily_fx = daily_close_eur / daily_close if daily_close and daily_close_eur else None
    volume = latest_daily.get("volume")
    fields.update({
        "marketCapUsd": estimated_cap, "marketCapEur": estimated_cap * daily_fx if estimated_cap and daily_fx else None,
        "volumeUsd": volume, "volumeEur": volume * daily_fx if volume is not None and daily_fx else None,
        "circulatingSupply": estimated_cap / daily_close if estimated_cap and daily_close else None,
        "maxSupply": None, "totalSupply": latest_daily.get("totalSupply"),
        "athUsd": None, "athEur": None, "athChangeUsd": None, "athChangeEur": None,
        "fullyDilutedValuationUsd": None, "fullyDilutedValuationEur": None,
        "dailyMetricsAt": latest_daily.get("date"),
        "notes": "Prix de référence à la minute. Variations longues comparées à la clôture UTC. "
                 "Capitalisation estimée, offre implicite et volume spot observé à la dernière clôture.",
    })
    return fields


def market_alerts(assets, previous):
    alerts = {event["id"]: event for event in previous if event.get("id")}
    for asset in assets:
        market = asset["market"]
        change = market.get("change1h")
        timestamp = market.get("updatedAt")
        if change is None or not timestamp or abs(change) < 8:
            continue
        symbol = asset["symbol"]
        side = "hausse" if change > 0 else "baisse"
        identifier = f"{symbol}-{timestamp[:13]}-{side}"
        alerts.setdefault(identifier, {
            "id": identifier, "date": timestamp, "symbol": symbol, "severity": "vigilance",
            "title": f"{symbol} · {side} rapide", "detail": f"{change:+.2f} % en 1 h (seuil de 8 %)",
            "source": SOURCE, "url": COIN_METRICS_DOCS,
        })
    return sorted(alerts.values(), key=lambda alert: alert["date"], reverse=True)[:250]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--data", type=Path, default=Path("data"))
    parser.add_argument("--force", action="store_true", help="Force les collectes hors fenêtres de temporisation")
    args = parser.parse_args()
    Collector(args.data, datetime.now(UTC), args.force).run()


if __name__ == "__main__":
    main()
