/**
 * @OnlyCurrentDoc
 * Limite les droits du script à CE Google Sheet uniquement (principe du moindre privilège) :
 * Google ne lui donne accès à aucune autre feuille de calcul du compte.
 */

/* =====================================================================
   À fond la caisse ! · Script du Google Sheet (Apps Script)

   Ce script vit DANS le Google Sheet de l'asso (menu Extensions > Apps Script).
   Il a deux rôles :
   1. installer() : à lancer UNE SEULE FOIS, crée les onglets, la carte et les formules.
      (mettreAJourMiseEnForme() : pour un Sheet installé avant le 17/12/2026.)
   2. doGet / doPost : le "pont" entre l'appli et le Sheet, une fois le script
      déployé en application Web.

   Aucun secret dans ce fichier : le code d'accès est rangé dans les
   "Propriétés du script" (Paramètres du projet), jamais dans le code.
   ===================================================================== */

const ONGLETS = {
  articles: 'Articles',
  produits: 'Produits',
  ventes: 'Ventes',
  evenements: 'Événements',
  livraisons: 'Livraisons',
  inventaires: 'Inventaires',
  stock: 'Stock',
};

const CATEGORIES = ['bieres', 'vins', 'softs', 'chaudes', 'sale', 'sucre', 'adhesions', 'autres'];

// Ce qu'on COMPTE. Clé = le nom de l'article (ne pas renommer un article déjà utilisé :
// en créer un nouveau et passer l'ancien en "non" dans la colonne Actif).
// Contenance : vide = on compte des unités ; sinon taille du contenant (cubis de 3 L, bouteille de sirop…).
const ARTICLES = [
  // [nom, unité, contenance, catégorie]
  ['TETE HAUTE BLONDE 33 CL', 'bouteille', '', 'bieres'],
  ['TETE HAUTE IPA 33 CL', 'bouteille', '', 'bieres'],
  ['L ECLUSIERE BLONDE', 'bouteille', '', 'bieres'],
  ['L ECLUSIERE IPA', 'bouteille', '', 'bieres'],
  ['TETE HAUTE IPA 75 CL', 'bouteille', '', 'bieres'],
  ['TETE HAUTE BLONDE 75 CL', 'bouteille', '', 'bieres'],
  ['L ECLUSIERE FUMEE', 'bouteille', '', 'bieres'],
  ['L ECLUSIERE DE NOEL', 'bouteille', '', 'bieres'],
  ['L ECLUSIERE BRUNE', 'bouteille', '', 'bieres'],
  ['VIN BLANC', 'litre', 3, 'vins'],
  ['VIN ROUGE', 'litre', 3, 'vins'],
  ['VIN ROSE', 'litre', 5, 'vins'],
  ['LIMONADE', 'bouteille', '', 'softs'],
  ['JUS DE POMME', 'litre', 3, 'softs'],
  ['COCA MEUH', 'bouteille', '', 'softs'],
  ['TETE HAUTE Ginger Beer', 'bouteille', '', 'softs'],
  ['SIROP', 'bouteille', 1, 'softs'],
  ['TETE HAUTE BIERE SANS ALC', 'bouteille', '', 'softs'],
  ['CHIPS', 'pièce', '', 'sale'],
  ['TORTILLAS', 'pièce', '', 'sale'],
  ['Baguettes Apéro Jambon', 'pièce', '', 'sale'],
  ['Baguettes Apéro Végé', 'pièce', '', 'sale'],
  ['Baguettes Apéro Poulet', 'pièce', '', 'sale'],
  ['GRESSINS', 'pièce', '', 'sale'],
  ['TARTI CURRY', 'pièce', '', 'sale'],
  ['TARTI TOSCANE', 'pièce', '', 'sale'],
  ['TARTI TOMATE', 'pièce', '', 'sale'],
  ['SAUCE MEX', 'pièce', '', 'sale'],
  ['PATÉ', 'pièce', '', 'sale'],
  ['Madeleines', 'pièce', '', 'sucre'],
  ['GUINNESS', 'bouteille', '', 'autres'],
];

