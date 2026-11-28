# Crypto Lab — Institutional Intelligence

Terminal francophone d’analyse non commerciale pour BTC, XRP, HBAR, WLFI, DOGE et ADA. Les cours, observations et objectifs sourcés portent leur date. Les simulations peuvent servir hors connexion après installation du cache et leurs saisies restent dans le navigateur.

## Essayer sur Mac

Depuis ce dossier, avec Node.js 20 ou supérieur et Python 3.9 ou supérieur :

```sh
node scripts/build.mjs
node scripts/serve.mjs
```

Ouvrir [Crypto Lab sur ce Mac](http://127.0.0.1:4173/). Le serveur local affiche l’interface, les données livrées et, si le réseau et le fournisseur le permettent, les cours consultés directement dans le navigateur. Le service worker est accessible sur localhost et sur HTTPS.

## Déployer

1. Créer un nouveau dépôt GitHub **public** pour ce projet, puis envoyer le code source sur la branche par défaut. Les données publiques sont destinées à un usage non commercial.
2. Dans **Settings → Pages → Build and deployment**, sélectionner **GitHub Actions**. Lancer le workflow de collecte depuis l’onglet **Actions**. Attendre le déploiement Pages puis ouvrir `snapshot.json` et `widget.json` sous l’URL de la page du dépôt. [Documentation GitHub](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)
3. Générer l’interface avec l’URL exacte du dossier de données Pages. Par exemple :

   ```sh
   CRYPTO_LAB_DATA_BASE="https://VOTRE-COMPTE.github.io/crypto-lab/" node scripts/build.mjs
   ```

4. Sur l’équipe **Free** du compte Netlify, publier manuellement le dossier `dist` sur **Netlify Drop**. Le ZIP Netlify précompilé fonctionne immédiatement en mode instantané et consultation directe des cours. Le build de l’étape précédente connecte la collecte de fond. [Netlify Drop](https://app.netlify.com/drop)
5. Une fois en ligne, relever le domaine `.netlify.app`, vérifier le statut du flux, ouvrir les paramètres de l’application, vérifier les heures, puis installer la PWA selon le guide.

Le workflow écrit les observations dans la branche de données dédiée et déploie GitHub Pages. Un dépôt Netlify relié à Git doit servir uniquement la branche du code. Le dépôt manuel évite tout déclenchement de Netlify durant les collectes.

## Documentation

- [Utilisation et installation iPhone/macOS](docs/utilisation.md)
- [Architecture, API, sécurité et quotas](docs/technique.md)
- [Méthodes de calcul et backtest](docs/modeles.md)
- [Sources et validation institutionnelles](docs/sources-institutionnelles.md)
- [Rapport de vérification](docs/verification.md)
- [Intégration Übersicht](widget/README.md)

`data/` fournit les données de démarrage de la PWA. `scripts/` contient la collecte et le build. `.github/workflows/` contient l’automatisation. Les calculs, l’interface et les scripts utilisent les bibliothèques standard uniquement.
