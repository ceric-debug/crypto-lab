# Données publiques et collecte

Sources et essais vérifiés le 28 novembre 2026. Les fichiers JSON distribués sont réservés au contexte non commercial décrit ci-dessous.

## Marché et licences

- Le flux public utilise les séries Community de Coin Metrics et porte l’attribution dans chaque série. Les observations sont diffusées sous [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/). La formule s’applique à une redistribution non commerciale avec attribution et mention des transformations. Les archives et le niveau Community ont la même provenance. [API Community](https://github.com/coinmetrics/product-docs/blob/master/docs/access-our-data/api/README.md), [licence des archives](https://github.com/coinmetrics/data/blob/master/README.md)
- Coin Metrics livre les références USD et EUR à la minute pour BTC, XRP, HBAR, WLFI, DOGE et ADA. Les variations à 1 h et 24 h comparent des observations antérieures avec un écart toléré de 3 et 60 minutes. Les variations longues comparent la dernière observation à la clôture UTC de la date de référence. L’archive contient de vrais points quotidiens USD et EUR avec volumes spot et capitalisations estimées lorsque le fournisseur les renseigne. [Capitalisation estimée et offre](https://docs.coinmetrics.io/tutorials-and-examples/tutorials/ndp_marketcap_metrics)
- La capitalisation estimée et le volume public sont datés de la dernière clôture. L’offre estimée implicite divise la capitalisation estimée en USD par la clôture en USD. La valorisation pleinement diluée théorique multiplie l’offre maximale documentée par le taux de référence courant. Pour WLFI, la part de l’offre maximale hors circulation compare cette offre maximale à l’offre implicite. Cette mesure indique le volume théorique restant sans prévoir de date ni de prix de déblocage.
- Le navigateur peut afficher des données fournies directement par CoinGecko, avec attribution et sans clé. Les requêtes regroupent les six actifs par devise. Le flux GitHub Pages et le widget utilisent les observations Community. Les données CoinGecko sont réservées à l’affichage dans le navigateur et son historique central est exclu du dépôt. [Limite publique CoinGecko](https://support.coingecko.com/articles/5125303456-what-is-the-rate-limit-for-Coingecko-api-public-plan), [règles de réutilisation](https://support.coingecko.com/articles/1043089972-what-are-the-differences-between-commercial-and-custom-licenses)
- Les bougies quotidiennes Kraken sont chargées directement dans la vue d’analyse si le service est disponible. La dernière bougie encore ouverte est exclue. Le volume USD est le produit du prix moyen pondéré par le volume et de la quantité négociée. La fenêtre est limitée à 720 entrées. Il s’agit du marché au comptant Kraken en USD. Les historiques JSON publics conservent uniquement les vraies clôtures communautaires et renseignent leurs champs OHLC manquants avec `null`. [API OHLC Kraken](https://docs.kraken.com/api-reference/market-data/get-ohlc-data), [conditions Kraken](https://www.kraken.com/legal)

## Autres sources

| Domaine | Source et couverture |
| --- | --- |
| Change | [BCE](https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml), fixing USD/EUR des jours ouvrés avec sa date de publication |
| Taux américains | [New York Fed](https://markets.newyorkfed.org/api/rates/unsecured/effr/last/30.json), taux effectif et fourchette Fed Funds. [Trésor des États-Unis](https://home.treasury.gov/resource-center/data-chart-center/interest-rates/pages/xml), rendement nominal à dix ans |
| Emploi et prix américains | [BLS](https://www.bls.gov/developers/), séries CUUR0000SA0, CES0000000001 et LNS14000000. Le NFP est la variation mensuelle du nombre d’emplois salariés. Pour l’IPC annuel, la dernière paire annuelle complète est datée du mois effectivement comparable |
| Dépenses personnelles | [BEA](https://www.bea.gov/data/personal-consumption-expenditures-price-index), variation du PCE sur un an |
| Calendrier américain | [Fed](https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm) pour les réunions à date provisoire, [BEA](https://www.bea.gov/news/schedule/) pour le PCE, [BLS](https://www.bls.gov/help/hlpiCAL.htm) pour l’emploi et l’IPC |
| Réseaux | [Coin Metrics](https://docs.coinmetrics.io/getting-started), transactions, adresses actives et offre sur chaîne pour BTC, XRP, DOGE et ADA. [Hedera Mirror Node](https://mainnet-public.mirrornode.hedera.com/api/v1/network/stake), staking et offre HBAR |
| Fondamentaux et offre maximale | Fiches sources datées pour [Bitcoin](https://bitcoin.org/en/faq), [XRP Ledger](https://xrpl.org/docs/introduction/what-is-xrp), [Hedera](https://hedera.com/blog/introducing-the-hedera-treasury-management-report/), [WLFI](https://docs.worldlibertyfinancial.com/resources/faq), [Dogecoin](https://dogecoin.com/dogepedia/faq/putting-a-cap-on-dogecoin/) et [Cardano](https://cardano.org/constitution/) |

Les observations on-chain comparables utilisent le même jour de la semaine précédente. Les taux comparables utilisent la dernière mesure publiée à J−28 ou dans les cinq jours ouvrés ou non ouvrés précédents. Le calendrier BLS iCalendar a renvoyé HTTP 403 pendant l’essai. Le collecteur enregistre ce refus et conserve les dates officiellement publiées et vérifiées dans le [calendrier IPC](https://www.bls.gov/schedule/news_release/cpi.htm) et le [calendrier de l’emploi](https://www.bls.gov/schedule/news_release/empsit.htm). La programmation provisoire du FOMC est explicitement signalée.

Les flux ETF, la liquidité mondiale, DXY, les mouvements de plateformes, MVRV et NVT, les adresses de WLFI, les déblocages futurs et les données commerciales de partenariats restent à couvrir avec des sources publiables. Les fiches descriptives des projets conservent la provenance et la date de vérification. Elles ne prouvent pas l’adoption ni l’effet d’un communiqué sur le jeton.

## Cadences et budget de requêtes

Estimation sur 31 jours sans déclenchement supplémentaire et si GitHub exécute la cadence prévue.

| Fournisseur | Cadence | Appels mensuels nominaux | Limite ou réserve |
| --- | --- | ---: | --- |
| Coin Metrics Community | 2 requêtes regroupées par collecte marché de 15 min, 1 historique par jour, 1 on-chain par 4 h | 6 169 | 10 requêtes sur 6 s par IP. Une exécution complète utilise au plus 4 requêtes Coin Metrics |
| CoinGecko public dans l’onglet | 2 devises au plus toutes les 5 min, cadence plafonnée par onglet | 17 856 par onglet actif 24 h/24 | Limite keyless annoncée de 5 à 15 appels/min selon charge. Pause sur 429 et données Community en secours |
| Kraken dans l’onglet | 1 appel par actif consulté et jour, cache mémoire | 186 pour 6 actifs consultés tous les jours dans un onglet persistant | Cache réinitialisé au rechargement complet. Pas de collecte serveur |
| BLS séries | 3 séries par 6 h | 372 | 12 appels/jour, contre 25/jour sans inscription |
| BLS calendrier | Quotidien | 31 | L’échec 403 local est journalisé |
| New York Fed | Horaire | 744 | Point publié en jours ouvrés |
| BEA | PCE horaire et calendriers courant et suivant quotidiens | 806 | Extraction HTML sous contrôle de forme |
| Trésor américain | Quotidien | 31 | Date d’observation conservée |
| ECB | Quotidien | 31 | Fixing ouvré |
| Hedera Mirror Node | Staking par 4 h, offre quotidienne | 217 | Requêtes publiques groupées par ressource |
| Federal Reserve | Calendrier quotidien | 31 | Dates provisoires |
| GitHub Actions et Pages | 96 collectes et publications au maximum par jour | 2 976 déclenchements nominaux | Runners standard Linux gratuits pour les dépôts publics. Consultez votre consommation si vous lancez des tâches manuelles. |

Le journal `collection.json` expose par source la dernière tentative, le dernier succès, l’état, le délai de reprise et le compteur de requêtes du mois écoulé ou en cours. Les appels principaux sont groupés. Les erreurs HTTP 429 appliquent au moins 30 minutes de pause et tiennent compte de `Retry-After` dans une limite d’un jour. Les observations précédentes sont conservées avec leur date et chaque mise à jour du marché est distinguée de l’horodatage de génération du fichier.

GitHub documente les retards possibles des tâches programmées et leur désactivation après 60 jours sans activité pour un dépôt public. GitHub Pages fixe une limite publiée de site de 1 Go et une limite de bande passante souple de 100 Go/mois. Le plafond souple de 10 builds/heure ne s’applique pas aux workflows personnalisés. Pour une page JSON existante, la vérification HTTP a retourné `Access-Control-Allow-Origin: *` et `Cache-Control: max-age=600`. Le cache peut donc ajouter jusqu’à environ dix minutes à la cadence de publication. Les dates sources restent affichées. [Planification GitHub Actions](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule), [limites GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits), [facturation GitHub Actions](https://docs.github.com/en/billing/concepts/product-billing/github-actions)

## Structure des fichiers

- `snapshot.json` contient les actifs, les observations de marché, le change, les métriques officielles et les événements. Les cours, les indicateurs quotidiens et les observations macroéconomiques ont leurs propres dates.
- `history/{BTC,XRP,HBAR,WLFI,DOGE,ADA}.json` contient des clôtures quotidiennes de référence, le volume et la capitalisation si disponibles. Les valeurs indisponibles sont nulles. Les points sont dédupliqués par date.
- `institutions.json` conserve les publications, la couverture des sources et l’archive éditoriale, fusionnée par identifiant à chaque cycle. La vérification d’une publication se distingue de la validation d’un objectif de cours.
- `collection.json` contient les résultats de collecte et la dernière version des calendriers des sources. `widget.json`, `analysis-history.json` et `market-alerts.json` sont des sorties de lecture publiques.

Les scripts utilisent exclusivement la bibliothèque standard Python et le moteur Node. Les téléchargements en collecte suivent une liste de destinations définies dans le code, bornent la taille des réponses, limitent les redirections à leur hôte HTTPS et écrivent les fichiers par remplacement atomique. Le navigateur et GitHub n’utilisent ni clé d’API ni donnée personnelle des simulateurs.