// Ce qu'on VEND (les boutons de l'appli), et ce que chaque vente retire du stock.
const PRODUITS = [
  // [id, nom, catégorie, prix €, ordre, montant libre, article, quantité retirée]
  ['adhesion', 'Adhésion', 'adhesions', '', 1, 'oui', '', ''],
  ['th-blonde-33', 'TETE HAUTE BLONDE 33 CL', 'bieres', 3, 1, '', 'TETE HAUTE BLONDE 33 CL', 1],
  ['th-ipa-33', 'TETE HAUTE IPA 33 CL', 'bieres', 3.5, 2, '', 'TETE HAUTE IPA 33 CL', 1],
  ['ecl-blonde', 'L ECLUSIERE BLONDE jaune', 'bieres', 3, 3, '', 'L ECLUSIERE BLONDE', 1],
  ['ecl-ipa', 'L ECLUSIERE IPA rose', 'bieres', 3.5, 4, '', 'L ECLUSIERE IPA', 1],
  ['th-ipa-75', 'TETE HAUTE IPA 75 CL', 'bieres', 7.5, 5, '', 'TETE HAUTE IPA 75 CL', 1],
  ['th-blonde-75', 'TETE HAUTE BLONDE 75 CL', 'bieres', 7, 6, '', 'TETE HAUTE BLONDE 75 CL', 1],
  ['ecl-fumee', 'L ECLUSIERE FUMEE blanc', 'bieres', 3.5, 7, '', 'L ECLUSIERE FUMEE', 1],
  ['ecl-noel', 'L ECLUSIERE DE NOEL', 'bieres', 3.5, 8, '', 'L ECLUSIERE DE NOEL', 1],
  ['ecl-brune', 'L ECLUSIERE BRUNE', 'bieres', 3.5, 9, '', 'L ECLUSIERE BRUNE', 1],
  ['vin-blanc-verre', 'VIN BLANC verre', 'vins', 2.5, 1, '', 'VIN BLANC', 0.15],
  ['vin-rouge-verre', 'VIN ROUGE verre', 'vins', 2.5, 2, '', 'VIN ROUGE', 0.15],
  ['vin-blanc-pichet', 'VIN BLANC Pichet', 'vins', 6, 3, '', 'VIN BLANC', 0.5],
  ['vin-rose-verre', 'VIN ROSE verre', 'vins', 2.5, 4, '', 'VIN ROSE', 0.15],
  ['vin-rouge-pichet', 'VIN ROUGE Pichet', 'vins', 6, 5, '', 'VIN ROUGE', 0.5],
  ['limonade', 'LIMONADE', 'softs', 2.5, 1, '', 'LIMONADE', 1],
  ['jus-pomme', 'JUS DE POMME (verre)', 'softs', 2, 2, '', 'JUS DE POMME', 0.2],
  ['coca-meuh', 'COCA MEUH', 'softs', 2.5, 3, '', 'COCA MEUH', 1],
  ['ginger-beer', 'TETE HAUTE Ginger Beer', 'softs', 2.5, 4, '', 'TETE HAUTE Ginger Beer', 1],
  ['sirop', 'Sirops (verre 25 cl)', 'softs', 1, 5, '', 'SIROP', 1 / 30],
  ['th-sans-alcool', 'TETE HAUTE BIERE SANS ALC', 'softs', 3.5, 6, '', 'TETE HAUTE BIERE SANS ALC', 1],
  ['cafe', 'Café', 'chaudes', 1, 1, '', '', ''],
  ['the', 'Thé', 'chaudes', 1, 2, '', '', ''],
  ['tisane', 'Tisane', 'chaudes', 1, 3, '', '', ''],
  ['the-theiere', 'Thé (théière)', 'chaudes', 2, 4, '', '', ''],
  ['tisane-theiere', 'Tisane (théière)', 'chaudes', 2, 5, '', '', ''],
  ['chips', 'CHIPS', 'sale', 3, 1, '', 'CHIPS', 1],
  ['tortillas', 'TORTILLAS', 'sale', 3, 2, '', 'TORTILLAS', 1],
  ['baguettes-jambon', 'Baguettes Apéro Jambon', 'sale', 6, 3, '', 'Baguettes Apéro Jambon', 1],
  ['baguettes-vege', 'Baguettes Apéro Végé', 'sale', 6, 4, '', 'Baguettes Apéro Végé', 1],
  ['baguettes-poulet', 'Baguettes Apéro Poulet', 'sale', 6, 5, '', 'Baguettes Apéro Poulet', 1],
  ['gressins', 'GRESSINS', 'sale', 3, 6, '', 'GRESSINS', 1],
  ['tarti-curry', 'TARTI CURRY', 'sale', 4, 7, '', 'TARTI CURRY', 1],
  ['tarti-toscane', 'TARTI TOSCANE', 'sale', 4, 8, '', 'TARTI TOSCANE', 1],
  ['tarti-tomate', 'TARTI TOMATE', 'sale', 4, 9, '', 'TARTI TOMATE', 1],
  ['sauce-mex', 'SAUCE MEX', 'sale', 4, 10, '', 'SAUCE MEX', 1],
  ['pate', 'PATÉ', 'sale', 4, 11, '', 'PATÉ', 1],
  ['madeleines', 'Madeleines', 'sucre', 0.5, 1, '', 'Madeleines', 1],
  ['guinness', 'GUINNESS', 'autres', 5, 1, '', 'GUINNESS', 1],
  ['divers', 'Divers', 'autres', '', 2, 'oui', '', ''],
];

