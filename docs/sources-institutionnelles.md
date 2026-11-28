# Veille institutionnelle et éditoriale

L’archive initiale contient 23 objectifs confirmés dans des publications originales. Le fichier conserve les montants factuels et des résumés rédigés en français. Les documents complets et les illustrations sont consultables uniquement chez l’éditeur.

| Institution | Actif et échéance | Publication d’origine |
| --- | --- | --- |
| ARK Invest, David Puell | BTC, 2030 | [Objectifs de valorisation](https://www.ark-invest.com/articles/valuation-models/arks-bitcoin-price-target-2030) |
| WisdomTree, Dovile Silenskyte, Blake Heimann et Nitesh Shah | BTC, 2030 et 2050 | [Prévisions et hypothèses](https://www.wisdomtree.com/gb/insights/blog/hard-money-forecasts-bitcoin-and-gold-in-2030-and-beyond) |
| VanEck, Matthew Sigel et Patrick Bush | BTC, 2050, éditions 2024 et 2026 | [Édition 2024](https://www.vaneck.com/ca/en/news-and-insights/blogs/digital-assets/matthew-sigel-bitcoin-2050-valuation-scenarios-global-medium-of-exchange-and-reserve-asset/), [édition 2026](https://www.vaneck.com/us/en/blogs/digital-assets/matthew-sigel-vaneck-bitcoin-long-term-capital-market-assumptions/) |
| VanEck, Matthew Sigel et Patrick Bush | BTC, sommet de cycle envisagé au T1 2025 | [Perspectives 2025](https://www.vaneck.com/us/en/insights/blogs/digital-assets/matthew-sigel-vanecks-10-crypto-predictions-for-2025/) |
| Bitwise, Matt Hougan et Ryan Rasmussen | BTC, 2035 et réédition à horizon glissant 2036 | [Rapport inaugural](https://experts.bitwiseinvestments.com/cio-memos/new-bitwise-report-bitcoin-long-term-capital-market-assumptions), [mise à jour](https://experts.bitwiseinvestments.com/cio-memos/why-were-more-bullish-on-bitcoin-now-than-last-year) |
| Galaxy Digital, Alex Thorn | BTC, objectif fin 2025 réaffirmé et seuil à toucher avant fin 2027 | [Perspectives et bilan](https://www.galaxy.com/insights/research/predictions-2026-crypto-bitcoin-defi) |
| 21Shares | XRP, sommets envisagés en 2026 | [Perspectives 2026](https://www.21shares.com/en-eu/insights/xrp-2026-outlook-regulatory-resolution-institutional-rails-and-cross-border-settlement) |

L’archive distingue `endpoint` et `peak`. Une publication formulant l’échéance comme une année entière est repérée avec `datePrecision: year`. Le dernier jour de l’année sert de borne de regroupement. Aucune heure n’est déduite. Un objectif en fourchette ou un horizon incertain doit rester dans la file de revue tant que le schéma et l’interface ne peuvent le représenter fidèlement. Une mise à jour Bitwise à échéance glissante conserve son échéance propre. Les deux éditions VanEck affichent le degré de précision publié.

## Collecte

`scripts/institutions-sources.json` décrit les flux RSS/Atom consultés et les références à lier. Le collecteur effectue la lecture de flux identifiés, contrôle les hôtes HTTPS et les redirections, limite le volume, utilise ETag/Last-Modified et ignore le code embarqué. Il conserve une date de dernière collecte valable et la dernière erreur. Les liens officiels de versions protocolaires constituent des événements, tout comme les communiqués officiels de la SEC. [Flux SEC](https://www.sec.gov/files/about/secrss.shtml), [conditions d’accès SEC](https://www.sec.gov/about/privacy-information)

L’extraction cible des mentions d’actif, montant, devise, scénario et échéance dans la même phrase. Un objectif est automatisé seulement si un flux officiel désigné publie une formulation à la première personne suffisamment explicite avec un auteur identifiable, une valeur unique et une date terminale. Les annonces présentées par un invité, les fourchettes, les formulations d'intraperiode et les objectifs sans attribution restent en revue. Aucune promotion automatique supplémentaire n’a été observée dans les flux réels testés. Le chemin de promotion a été vérifié avec des flux de test isolés.

La surveillance automatique institutionnelle est limitée aux flux configurés. Les sites sans flux qualifié et les publications sous accès restreint sont des références éditoriales. Les conditions de 21Shares interdisent l’extraction systématique pour alimenter une base. Les pages Bitwise et ARK signalent des restrictions de republication. Les règles de collecte s’appliquent donc uniquement aux flux configurés et aux métadonnées qu’ils distribuent. [Conditions 21Shares](https://www.21shares.com/en-us/terms-of-use), [conditions Bitwise](https://bitwiseinvestments.com/terms-of-service), [mentions ARK](https://www.ark-invest.com/cookie-policy)

Standard Chartered, Bernstein et Fidelity sont recensés comme références. Aucune prévision vérifiée sur la base d’une mention secondaire seule. HBAR, WLFI, DOGE et ADA restent sans prix cible institutionnel vérifié dans l’archive initiale. Leurs sources projet présentes dans la configuration servent à l’analyse fondamentale et aux événements.

## Validation exceptionnelle

Ouvrir la publication originale. Remplir l’objectif, l’auteur si identifié, sa fenêtre, la devise, le scénario et les raisons avec ses propres mots. Depuis le dossier source, le responsable du dépôt peut intégrer un fichier d’examen par :

```sh
python3 scripts/review-institutions.py /chemin/vers/examen.json
```

Le fichier contient un objet ou une liste d’objets de même structure que les lignes de `data/institutions.json`. Fournir un identifiant inédit. Pour une révision sur le même actif, scénario, devise et échéance, indiquer `revisedFrom`. Faire relire l’ajout avant de le pousser sur la branche du code. Le workflow réconcilie cette archive éditoriale avec les données déjà publiées.
