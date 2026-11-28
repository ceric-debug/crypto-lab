"""Official macroeconomic and network sources for the market snapshot."""
from datetime import date, datetime, time, timedelta, timezone
from html import unescape
import json
import math
import re
import xml.etree.ElementTree as ET
from zoneinfo import ZoneInfo

FED_MEETINGS = "https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm"
FED_EFFR = "https://markets.newyorkfed.org/api/rates/unsecured/effr/last/30.json"
BLS_API = "https://api.bls.gov/publicAPI/v2/timeseries/data/"
BLS_ICS = "https://www.bls.gov/schedule/news_release/bls.ics"
BLS_CPI = "https://www.bls.gov/schedule/news_release/cpi.htm"
BLS_EMPLOYMENT = "https://www.bls.gov/schedule/news_release/empsit.htm"
BEA_SCHEDULE = "https://www.bea.gov/news/schedule/"
BEA_PCE = "https://www.bea.gov/data/personal-consumption-expenditures-price-index"
TREASURY = "https://home.treasury.gov/resource-center/data-chart-center/interest-rates/pages/xml"
ECB_FX = "https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml"
HEDERA = "https://mainnet-public.mirrornode.hedera.com/api/v1/network/"
CM_DOCS = "https://docs.coinmetrics.io/getting-started"
CC = "https://creativecommons.org/licenses/by-nc/4.0/"
ASSETS = ["BTC", "XRP", "HBAR", "WLFI", "DOGE", "ADA"]
US_EASTERN = ZoneInfo("America/New_York")
DAY = timedelta(hours=23, minutes=55)
HOUR = timedelta(minutes=55)
MONTH = {name: index for index, name in enumerate(
    "January February March April May June July August September October November December".split(), 1)}
MONTH.update({name[:3]: index for name, index in list(MONTH.items())})

SOURCES = [
    {"label": "Coin Metrics Community", "url": CM_DOCS, "licence": CC, "scope": "Marché, historique et on-chain"},
    {"label": "CoinGecko", "url": "https://www.coingecko.com/en/api", "scope": "Affichage direct des cotations et données de marché"},
    {"label": "Kraken", "url": "https://docs.kraken.com/api-reference/market-data/get-ohlc-data",
     "scope": "Affichage direct des bougies du marché au comptant USD"},
    {"label": "BCE", "url": ECB_FX, "scope": "Taux de change de référence"},
    {"label": "Federal Reserve", "url": FED_MEETINGS, "scope": "Calendrier FOMC"},
    {"label": "Federal Reserve Bank of New York", "url": FED_EFFR, "scope": "Taux et fourchette des Fed Funds"},
    {"label": "Bureau of Labor Statistics", "url": "https://www.bls.gov/developers/", "scope": "IPC, emploi et calendrier"},
    {"label": "Bureau of Economic Analysis", "url": BEA_PCE, "scope": "PCE et calendrier"},
    {"label": "U.S. Treasury", "url": TREASURY, "scope": "Rendement du Trésor américain à 10 ans"},
    {"label": "Hedera Mirror Node", "url": HEDERA + "stake", "scope": "Staking et offre HBAR"},
]

BLS_SEED = {
    "ipc": [
        "2026-12-10", "2027-01-13", "2027-02-11", "2027-03-10", "2027-04-13", "2027-05-12",
        "2027-06-10", "2027-07-14", "2027-08-12", "2027-09-14", "2027-10-14", "2027-11-10", "2027-12-10",
    ],
    "emploi": [
        "2026-12-04", "2027-01-08", "2027-02-05", "2027-03-05", "2027-04-02", "2027-05-07", "2027-06-04",
        "2027-07-02", "2027-08-06", "2027-09-03", "2027-10-08", "2027-11-05", "2027-12-03",
    ],
}