const ENTETES = {
  articles: ['Article', 'Unité', 'Contenance (pour l’inventaire)', 'Catégorie', 'Actif'],
  produits: ['id', 'Produit', 'Catégorie', 'Prix (€)', 'Ordre', 'Actif', 'Montant libre', 'Article de stock', 'Quantité retirée du stock'],
  ventes: ['Date', 'Événement (id)', 'Événement', 'Opération (id)', 'Type', 'Paiement', 'Produit (id)', 'Produit', 'Quantité', 'Prix unitaire (€)', 'Montant (€)', 'Article de stock', 'Quantité stock'],
  evenements: [
    'Événement (id)', 'Date', 'Événement', 'Bénévoles', 'Ouverture', 'Fermeture',
    'A. Total ventes (appli)', 'B. Fond de caisse initial', 'Caisse comptée (sans tirelires)', 'Tirelire cochon', 'Tirelire chat',
    'C. Total caisse (tout inclus)', 'D. Recettes en espèces', 'E. Recettes en CB (Monetico)', 'CB d’après l’appli', 'F. Recettes totales',
    'Adhésions → BasiCompta', 'Ventes café libre-service → BasiCompta', 'F3. Vente bar → BasiCompta', 'Écart (F3 − A)',
    'Offerts (€)', 'Casse (nb d’articles)',
  ],
  livraisons: ['Date', 'Article', 'Quantité (unité de stock)', 'Bénévole', 'Remarque'],
  inventaires: ['Date', 'Inventaire (id)', 'Bénévoles', 'Article', 'Quantité comptée', 'Stock calculé avant', 'Écart'],
  // Attention : un titre qui commence par "=" ou "+" serait pris pour une formule par Google Sheets.
  stock: ['Article', 'Unité', 'Dernier inventaire', 'Quantité à l’inventaire', 'Livraisons depuis (+)', 'Ventes et casse depuis (−)', 'Stock calculé (=)', 'En contenants (cubis…)'],
};

// Mise en page de chaque onglet : ligne 1 = explication, ligne 2 = titres, données à partir de la ligne 3.
const LIGNE_ENTETE = 2;
const DEBUT = 3;

