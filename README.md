# À fond la caisse !

La caisse du bar de Capello'Bulles : une PWA mobile pour enregistrer les ventes, le mode de paiement, les offerts et la casse.

**Version actuelle : V1a.** Les produits sont fictifs, et les données restent dans le téléphone (`localStorage`). Le branchement au Google Sheet arrivera en V1b. Le cadrage est dans [cadrage.md](cadrage.md).

## Lancer l'appli sur son ordinateur

```bash
python3 -m http.server 8765
```

Puis ouvrir http://localhost:8765 dans Chrome. Pour simuler un téléphone : outils de développement (F12), puis l'icône téléphone.

## Les fichiers

| Fichier | Rôle |
|---|---|
| `index.html` | La page unique de l'appli |
| `style.css` | L'apparence (mobile first, couleurs du logo) |
| `app.js` | Les écrans, les actions et l'enregistrement des données |
| `config.js` | L'adresse du script Google (le code d'accès n'y est jamais écrit) |
| `categories.js` | Les catégories de la carte (les produits et les prix viennent de l'onglet Produits du Google Sheet) |
| `sw.js` | Le service worker, qui rend l'appli utilisable hors ligne |
| `manifest.webmanifest` | Nom, icône et couleurs pour installer l'appli sur un téléphone |
| `scripts/make_icons.py` | Regénère les icônes (`python3 scripts/make_icons.py`) |

## À chaque modification

Augmenter le numéro `CACHE` dans `sw.js` (`afc-v1` → `afc-v2`). Sinon, les téléphones garderont l'ancienne version en cache.