FACTS_CHECKED = "2026-11-28"
NETWORK_FACTS = {
    "BTC": ("Bitcoin.org", "https://bitcoin.org/en/faq", 21_000_000, "Émission",
            "Le protocole divise périodiquement par deux la subvention des blocs."),
    "XRP": ("XRP Ledger", "https://xrpl.org/docs/introduction/what-is-xrp", 100_000_000_000, "Utilité native",
            "XRP est l’actif natif du XRP Ledger. L’activité de Ripple et l’usage mesuré de XRP sont suivis séparément."),
    "HBAR": ("Hedera", "https://hedera.com/blog/introducing-the-hedera-treasury-management-report/", 50_000_000_000,
             "Offre et trésorerie", "Le Conseil publie les allocations et les libérations d’HBAR de la trésorerie."),
    "WLFI": ("World Liberty Financial", "https://docs.worldlibertyfinancial.com/resources/faq", 100_000_000_000,
             "Gouvernance", "WLFI confère un droit de gouvernance. Le jeton USD1 est un actif distinct."),
    "DOGE": ("Dogecoin", "https://dogecoin.com/dogepedia/faq/putting-a-cap-on-dogecoin/", None, "Émission",
             "Les récompenses de minage maintiennent une émission de DOGE sans date de fin prévue."),
    "ADA": ("Cardano", "https://cardano.org/constitution/", 45_000_000_000, "Gouvernance",
            "La constitution de Cardano encadre la gouvernance sur la chaîne et la politique d’offre d’ADA."),
}


def numeric(value):
    result = float(value)
    if not math.isfinite(result):
        raise ValueError("Valeur non finie")
    return result


def metric(key, label, value, unit, observed, source, url):
    return {"id": key, "label": label, "value": value, "unit": unit, "updatedAt": observed, "asOf": observed,
            "source": source, "url": url}


def event(key, title, day, source, url, impact, verified, local_time=None):
    release_time = datetime.combine(day, local_time, tzinfo=US_EASTERN).isoformat() if local_time else None
    return {
        "id": key + "-" + day.isoformat(), "date": day.isoformat(), "time": release_time,
        "title": title, "symbols": ASSETS, "importance": "Élevée", "impact": impact, "source": source, "url": url,
        "status": "confirmé" if verified else "hypothétique",
    }


def plain(value):
    return " ".join(unescape(re.sub(r"<[^>]+>", " ", value)).strip().split())


def fx(body):
    root = ET.fromstring(body(ECB_FX))
    for element in root.iter():
        day = element.attrib.get("time")
        if not day:
            continue
        for row in element:
            if row.attrib.get("currency") == "USD":
                usd = numeric(row.attrib["rate"])
                return {"usdToEur": 1 / usd, "eurToUsd": usd, "updatedAt": day, "source": "BCE", "url": ECB_FX}
    raise ValueError("Taux USD absent")


def fed_rate(body):
    series = json.loads(body(FED_EFFR))["refRates"]
    row = max(series, key=lambda record: record['effectiveDate'])
    day = date.fromisoformat(row["effectiveDate"]).isoformat()
    label = "Federal Reserve Bank of New York"
    entries = [metric("fed-effr", "Taux effectif des Fed Funds", numeric(row["percentRate"]), "%", day, label, FED_EFFR)]
    comparable(entries[0], "fedFunds", [(record['effectiveDate'], numeric(record['percentRate'])) for record in series], 28, 5)
    for key, title, field in [
        ("fed-lower", "Borne basse cible des Fed Funds", "targetRateFrom"),
        ("fed-upper", "Borne haute cible des Fed Funds", "targetRateTo"),
    ]:
        if row.get(field) is not None:
            entries.append(metric(key, title, numeric(row[field]), "%", day, label, FED_EFFR))
    return entries


def bls_series(body, series, year):
    result = json.loads(body(BLS_API + series))
    if result.get("status") != "REQUEST_SUCCEEDED":
        raise ValueError("Série BLS indisponible")
    data = {}
    for row in result["Results"]["series"][0]["data"]:
        period = row["period"]
        if re.fullmatch(r"M(0[1-9]|1[0-2])", period) and row.get("value") not in (None, "-", "—"):
            data[f"{row['year']}-{period[1:]}"] = numeric(row["value"])
    if not data:
        raise ValueError("Aucune période mensuelle")
    return data


def bls_metric(body, year, kind):
    series = {"ipc": "CUUR0000SA0", "chomage": "LNS14000000", "emploi": "CES0000000001"}[kind]
    data = bls_series(body, series, year)
    day = max(data)
    latest = data[day]
    y, m = map(int, day.split("-"))
    result = []
    if kind == "ipc":
        result.append(metric("us-cpi", "IPC américain (non désaisonnalisé)", latest, "indice",
                             day, "BLS", BLS_API + series))
        previous = data.get(f"{y - 1}-{m:02d}")
        if previous:
            result.append(metric("us-cpi-yoy", "Inflation américaine (IPC sur un an)", round((latest / previous - 1) * 100, 3),
                                 "%", day, "BLS", BLS_API + series))
        else:
            for observed, value in sorted(data.items(), reverse=True):
                year_at, month_at = observed.split("-")
                adjacent = data.get(f"{int(year_at) - 1}-{month_at}")
                if adjacent:
                    result.append(metric("us-cpi-yoy", "Inflation américaine (IPC sur un an)",
                                         round((value / adjacent - 1) * 100, 3), "%", observed, "BLS", BLS_API + series))
                    break
    elif kind == "emploi":
        previous_month = f"{y - 1}-12" if m == 1 else f"{y}-{m - 1:02d}"
        if previous_month not in data:
            raise ValueError("Point précédent indisponible")
        result.append(metric("us-nfp", "Créations nettes d’emplois non agricoles (NFP)", latest - data[previous_month],
                             "milliers", day, "BLS", BLS_API + series))
    else:
        result.append(metric("us-unemp", "Taux de chômage américain", latest, "%", day, "BLS", BLS_API + series))
    return result