const DESCRIPTIONS = {
  articles:
    '📦 ARTICLES DE STOCK · Ce qu’on compte lors d’un inventaire. Rempli à la main. Ne jamais renommer un article déjà utilisé : en créer un nouveau et passer l’ancien à « non » dans la colonne Actif.',
  produits:
    '🍺 CARTE DU BAR · Les boutons de l’appli : prix, ordre d’affichage (1 = en haut de la catégorie) et article de stock retiré à chaque vente. Rempli à la main ; l’appli relit cet onglet.',
  ventes:
    '🧾 VENTES · Une ligne par produit vendu, offert ou cassé. Rempli automatiquement par l’appli à la fermeture de la caisse. Ne pas modifier à la main.',
  evenements:
    '📅 ÉVÉNEMENTS · Une ligne par événement (soirée ou journée) : caisse, tirelires et CB. Les colonnes « → BasiCompta » sont à reporter par les bénévoles compta. Rempli automatiquement par l’appli.',
  livraisons:
    '🚚 LIVRAISONS · À remplir à la main à chaque livraison : date, article (liste déroulante) et quantité dans l’unité de stock (bouteilles, litres, pièces).',
  inventaires:
    '🔍 INVENTAIRES · Les comptages réels, avec l’écart par rapport au stock calculé. Rempli automatiquement par l’écran Inventaire de l’appli. Ne pas modifier à la main.',
  stock:
    '📊 STOCK · Calculé automatiquement : dernier inventaire + livraisons − ventes et casse. Ne rien saisir ici.',
};

/* =====================================================================
   1. INSTALLATION (à lancer une seule fois)
   ===================================================================== */
function installer() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (ss.getSheetByName(ONGLETS.ventes)) {
    throw new Error('Le Sheet est déjà installé : rien n’a été modifié.');
  }
  // Format français et heure de Paris : évite les dates lues "à l'américaine".
  ss.setSpreadsheetLocale('fr_FR');
  ss.setSpreadsheetTimeZone('Europe/Paris');

  const anciens = ss.getSheets();
  const f = {};
  for (const cle of Object.keys(ONGLETS)) f[cle] = ss.insertSheet(ONGLETS[cle]);
  anciens.forEach((s) => ss.deleteSheet(s)); // l'onglet vide créé avec le fichier

  // Articles et produits de départ
  f.articles.getRange(DEBUT, 1, ARTICLES.length, 5).setValues(ARTICLES.map((a) => [a[0], a[1], a[2], a[3], 'oui']));
  f.produits
    .getRange(DEBUT, 1, PRODUITS.length, 9)
    .setValues(PRODUITS.map((p) => [p[0], p[1], p[2], p[3], p[4], 'oui', p[5], p[6], p[7]]));

  appliquerReglages(f);

  // Onglets remplis par l'appli ou par des formules : un avertissement avant toute modification à la main.
  ['ventes', 'evenements', 'inventaires', 'stock'].forEach((cle) => {
    f[cle].protect().setDescription('Rempli par l’appli À fond la caisse : ne pas modifier à la main').setWarningOnly(true);
  });
  ss.setActiveSheet(f.stock);

  // Code d'accès de l'appli : rangé dans les propriétés du script, affiché une seule fois.
  const code = String(Math.floor(100000 + Math.random() * 900000));
  PropertiesService.getScriptProperties().setProperty('CODE_ACCES', code);
  Logger.log('Installation terminée. Code d’accès de l’appli : ' + code + ' (notez-le, il sera demandé une fois par téléphone).');
}

/* À lancer UNE fois sur un Sheet installé avant le 17/12/2026 (titres sur la ligne 1) :
   ajoute la ligne d'explication en haut de chaque onglet et élargit les colonnes.
   Sans danger si on la relance : un onglet déjà à jour n'est pas décalé une 2e fois. */
function mettreAJourMiseEnForme() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const f = {};
  for (const cle of Object.keys(ONGLETS)) {
    f[cle] = ss.getSheetByName(ONGLETS[cle]);
    if (!f[cle]) throw new Error('Onglet introuvable : ' + ONGLETS[cle] + ' (ne pas renommer les onglets).');
    const dejaAJour = f[cle].getRange(LIGNE_ENTETE, 1).getValue() === ENTETES[cle][0];
    if (!dejaAJour) f[cle].insertRowBefore(1); // décale tout d'une ligne vers le bas, données comprises
  }
  appliquerReglages(f);
  Logger.log('Mise en forme terminée.');
}

