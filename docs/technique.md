# Architecture, API, sécurité et quotas

Vérification des offres le 28 novembre 2026. L’application statique n’a aucune dépendance d’exécution installable, aucune fonction Netlify et aucune API nécessitant une clé. Le coût cible est de **0 €/an** sur les plans gratuits dans les limites de leurs usages.

## Architecture

| Couche | Rôle |
| --- | --- |
| Netlify Free | HTML, CSS, JavaScript, icônes, service worker et instantané de démarrage. Déploiement manuel recommandé pour la première installation. |
| GitHub Actions | Collecte Python et calcul Node.js sur un runner standard. Validation, journal des erreurs et écriture atomique des fichiers. |
| Branche `data-feed` et GitHub Pages | Historique durable, déploiement séparé des JSON, lecture anonyme au format JSON. |
| Navigateur | Consultation directe des API de marché prévues pour l’affichage, cache IndexedDB, calculs et préférences locales. |

`CRYPTO_LAB_DATA_BASE` fixe l’URL HTTPS du flux au build. Son origine est ajoutée à la politique de sécurité du contenu. Le navigateur essaie le flux configuré et garde une copie locale datée, avec un instantané livré comme dernier recours. Les mises à jour de GitHub Pages n’écrivent pas sur la branche de code et n’appellent pas Netlify.

Le service worker indexe les versions du shell par empreinte du code au build. Les modules et ressources nécessaires au labo sont mis en cache. Le code du service worker reçoit une directive de revalidation. IndexedDB conserve les dernières observations consultées si le navigateur autorise ce stockage. L’application demeure utilisable lorsque l’efficacité du cache est réduite.

## Inventaire de l’accès aux API