def pce(body):
    html = body(BEA_PCE).decode("utf-8-sig")
    block = html.split("Change From Month One Year Ago", 1)[-1].split("</table>", 1)[0]
    pattern = r"<td>(\w+) (\d{4})</td>\s*<td>([+−\-]?\d+(?:\.\d+)?)%</td>"
    match = re.search(pattern, block)
    if not match or "Change From Month One Year Ago" not in html:
        raise ValueError("Indice annuel PCE absent")
    month, year, value = match.groups()
    return [metric("us-pce", "Inflation américaine (PCE sur un an)", numeric(value.replace("−", "-")), "%",
                   f"{year}-{MONTH[month]:02d}", "BEA", BEA_PCE)]


def treasury(body, year):
    url = f"{TREASURY}?data=daily_treasury_yield_curve&field_tdr_date_value={year}"
    doc = ET.fromstring(body(url))
    entries = []
    for item in doc.findall(".//{*}properties"):
        day = item.findtext("{*}NEW_DATE")
        rate = item.findtext("{*}BC_10YEAR")
        if day and rate:
            entries.append((day[:10], numeric(rate)))
    if not entries:
        raise ValueError("Rendement absent")
    day, yield_rate = max(entries)
    row = metric("us-ten-year", "Rendement du Trésor américain à 10 ans", yield_rate, "%", day, "U.S. Treasury", url)
    comparable(row, "treasury10y", entries, 28, 5)
    return [row]


def fed_calendar(body):
    html = body(FED_MEETINGS).decode("utf-8-sig")
    blocks = re.split(r"(\d{4}) FOMC Meetings", html)
    result = []
    for year, markup in zip(blocks[1::2], blocks[2::2]):
        pattern = r'fomc-meeting__month[^>]*>\s*(?:<strong>)?([^<]+)(?:</strong>)?</div>\s*<div class="[^"]*fomc-meeting__date[^"]*"[^>]*>([^<]+)'
        for month_label, date_label in re.findall(pattern, markup):
            names = [name for name in re.split(r"[/ –-]+", month_label.strip()) if name in MONTH]
            days = re.match(r"^(\d{1,2})(?:[-–](\d{1,2}))?\*?$", date_label.strip())
            if not names or not days:
                continue
            day = date(int(year), MONTH[names[-1]], int(days.group(2) or days.group(1)))
            result.append(event("fomc", "Réunion de politique monétaire de la Fed", day, "Federal Reserve",
                                FED_MEETINGS, "Taux américains et conditions financières.", False))
    if not result:
        raise ValueError("Calendrier FOMC illisible")
    return result


def bea_calendar(body, year, current_year):
    url = BEA_SCHEDULE if year == current_year else f"{BEA_SCHEDULE}next-year"
    html = body(url).decode("utf-8-sig")
    result = []
    for row in re.findall(r"<tr\b[^>]*>(.*?)</tr>", html, re.DOTALL):
        if "Personal Income and Outlays," not in plain(row):
            continue
        match = re.search(r'release-date">([A-Za-z]+) (\d{1,2})</div>\s*<small[^>]*>(\d{1,2}:\d{2} [AP]M)', row)
        if not match:
            continue
        month, day, released = match.groups()
        result.append(event("pce", "Inflation américaine · PCE", date(year, MONTH[month], int(day)),
                            "BEA", url, "Inflation suivie par la Réserve fédérale.", True,
                            datetime.strptime(released, "%I:%M %p").time()))
    if not result:
        raise ValueError("Aucune publication PCE dans le calendrier")
    return result