// Tout ce qui dépend de la position des lignes : explications, titres, listes, formats, formules.
// Utilisé par installer() et mettreAJourMiseEnForme().
function appliquerReglages(f) {
  for (const cle of Object.keys(ONGLETS)) preparerOnglet(f[cle], cle);

  const d = DEBUT;
  // Listes déroulantes : moins de fautes de frappe
  const liste = (valeurs) => SpreadsheetApp.newDataValidation().requireValueInList(valeurs, true).build();
  const listeArticles = SpreadsheetApp.newDataValidation().requireValueInRange(f.articles.getRange(`A${d}:A`), true).build();
  f.articles.getRange(`B${d}:B`).setDataValidation(liste(['bouteille', 'litre', 'pièce']));
  f.articles.getRange(`D${d}:D`).setDataValidation(liste(CATEGORIES));
  f.articles.getRange(`E${d}:E`).setDataValidation(liste(['oui', 'non']));
  f.produits.getRange(`C${d}:C`).setDataValidation(liste(CATEGORIES));
  f.produits.getRange(`F${d}:G`).setDataValidation(liste(['oui', 'non']));
  f.produits.getRange(`H${d}:H`).setDataValidation(listeArticles);
  f.livraisons.getRange(`B${d}:B`).setDataValidation(listeArticles);

  // Formats
  f.produits.getRange(`D${d}:D`).setNumberFormat('0.00 €');
  f.produits.getRange(`I${d}:I`).setNumberFormat('0.000');
  f.ventes.getRange(`A${d}:A`).setNumberFormat('dd/mm/yyyy hh:mm');
  f.ventes.getRange(`J${d}:K`).setNumberFormat('0.00 €');
  f.evenements.getRange(`B${d}:B`).setNumberFormat('dd/mm/yyyy');
  f.evenements.getRange(`E${d}:F`).setNumberFormat('hh:mm');
  f.evenements.getRange(`G${d}:U`).setNumberFormat('0.00 €');
  f.livraisons.getRange(`A${d}:A`).setNumberFormat('dd/mm/yyyy');
  f.inventaires.getRange(`A${d}:A`).setNumberFormat('dd/mm/yyyy hh:mm');
  f.stock.getRange(`C${d}:C`).setNumberFormat('dd/mm/yyyy hh:mm');
  f.stock.getRange(`D${d}:H`).setNumberFormat('0.##');

  // Stock : des formules qui s'étendent toutes seules quand on ajoute un article.
  // Stock = quantité comptée au dernier inventaire + livraisons depuis − ventes et casse depuis.
  // Les formules sont écrites avec des virgules (syntaxe anglaise). Un Sheet réglé en français attend des
  // points-virgules entre les arguments : on les remplace selon la langue du fichier.
  const enAnglais = SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetLocale().startsWith('en');
  const formule = (texte) => (enAnglais ? texte : texte.replace(/,/g, ';'));
  const dernierInv = (a) => `MAXIFS(Inventaires!A:A, Inventaires!D:D, ${a})`;
  const col = (c) => `${c}${d}:${c}`; // ex. "A3:A"
  f.stock.getRange(`A${d}`).setFormula(formule(`=FILTER(Articles!${col('A')}, Articles!${col('A')}<>"", Articles!${col('E')}<>"non")`));
  f.stock.getRange(`B${d}`).setFormula(formule(`=BYROW(${col('A')}, LAMBDA(a, IF(a="", "", XLOOKUP(a, Articles!A:A, Articles!B:B))))`));
  f.stock.getRange(`C${d}`).setFormula(formule(`=BYROW(${col('A')}, LAMBDA(a, IF(a="", "", LET(d, ${dernierInv('a')}, IF(d=0, "", d)))))`));
  f.stock.getRange(`D${d}`).setFormula(
    formule(`=BYROW(${col('A')}, LAMBDA(a, IF(a="", "", LET(d, ${dernierInv('a')}, IF(d=0, 0, SUMIFS(Inventaires!E:E, Inventaires!D:D, a, Inventaires!A:A, d))))))`)
  );
  f.stock.getRange(`E${d}`).setFormula(
    formule(`=BYROW(${col('A')}, LAMBDA(a, IF(a="", "", SUMIFS(Livraisons!C:C, Livraisons!B:B, a, Livraisons!A:A, ">"&${dernierInv('a')}))))`)
  );
  f.stock.getRange(`F${d}`).setFormula(
    formule(`=BYROW(${col('A')}, LAMBDA(a, IF(a="", "", SUMIFS(Ventes!M:M, Ventes!L:L, a, Ventes!A:A, ">"&${dernierInv('a')}))))`)
  );
  f.stock.getRange(`G${d}`).setFormula(formule(`=MAP(${col('A')}, ${col('D')}, ${col('E')}, ${col('F')}, LAMBDA(a, q, e, v, IF(a="", "", q + e - v)))`));
  f.stock
    .getRange(`H${d}`)
    .setFormula(formule(`=MAP(${col('A')}, ${col('G')}, LAMBDA(a, g, IF(a="", "", LET(c, XLOOKUP(a, Articles!A:A, Articles!C:C), IF(N(c)=0, "", g / c)))))`));
}