- **Coin Metrics Community** fournit les taux de référence, les relevés et diverses métriques réseau. Les données publiques du projet sont utilisables sous CC BY-NC 4.0 avec attribution. Les prix agrégés ou de référence peuvent différer de ceux d’une place de marché. [Licence et archives](https://github.com/coinmetrics/data/blob/master/README.md), [API communautaire](https://docs.coinmetrics.io/api/v4)
- **CoinGecko** enrichit l’affichage individuel directement dans le navigateur. Cours, variations et données d’offre y sont présentés avec attribution. Les données de son API sont exclues du flux public et du dépôt. [Cours groupés](https://docs.coingecko.com/reference/coins-markets), [licences](https://support.coingecko.com/articles/1043089972-what-are-the-differences-between-commercial-and-custom-licenses)
- **Kraken** fournit au navigateur des bougies d’un marché USD au comptant si disponible. L’API limite une réponse au plus récent ensemble de 720 périodes. Ces bougies ne sont pas publiées dans les JSON du dépôt. [API OHLC](https://docs.kraken.com/api/docs/rest-api/get-ohlc-data/)
- **Fed de New York**, **BEA**, **BLS**, **Trésor américain** et **BCE** fournissent les séries macro, dates de publication ou taux de change, selon les adaptateurs. Les données et sources sont détaillées dans [la collecte](donnees-collecte.md).
- **SEC**, podcasts publics d’ARK Invest et VanEck, et Atom des versions protocolaires fournissent des publications liées. [Veille institutionnelle](sources-institutionnelles.md)

Les serveurs de marché CoinGecko et Kraken ont été testés en lecture publique depuis un navigateur, avec bascule vers l’instantané public. CORS de l’URL Pages définitive reste à vérifier après création du dépôt. Les téléchargements externes sont limités à ces besoins de collecte et de consultation.

## Cadence et consommation

| Service | Charge prévisionnelle haute sur 31 jours | Limite ou marge |
| --- | ---: | --- |
| Netlify Free | 15 crédits pour la première publication. Exemple mesurable de 1 000 ouvertures à 300 ko et 15 requêtes chacune : environ 24 crédits, publication incluse. | 300 crédits mensuels par équipe, limite ferme. Les autres projets de l’équipe partagent le quota. |
| GitHub Actions | 2 976 collectes planifiées, jusqu’à 2 976 mises à disposition Pages, hors lancement manuel. | Runners standard gratuits pour dépôts publics. Éviter le début d’heure. GitHub peut retarder ou manquer des exécutions et désactive les tâches programmées après 60 jours sans activité du dépôt. |
| GitHub Pages | Exemple de 2 976 lectures d’une ressource de 90 ko : environ 268 Mo hors archives et autres clients. | 100 Go/mois recommandés, taille publiée maximale de 1 Go. Le workflow personnalisé est exempté de la limite ordinaire de builds Pages, sous réserve des règles anti-abus. |
| Coin Metrics | 5 952 requêtes de prix groupés, 31 historiques quotidiens et 186 lectures on-chain, soit 6 169 appels nominaux. | Environ 10 appels par 6 secondes et par IP pour l’accès communautaire. Les branches conservent le dernier résultat valide sur échec. |
| CoinGecko sans clé | 2 requêtes groupées au plus toutes les 5 minutes par onglet actif, soit 17 856 en continu sur 31 jours. | Limite publique variable et partagée. Temporisation et retour aux cours Coin Metrics sur 429. Aucune consommation d’une clé Demo ; son quota de 10 000 appels/mois ne s’applique pas à ce chemin. |
| Kraken | Environ 1 requête par actif demandé et par jour de cache navigateur. | Aucune planification centrale. Cours publics de marché uniquement. |
| Flux Ark, VanEck, SEC et projets | Jusqu’à 744 demandes par flux, réponses conditionnelles quand la source le permet. | 8 flux, jusqu’à 5 952 demandes au total. Une erreur est journalisée et la dernière donnée valide reste lisible. |

L’interface et le journal distinguent le volume réel observé des projections de charge. Le quota Netlify effectif se consulte dans son tableau Usage & Billing. Les statistiques d’utilisation des fournisseurs publics ne sont pas agrégées dans un compte Crypto Lab. [Tarification Netlify](https://docs.netlify.com/manage/accounts-and-billing/billing/billing-for-credit-based-plans/credit-based-pricing-plans/), [facturation Actions](https://docs.github.com/en/actions/concepts/billing-and-usage), [planification Actions](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule), [limites Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits), [offre CoinGecko](https://www.coingecko.com/en/api/pricing)

## Sécurité

- Publication HTTPS et en-têtes personnalisés. CSP par origine, scripts locaux, cadrage interdit, formulaire externe interdit, typage MIME strict et absence d’en-tête Referer. Les seuls styles en ligne servent au rendu de l’interface.
- Aucun accès financier, formulaire d’authentification, identifiant bancaire, clé crypto, publicité ou outil de télémétrie. Les valeurs des simulateurs sont calculées localement. Les serveurs d’API consultés peuvent connaître l’adresse IP de leurs requêtes publiques.
- Les données du flux et liens sont vérifiés avant affichage. Le texte externe n’est jamais exécuté. Lecture des sources dans des hôtes et redirections autorisés avec délais, tailles et formats contrôlés. Le process de validation éditoriale conserve les révisions.
- Les actions GitHub tierces ne sont pas utilisées. Les actions officielles sont épinglées à des SHA. Permissions séparées entre écriture de contenu et déploiement Pages. Le jeton intégré est limité aux jobs requis.
- La branche publique de données conserve des observations et des métadonnées de collecte. Les données personnelles entrées dans les simulateurs restent exclues du dépôt et du widget.
- Audit de configuration et tests locaux décrits dans [le rapport](verification.md). Une vérification finale des en-têtes et du flux de production doit suivre le branchement de GitHub Pages.

## Limites

Les publications à accès restreint ou sans flux automatisable, les cibles non ambiguës au-delà de l’échantillon, certaines sources fondamentales, certains flux ETF, la concentration des détenteurs ou le calendrier précis de déblocage peuvent rester indisponibles. L’activité fondamentale et la couverture on-chain varient par réseau. La décision de publier une projection dépend du nombre de fenêtres historiques indépendantes. Des horizons très lointains peuvent exister en lecture institutionnelle seulement. Le classement signale les échantillons insuffisants. La conservation d’un historique de scores et de projections commence avec les données livrées et s’enrichit prospectivement. Les notifications Web Push en arrière-plan restent hors périmètre de cette version.