def bls_calendar(body):
    reader = body(BLS_ICS).decode("utf-8-sig")
    unfolded = re.sub(r"\r?\n[ \t]", "", reader)
    result = []
    for item in unfolded.split("BEGIN:VEVENT")[1:]:
        record = item.split("END:VEVENT", 1)[0]
        summary = re.search(r"(?m)^SUMMARY[^:]*:(.+)$", record)
        start = re.search(r"(?m)^DTSTART([^:]*):(\d{8})(?:T(\d{6})(Z)?)?", record)
        if not summary or not start:
            continue
        title = summary.group(1)
        kind = next((kind for kind, english in (("ipc", "Consumer Price Index"), ("emploi", "Employment Situation"))
                     if english in title), None)
        if not kind:
            continue
        day = datetime.strptime(start.group(2), "%Y%m%d").date()
        clock = datetime.strptime(start.group(3), "%H%M%S").time() if start.group(3) else None
        if start.group(4):
            local = datetime.combine(day, clock, timezone.utc).astimezone(US_EASTERN)
            day, clock = local.date(), local.time()
        result.append(bls_event(kind, day, clock))
    if not result:
        raise ValueError("Pas de publication BLS exploitable")
    return result


def bls_event(kind, day, at):
    title, url, impact = {
        "ipc": ("Inflation américaine · IPC", BLS_CPI, "Inflation et anticipations de taux."),
        "emploi": ("Emploi américain · NFP et chômage", BLS_EMPLOYMENT, "Marché du travail et anticipations de taux."),
    }[kind]
    return event(kind, title, day, "BLS", url, impact, True, at)


def hedera(body, name):
    url = HEDERA + name
    payload = json.loads(body(url))
    raw = numeric(payload["timestamp"] if name == "supply" else payload["staking_period"]["from"])
    day = datetime.fromtimestamp(raw, timezone.utc).isoformat(timespec="seconds")
    fields = {
        "supply": [("hbar-released", "Offre HBAR libérée", "released_supply"),
                   ("hbar-total", "Offre HBAR totale", "total_supply")],
        "stake": [("hbar-stake", "HBAR mis en jeu", "stake_total")],
    }
    return [metric(key, title, numeric(payload[field]) / 1e8, "HBAR", day, "Hedera Mirror Node", url)
            for key, title, field in fields[name]]


def network(collector):
    result = {}
    start = collector.now.date() - timedelta(days=12)
    data = collector.cm("TxCnt,AdrActCnt,SplyCur", "1d", start.isoformat(),
                        symbols=("BTC", "XRP", "DOGE", "ADA"), page_size=100)
    for symbol, rows in data.items():
        metrics = []
        for key, label, field, unit in (
            ("transactions", "Transactions quotidiennes", "TxCnt", "transactions"),
            ("active-addresses", "Adresses actives quotidiennes", "AdrActCnt", "adresses"),
            ("supply", "Offre existante sur la chaîne", "SplyCur", symbol),
        ):
            observations = [(date_at.date().isoformat(), numeric(row[field])) for date_at, row in rows if row.get(field) is not None]
            if observations:
                observed, value = observations[-1]
                row = metric(key, label, value, unit, observed, "Coin Metrics Community", CM_DOCS)
                comparable(row, "activeAddresses" if key == "active-addresses" else key, observations, 7, 0)
                metrics.append(row)
        if metrics:
            result[symbol] = metrics
    return result


def comparable(row, metric_id, observations, elapsed_days, tolerance_days):
    expected = date.fromisoformat(row["updatedAt"]) - timedelta(days=elapsed_days)
    oldest = (expected - timedelta(days=tolerance_days)).isoformat()
    target = expected.isoformat()
    eligible = [(observed, value) for observed, value in observations if oldest <= observed <= target]
    row["metricId"] = metric_id
    if eligible:
        row["comparisonAt"], row["comparisonValue"] = max(eligible)


def merge(current, fresh):
    values = {item["id"]: item for item in current}
    for item in fresh:
        old = values.get(item["id"], {})
        if (item.get("updatedAt", "") or "") >= (old.get("updatedAt", "") or ""):
            values[item["id"]] = item
    return list(values.values())


