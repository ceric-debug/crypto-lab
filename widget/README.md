# Übersicht sur Mac

Le fichier public `widget.json` contient uniquement du marché et des analyses publiques. Le flux fournit six entrées dans `assets`. Pour le widget Bitcoin Institutional Consensus, choisir `assets.find(asset => asset.symbol === 'BTC')`. Utiliser `updatedAt` et `stale` pour libeller la fraîcheur, et conserver le lien de provenance. Les champs sans données sont nuls.

1. Remplacer `https://VOTRE-COMPTE.github.io/crypto-lab/widget.json` dans `crypto-lab.jsx` par l’URL du flux GitHub Pages.
2. Copier le fichier sous un **nouveau nom** dans le dossier Widgets ouvert depuis le menu Übersicht. Garder une copie avant toute modification d’un widget existant.
3. Choisir *Refresh All Widgets* dans Übersicht et vérifier une heure de collecte récente.

Le fichier peut être lu avec `curl` et un parseur JSON dans un widget existant. L’exemple affiche les valeurs du flux sans installer ni modifier de widget sur la machine.
