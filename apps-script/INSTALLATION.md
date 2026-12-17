# Installer le Google Sheet de « À fond la caisse ! »

À faire **une seule fois**, connectée avec le **compte Google de l'asso** (le Sheet et le script lui appartiendront).

## 1. Créer le Sheet

1. Sur le Drive de l'asso : **Nouveau → Google Sheets → Feuille de calcul vierge**.
2. Le renommer : **À fond la caisse – données**.

## 2. Coller le script

1. Dans le Sheet : menu **Extensions → Apps Script**. Un nouvel onglet s'ouvre.
2. Renommer le projet (en haut à gauche) : **À fond la caisse**.
3. Dans le fichier `Code.gs`, **tout effacer**, puis coller le contenu du fichier [`Code.gs`](Code.gs) de ce dossier.
4. Enregistrer (icône disquette ou `Ctrl+S`).

## 3. Lancer l'installation

1. En haut, dans la liste des fonctions, choisir **installer**, puis cliquer sur **Exécuter**.
2. Google demande une autorisation : **Examiner les autorisations**, choisir le compte de l'asso.
3. Un écran « Google n'a pas validé cette application » s'affiche. C'est normal : c'est votre propre script, pas une appli publiée. Cliquer sur **Paramètres avancés**, puis **Accéder à À fond la caisse (non sécurisé)**, puis **Autoriser**.
4. En bas, dans le **Journal d'exécution**, une ligne affiche le **code d'accès de l'appli** (6 chiffres). **Notez-le** dans un endroit sûr : il sera demandé une fois sur chaque téléphone.
5. Revenir sur le Sheet : les 7 onglets sont créés (Articles, Produits, Ventes, Événements, Livraisons, Inventaires, Stock).

Si vous relancez `installer` par erreur, rien n'est modifié : le script s'arrête avec un message.

## 4. Publier le « pont » avec l'appli

1. Dans Apps Script : bouton bleu **Déployer → Nouveau déploiement**.
2. Roue dentée à côté de « Sélectionner le type » → **Application Web**.
3. Remplir :
   - Description : `V1b`
   - Exécuter en tant que : **Moi** (le compte de l'asso)
   - Qui a accès : **Tout le monde**
4. **Déployer**, puis **copier l'URL de l'application Web** (elle se termine par `/exec`).
5. Envoyer cette URL à Camille. **Ne pas envoyer le code d'accès avec.**

### Pourquoi « Tout le monde » ?
Les téléphones des bénévoles doivent pouvoir envoyer les ventes sans se connecter à Google. L'URL seule ne suffit pas : sans le code d'accès, le script refuse toute lecture ou écriture.

## 5. Quand le script est modifié

> La première ligne du script (`@OnlyCurrentDoc`) limite ses droits à **ce Sheet uniquement**. Google peut donc redemander une autorisation après la mise à jour : c'est normal, vérifier que le texte parle bien de **ce** fichier, puis autoriser.

Coller la nouvelle version de `Code.gs`, enregistrer, puis :
**Déployer → Gérer les déploiements → crayon (Modifier) → Version : Nouvelle version → Déployer.**
L'URL reste la même. (Un « Nouveau déploiement » créerait une **nouvelle** URL, et l'appli ne la connaîtrait pas.)

## 6. Mise à jour du 17/12/2026 : explications et largeur des colonnes

Pour un Sheet installé **avant** cette date (les titres sont sur la ligne 1) :

1. Coller la nouvelle version de `Code.gs` et enregistrer.
2. Dans la liste des fonctions, choisir **mettreAJourMiseEnForme**, puis **Exécuter**.
   - Chaque onglet reçoit une **ligne d'explication** en haut (ligne 1, fond jaune). Les titres passent en ligne 2, sur une seule ligne, et les colonnes sont élargies.
   - Les données déjà présentes descendent d'une ligne, rien n'est perdu.
   - Si on la relance, un onglet déjà à jour n'est pas décalé une deuxième fois.
3. **Tout de suite après**, déployer une nouvelle version (section 5). Sinon l'ancienne version publiée lirait la ligne des titres comme si c'était un produit.

## Les onglets en bref

| Onglet | Qui le remplit |
|---|---|
| Articles | Humains : ce qu'on compte en stock |
| Produits | Humains : la carte (prix, ordre, article de stock retiré à chaque vente) |
| Livraisons | Humains : date, article (liste déroulante), quantité |
| Ventes, Événements, Inventaires | L'appli (avertissement si on modifie à la main) |
| Stock | Formules : dernier inventaire + livraisons − ventes et casse |

**Règles à retenir :**
- Ne jamais **renommer** un article déjà utilisé : en créer un nouveau et passer l'ancien à « non » dans la colonne Actif.
- Les quantités de vin et de jus de pomme sont en **litres** (un cubis de 3 L = 3). Le sirop est compté en **bouteilles**.
- Une livraison datée du **même jour** qu'un inventaire est considérée comme **déjà comptée** par cet inventaire : faites l'inventaire après avoir rangé la livraison du jour.