def enrich(collector):
    s = collector.snapshot
    now = collector.now
    year = now.year
    new_fx = collector.discover("BCE · change", DAY, lambda: fx(collector.body))
    if new_fx:
        s["fx"] = new_fx

    macro = s.get("macro", [])
    jobs = [
        ("Fed de New York · taux", HOUR, lambda: fed_rate(collector.body)),
        ("BEA · PCE", HOUR, lambda: pce(collector.body)),
        ("Trésor US · taux 10 ans", DAY, lambda: treasury(collector.body, year)),
        *[(f"BLS · {kind}", timedelta(hours=5, minutes=55), lambda kind=kind: bls_metric(collector.body, year, kind))
          for kind in ("ipc", "emploi", "chomage")],
    ]
    for key, interval, action in jobs:
        data = collector.discover(key, interval, action)
        if data:
            macro = merge(macro, data)
    s["macro"] = macro

    activity = collector.discover("Coin Metrics · on-chain", timedelta(hours=3, minutes=55), lambda: network(collector))
    onchain = s.setdefault("onchain", {})
    if activity:
        for symbol, items in activity.items():
            onchain[symbol] = merge(onchain.get(symbol, []), items)
    stake = collector.discover("Hedera · staking", timedelta(hours=3, minutes=55), lambda: hedera(collector.body, "stake"))
    if stake:
        onchain["HBAR"] = merge(onchain.get("HBAR", []), stake)

    tokenomics = s.setdefault("tokenomics", {})
    supply = collector.discover("Hedera · offre", DAY, lambda: hedera(collector.body, "supply"))
    if supply:
        tokenomics["HBAR"] = merge(tokenomics.get("HBAR", []), supply)
    for asset in s["assets"]:
        symbol, market = asset["symbol"], asset["market"]
        estimate = market.get("circulatingSupply")
        if estimate is None or not market.get("dailyMetricsAt"):
            continue
        tokenomics[symbol] = merge(tokenomics.get(symbol, []), [
            metric("estimated-circ", "Offre en circulation estimée", estimate, symbol, market["dailyMetricsAt"],
                   "Coin Metrics Community · calcul à partir de la capitalisation estimée", CM_DOCS)
        ])

    add_project_facts(s)

    pools = collector.state.setdefault("eventFeeds", s.pop("eventFeeds", {}))
    feeds = [
        ("Fed · calendrier", lambda: fed_calendar(collector.body)),
        ("BEA · calendrier courant", lambda: bea_calendar(collector.body, year, year)),
        ("BEA · calendrier suivant", lambda: bea_calendar(collector.body, year + 1, year)),
        ("BLS · calendrier", lambda: bls_calendar(collector.body)),
    ]
    if "BLS · calendrier" not in pools:
        pools["BLS · calendrier"] = [bls_event(kind, date.fromisoformat(day), time(8, 30))
                                    for kind, dates in BLS_SEED.items() for day in dates]
    for key, action in feeds:
        data = collector.discover(key, DAY, action)
        if data:
            pools[key] = data
    events = {item["id"]: item for items in pools.values() for item in items}
    s["events"] = sorted((value for value in events.values() if value["date"] >= now.date().isoformat()),
                         key=lambda item: (item["date"], item["id"]))[:150]


def add_project_facts(snapshot):
    fundamentals = snapshot.setdefault("fundamentals", {})
    tokenomics = snapshot["tokenomics"]
    for asset in snapshot["assets"]:
        symbol, market = asset["symbol"], asset["market"]
        name, url, maximum, title, description = NETWORK_FACTS[symbol]
        fundamentals[symbol] = merge(fundamentals.get(symbol, []), [
            metric("protocol", title, description, None, FACTS_CHECKED, name, url),
        ])
        if maximum is None:
            tokenomics[symbol] = merge(tokenomics.get(symbol, []), [
                metric("maximum", "Offre maximale", "Sans plafond cumulé", None, FACTS_CHECKED, name, url),
            ])
            continue
        tokenomics[symbol] = merge(tokenomics.get(symbol, []), [
            metric("maximum", "Offre maximale documentée", maximum, symbol, FACTS_CHECKED, name, url),
        ])
        if not market:
            continue
        market["maxSupply"] = maximum
        market["maxSupplySource"] = url
        market["fullyDilutedValuationUsd"] = market["usd"] * maximum
        market["fullyDilutedValuationEur"] = market["eur"] * maximum
        if symbol == "WLFI" and market.get("circulatingSupply"):
            potential = max(0, (1 - market["circulatingSupply"] / maximum) * 100)
            tokenomics[symbol] = merge(tokenomics[symbol], [
                metric("wlfi-overhang", "Part de l’offre maximale hors circulation estimée", potential, "%",
                       market["dailyMetricsAt"], "Coin Metrics et documentation WLFI · calcul Crypto Lab", url),
                metric("wlfi-cashflows", "Droits économiques", "Le jeton ne donne pas droit aux revenus du protocole.",
                       None, FACTS_CHECKED, name, "https://static.worldlibertyfinancial.com/docs/mica-whitepaper.pdf"),
            ])
