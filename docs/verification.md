# Rapport de vérification

Vérifications réalisées le 28 novembre 2026. Marché initial relevé à 06 h 46, heure de Paris.

| Contrôle | Résultat |
| --- | --- |
| Données publiques initiales | 6 cours EUR/USD de Coin Metrics, 4 203 clôtures historiques, 48 événements officiels, 23 objectifs institutionnels et 73 éléments de veille. |
| API directes | Cours CoinGecko pour les six actifs et historiques Kraken pour les six. CORS et horodatages examinés. Les données publiques redistribuées sont distinctes de ces réponses directes. |
| Institutions | Huit flux RSS/Atom accessibles, doublons par URL et source, contrôles des montants et dates, séparation des niveaux à toucher et cibles à échéance. |
| Moteurs | 12 tests JavaScript et 6 tests Python réussis. Un consensus central BTC 2030 agrège deux institutions. Six scénarios empiriques à sept jours pour chacun des six actifs. Une observation à échéance évaluée pour le classement, échantillon encore insuffisant. |
| Workflow | Deux cycles locaux simulent la première création et la seconde mise à jour de `data-feed`, la conservation des archives et la fusion éditoriale sans modification de `main`. L’exécution dans GitHub Actions dépend du dépôt distant. |
| Interface | 14 rubriques, vues par actif, six scénarios, historiques et 15 calculateurs vérifiés par tests des parcours. Vue de marché et labo ouverts dans Safari sur Mac. Aperçu navigateur à 390 px sans débordement horizontal. |
| Hors connexion | Après arrêt du serveur local, chargement d’une nouvelle URL du labo via le service worker et calcul de 25 000 € pour une cible de 25 € avec une offre future de 1 000 unités. |
| Netlify | ZIP vérifié puis téléversé sur une nouvelle application de l’équipe Free. Chargement HTTPS vérifié dans Safari. Après accord, publication ouverte au public et tableau de bord vérifié sans connexion Netlify. |
| Archives | ZIP de déploiement statique et ZIP source. Le ZIP de déploiement inclut les en-têtes, icônes, modules et données livrées. |

Version Safari physique vérifiée sur le Mac de la session. Un viewport iPhone a été simulé. L’installation et le fonctionnement sur un iPhone physique restent à valider. Les notifications en arrière-plan ne sont pas déployées. Pour les périodes longues, utiliser USD lorsque l’historique EUR est incomplet.

## Contrôles de sécurité

Le manifeste et les quatre tailles d’icône ont été validés. Les événements et recherches externes sont traités comme des données, sans évaluation de code. Les tests du collecteur couvrent les URL non autorisées, les DTD et entités externes, les attributions ambiguës, les dates et les cas contradictoires. L’archive statique contient le fichier `_headers` et aucun fichier de travail, de Git ou de déploiement par jeton.

Le domaine public répond HTTP 200 sans connexion pour la page et le service worker. Les en-têtes CSP, HSTS, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy` et `X-Frame-Options` ont été contrôlés. Le service worker répond avec `Cache-Control: no-cache`. Le contrôle d’une collecte GitHub Pages réelle reste à réaliser.

## Reproduire

```sh
node --test
PYTHONDONTWRITEBYTECODE=1 python3 -m unittest discover -s test -p 'test_*.py'
python3 scripts/check_feed.py data
node scripts/build.mjs
node scripts/serve.mjs
```

Relever dans les paramètres le dernier succès des sources. Vérifier que le BLS de secours affiche ses dates officielles lorsque l’iCal BLS renvoie HTTP 403.