// Ligne 1 : l'explication de l'onglet. Ligne 2 : les titres sur une seule ligne. Colonnes assez larges.
function preparerOnglet(f, cle) {
  const entetes = ENTETES[cle];
  const n = entetes.length;

  f.getRange(LIGNE_ENTETE, 1, 1, n).setValues([entetes]).setFontWeight('bold').setBackground('#dcebe5').setWrap(false);
  f.setFrozenRows(LIGNE_ENTETE);

  // Largeur : assez pour le titre et pour les valeurs déjà présentes (environ 7,5 pixels par caractère).
  const valeurs = f.getLastRow() >= DEBUT ? f.getRange(DEBUT, 1, f.getLastRow() - DEBUT + 1, n).getDisplayValues() : [];
  let largeurTotale = 0;
  entetes.forEach((titre, i) => {
    const plusLong = Math.max(titre.length, ...valeurs.map((ligne) => String(ligne[i]).length));
    const largeur = Math.min(320, Math.max(90, Math.round(plusLong * 7.5) + 30));
    f.setColumnWidth(i + 1, largeur);
    largeurTotale += largeur;
  });

  // Explication sur toute la largeur des colonnes utilisées, renvoyée à la ligne si besoin.
  const texte = DESCRIPTIONS[cle];
  const nbLignes = Math.max(1, Math.ceil((texte.length * 7) / largeurTotale));
  f.getRange(1, 1, 1, n).breakApart().merge()
    .setValue(texte).setWrap(true).setVerticalAlignment('middle')
    .setFontStyle('italic').setFontColor('#0c4739').setBackground('#fff7d6');
  f.setRowHeight(1, nbLignes * 18 + 14);
}

/* =====================================================================
   2. LE PONT AVEC L'APPLI (application Web)
   ===================================================================== */

// Lecture : la carte, les articles et le stock calculé.  URL : ...?code=123456
function doGet(e) {
  return repondre(() => {
    verifierCode(e.parameter.code);
    return { produits: lireProduits(), articles: lireArticles(), stock: lireStock() };
  });
}

// Écriture : un inventaire ou un événement fermé (avec ses ventes).
// L'appli envoie du JSON en "text/plain" : ça évite une vérification CORS que Apps Script ne gère pas.
function doPost(e) {
  return repondre(() => {
    const donnees = JSON.parse(e.postData.contents);
    verifierCode(donnees.code);
    const verrou = LockService.getScriptLock(); // un seul envoi traité à la fois
    verrou.waitLock(20000);
    try {
      if (donnees.type === 'inventaire') return enregistrerInventaire(donnees.inventaire);
      if (donnees.type === 'evenement') return enregistrerEvenement(donnees.evenement);
      throw new Error('Type inconnu : ' + donnees.type);
    } finally {
      verrou.releaseLock();
    }
  });
}

function repondre(action) {
  let resultat;
  try {
    resultat = Object.assign({ ok: true }, action());
  } catch (err) {
    resultat = { ok: false, erreur: err.message };
  }
  return ContentService.createTextOutput(JSON.stringify(resultat)).setMimeType(ContentService.MimeType.JSON);
}

function verifierCode(code) {
  const attendu = PropertiesService.getScriptProperties().getProperty('CODE_ACCES');
  if (!attendu || String(code) !== attendu) throw new Error('Code d’accès incorrect');
}

const onglet = (cle) => SpreadsheetApp.getActiveSpreadsheet().getSheetByName(ONGLETS[cle]);
const lignes = (cle) => onglet(cle).getDataRange().getValues().slice(LIGNE_ENTETE); // sans l'explication ni les titres

function lireProduits() {
  return lignes('produits')
    .filter((p) => p[0] && p[5] !== 'non')
    .map((p) => ({
      id: String(p[0]),
      nom: String(p[1]),
      categorie: String(p[2]),
      prix: p[6] === 'oui' ? null : Math.round(Number(p[3]) * 100), // en centimes, comme dans l'appli
      ordre: Number(p[4]) || 99,
      libre: p[6] === 'oui',
      article: String(p[7] || ''),
      quantiteStock: Number(p[8]) || 0,
    }));
}

function lireArticles() {
  return lignes('articles')
    .filter((a) => a[0] && a[4] !== 'non')
    .map((a) => ({ nom: String(a[0]), unite: String(a[1]), contenance: Number(a[2]) || null, categorie: String(a[3]) }));
}

function lireStock() {
  const stock = {};
  lignes('stock').forEach((s) => {
    if (s[0]) stock[String(s[0])] = { quantite: Number(s[6]) || 0, dernierInventaire: s[2] ? new Date(s[2]).toISOString() : null };
  });
  return stock;
}

// Évite d'enregistrer deux fois le même envoi (si l'appli renvoie après une coupure de réseau).
function dejaEnregistre(cle, colonne, id) {
  const plage = onglet(cle).getRange(colonne + ':' + colonne);
  return plage.createTextFinder(String(id)).matchEntireCell(true).findNext() !== null;
}

function enregistrerInventaire(inv) {
  if (dejaEnregistre('inventaires', 'B', inv.id)) return { deja: true };
  const stockAvant = lireStock();
  const date = new Date(inv.date);
  const nouvelles = inv.lignes.map((l) => {
    const avant = stockAvant[l.article] ? stockAvant[l.article].quantite : 0;
    return [date, inv.id, inv.benevoles, l.article, l.quantite, avant, l.quantite - avant];
  });
  if (nouvelles.length) ajouter('inventaires', nouvelles);
  return { lignes: nouvelles.length };
}

function enregistrerEvenement(ev) {
  if (dejaEnregistre('evenements', 'A', ev.id)) return { deja: true };
  const produits = {};
  lireProduits().forEach((p) => (produits[p.id] = p));
  // Une ligne par produit vendu (ou cassé). Les opérations annulées ne sont pas envoyées par l'appli.
  const ventes = [];
  ev.operations.forEach((op) => {
    op.lignes.forEach((l) => {
      const p = produits[l.produitId] || {};
      ventes.push([
        new Date(op.date), ev.id, ev.titre, op.id, op.type, op.paiement || '',
        l.produitId, l.nom, l.qte, l.prix / 100, (l.prix * l.qte) / 100,
        p.article || '', p.article ? l.qte * p.quantiteStock : '',
      ]);
    });
  });
  if (ventes.length) ajouter('ventes', ventes);

  const c = ev.cloture;
  const k = c.compta;
  const euros = (centimes) => (centimes === null || centimes === undefined ? '' : centimes / 100);
  ajouter('evenements', [[
    ev.id, new Date(ev.ouverture), ev.titre, ev.benevoles, new Date(ev.ouverture), new Date(c.date),
    euros(k.A), euros(k.B), euros(c.especesComptees), euros(c.cochon), euros(c.chat),
    euros(k.C), euros(k.D), euros(c.monetico), euros(c.cb), euros(k.F),
    euros(k.adhesions), euros(k.cafe), euros(k.F3), euros(k.ecart),
    euros(c.offert), c.nbCasse,
  ]]);
  return { ventes: ventes.length };
}

function ajouter(cle, nouvelles) {
  const f = onglet(cle);
  f.getRange(f.getLastRow() + 1, 1, nouvelles.length, nouvelles[0].length).setValues(nouvelles);
}
