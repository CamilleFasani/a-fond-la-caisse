'use strict';

/* =====================================================================
   À fond la caisse !
   Tout est enregistré dans le téléphone (localStorage) à chaque action,
   pour ne rien perdre si l'appli se ferme ou si internet coupe.
   La carte (produits et prix) est lue dans le Google Sheet de l'asso,
   puis gardée dans le téléphone pour fonctionner sans internet.
   ===================================================================== */

// ---------- Stockage dans le téléphone ----------
const CLES = {
  evenement: 'afc.evenement', // l'événement en cours (caisse ouverte)
  panier: 'afc.panier',       // le panier en cours
  archives: 'afc.archives',   // les événements fermés (à envoyer au Sheet en V1b)
  fond: 'afc.dernierFond',    // le dernier fond de caisse, pour pré-remplir
  code: 'afc.code',           // le code d'accès au Sheet, tapé une fois sur ce téléphone
  carte: 'afc.carte',         // la dernière carte reçue du Sheet (copie pour le hors-ligne)
  inventaire: 'afc.inventaire', // l'inventaire en cours de comptage (brouillon)
  envois: 'afc.envois',       // les envois au Sheet pas encore partis (file d'attente)
};

function lire(cle, defaut) {
  try {
    const valeur = localStorage.getItem(cle);
    return valeur ? JSON.parse(valeur) : defaut;
  } catch {
    return defaut;
  }
}
function ecrire(cle, valeur) {
  localStorage.setItem(cle, JSON.stringify(valeur));
}

// ---------- Petits outils ----------
const FORMAT_EUROS = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' });
const euros = (centimes) => FORMAT_EUROS.format(centimes / 100);

// "12,5" ou "12.50" → 1250 centimes. Renvoie null si ce n'est pas un nombre.
function versCentimes(texte) {
  const nettoye = String(texte ?? '').trim().replace(',', '.');
  if (!/^\d+(\.\d{0,2})?$/.test(nettoye)) return null;
  return Math.round(parseFloat(nettoye) * 100);
}
const versSaisie = (centimes) => (centimes / 100).toFixed(2).replace('.', ',');

// Empêche un texte tapé par un bénévole d'être interprété comme du HTML.
const echapper = (texte) =>
  String(texte).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// Identifiant unique pour chaque opération (évitera les doublons lors de l'envoi au Sheet en V1b).
const nouvelId = () =>
  crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`;

const heure = (iso) => new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
const dateLongue = (d) => {
  const texte = d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  return texte.charAt(0).toUpperCase() + texte.slice(1); // "mercredi" → "Mercredi"
};
const dateCourte = (iso) => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });

// ---------- État de l'appli ----------
const TITRE_DEFAUT = 'Bar Asso';
let evenement = lire(CLES.evenement, null);
const panierSauve = lire(CLES.panier, { lignes: [], mode: 'vente' });

const ui = {
  ecran: evenement ? 'categories' : 'accueil',
  categorie: null,
  mode: panierSauve.mode,      // 'vente' ou 'casse'
  panier: panierSauve.lignes,  // [{ cle, produitId, nom, prix, qte, libre }]
  titre: TITRE_DEFAUT,
  titreAutre: '',
  benevoles: '',
  fondSaisi: null,
  produitLibre: null,
  derniereOperation: null,
  message: '',
  etatSheet: '', // message sous les boutons de l'accueil (carte mise à jour, pas de réseau…)
  resume: null,
};

// La carte vient uniquement du Sheet. Sans carte reçue, on ne peut pas ouvrir la caisse.
let carte = lire(CLES.carte, null);
const listeProduits = () => carte?.produits ?? [];

const sauverEvenement = () => ecrire(CLES.evenement, evenement);
const sauverPanier = () => ecrire(CLES.panier, { lignes: ui.panier, mode: ui.mode });

const totalPanier = () => ui.panier.reduce((s, l) => s + l.prix * l.qte, 0);
const nbArticles = () => ui.panier.reduce((s, l) => s + l.qte, 0);
const qteDansPanier = (produitId) =>
  ui.panier.filter((l) => l.produitId === produitId).reduce((s, l) => s + l.qte, 0);

const produitsDe = (categorieId) =>
  listeProduits().filter((p) => p.categorie === categorieId && !(ui.mode === 'casse' && p.libre)).sort(
    (a, b) => a.ordre - b.ordre
  );

// Les opérations ne sont jamais effacées : une annulation est une nouvelle ligne qui "pointe" vers l'opération annulée.
function operationsActives() {
  const annulees = new Set(evenement.operations.filter((o) => o.type === 'annulation').map((o) => o.refId));
  return evenement.operations.filter((o) => o.type !== 'annulation' && !annulees.has(o.id));
}

function bilan() {
  const b = { especes: 0, cb: 0, offert: 0, adhEspeces: 0, adhCb: 0, nbVentes: 0, nbOfferts: 0, nbCasse: 0 };
  for (const o of operationsActives()) {
    const nb = o.lignes.reduce((s, l) => s + l.qte, 0);
    const adhesions = o.lignes.filter((l) => l.produitId === 'adhesion').reduce((s, l) => s + l.prix * l.qte, 0);
    if (o.type === 'casse') {
      b.nbCasse += nb;
    } else if (o.paiement === 'especes') {
      b.especes += o.total;
      b.adhEspeces += adhesions;
      b.nbVentes++;
    } else if (o.paiement === 'cb') {
      b.cb += o.total;
      b.adhCb += adhesions;
      b.nbVentes++;
    } else {
      b.offert += o.total;
      b.nbOfferts += nb;
    }
  }
  b.especesAttendues = evenement.fond + b.especes;
  // "A. Total ventes d'après le pointage" : ce qui est vendu au bar, sans les adhésions ni les offerts.
  b.ventesBar = b.especes + b.cb - b.adhEspeces - b.adhCb;
  return b;
}

const contientAdhesion = () => ui.panier.some((l) => l.produitId === 'adhesion');

// Les calculs de la fiche "Ventes d'après les recettes" du journal, avec les mêmes lettres (B à F3).
// Ils ne sont pas affichés dans l'appli : ils sont enregistrés pour l'onglet Événements du Sheet (V1b).
// Renvoie null tant qu'un des montants à compter n'est pas saisi.
function calculsCompta(b, saisies) {
  const { especesComptees, cochon, chat, monetico } = saisies;
  if ([especesComptees, cochon, chat].includes(null)) return null;
  const B = evenement.fond;
  const C = especesComptees + cochon + chat; // total caisse "tout inclus" (caisse + tirelires)
  const D = C - B;
  const E = monetico ?? b.cb; // si le total Monetico n'est pas saisi, on prend celui de l'appli
  const F = D + E;
  const adhesions = cochon + b.adhCb;
  const cafe = chat;
  const F3 = F - adhesions - cafe;
  return { A: b.ventesBar, B, C, D, E, F, adhesions, cafe, F3, ecart: F3 - b.ventesBar };
}

function lireSaisiesFermeture() {
  const val = (id) => versCentimes(document.getElementById(id)?.value);
  return { especesComptees: val('compte-especes'), cochon: val('tirelire-cochon'), chat: val('tirelire-chat'), monetico: val('compte-cb') };
}

function enregistrer(type, paiement, extra = {}) {
  const operation = {
    id: nouvelId(),
    date: new Date().toISOString(),
    type, // 'vente' ou 'casse'
    paiement, // 'especes', 'cb', 'offert' ou null (casse)
    lignes: ui.panier.map(({ produitId, nom, prix, qte }) => ({ produitId, nom, prix, qte })),
    total: totalPanier(),
    ...extra,
  };
  evenement.operations.push(operation);
  sauverEvenement();
  ui.panier = [];
  ui.mode = 'vente';
  sauverPanier();
  ui.derniereOperation = operation;
  aller('confirmation');
}

/* =====================================================================
   Morceaux d'écran réutilisés
   ===================================================================== */
function entete() {
  return `
  <header class="entete">
    <img src="assets/icon-192.png" alt="" class="entete-icone">
    <div class="entete-texte">
      <strong>${echapper(evenement.titre)}</strong>
      <span>${dateCourte(evenement.ouverture)} · ${echapper(evenement.benevoles ?? "")}</span>
    </div>
    <button class="btn-menu" data-action="menu" aria-label="Menu">☰</button>
  </header>`;
}

// Sous "Ouvrir la caisse" : l'état du lien avec le Sheet.
function blocSheet() {
  const etat = ui.etatSheet ? `<p class="aide" role="status">${echapper(ui.etatSheet)}</p>` : '';
  if (!lire(CLES.code, null)) {
    return `<button class="btn btn-lien" data-action="code">📋 Récupérer la carte</button>${etat}`;
  }
  const date = carte ? `Carte du ${dateCourte(carte.date)} à ${heure(carte.date)}` : 'Carte pas encore reçue du Sheet';
  const nb = fileEnvois().length;
  const attente = nb
    ? `<p class="aide">⏳ ${nb} envoi${nb > 1 ? 's' : ''} en attente pour le Sheet.</p>
       <button class="btn btn-secondaire btn-bloc" data-action="envoyer">📤 Réessayer l’envoi</button>`
    : '';
  return `
    ${attente}
    <button class="btn btn-lien" data-action="maj-carte">🔄 Mettre à jour la carte</button>
    <p class="aide">${date}</p>${etat}`;
}

// Premier lancement (ou carte effacée) : on ne propose pas d'ouvrir la caisse, seulement de récupérer la carte.
function blocSansCarte() {
  const etat = ui.etatSheet ? `<p class="aide" role="status">${echapper(ui.etatSheet)}</p>` : '';
  const relie = lire(CLES.code, null);
  return `
    <p class="aide">Avant d'utiliser l'appli pour la première fois, récupère la carte du bar sur ton téléphone en appuyant sur « Récupérer la carte ».</p>
    <button class="btn btn-principal btn-geant" data-action="${relie ? 'maj-carte' : 'code'}">
      📋 Récupérer la carte
    </button>${etat}`;
}

function bandeauCasse() {
  if (ui.mode !== 'casse') return '';
  return `
  <div class="bandeau-casse" role="status">
    <span>💥 Mode casse</span>
    <button data-action="quitter-casse">Quitter</button>
  </div>`;
}

function barrePanier() {
  const n = nbArticles();
  const texte = n
    ? `<span>🛒 ${n} article${n > 1 ? 's' : ''} · ${euros(totalPanier())}</span><span>Voir ›</span>`
    : '🛒 Panier vide';
  return `
  <div class="barre-panier">
    <button class="btn btn-principal btn-bloc" data-action="panier" ${n ? '' : 'disabled'}>${texte}</button>
  </div>`;
}

const retour = (action, texte) => `<button class="btn-retour" data-action="${action}">‹ ${texte}</button>`;

/* =====================================================================
   Lien avec le Google Sheet (lecture de la carte)
   ===================================================================== */
// On demande la carte à l'application Web Apps Script (URL_SHEET, dans config.js).
// fetch = la fonction du navigateur qui appelle une adresse et attend la réponse.
// Le délai de 15 s évite d'attendre indéfiniment quand le réseau (wifi ou données mobiles) décroche.
async function lireSheet(code) {
  const reponse = await fetch(`${URL_SHEET}?code=${encodeURIComponent(code)}`, { signal: AbortSignal.timeout(15000) });
  const donnees = await reponse.json();
  if (!donnees.ok) throw new Error(donnees.erreur);
  return donnees;
}

// Une faute de frappe dans le Sheet (catégorie inconnue, prix vide) ne doit pas casser la caisse :
// on écarte ces lignes et on le signale.
const ID_CATEGORIES = CATEGORIES.map((c) => c.id);
const produitValide = (p) =>
  p.id && p.nom && ID_CATEGORIES.includes(p.categorie) && (p.libre || (Number.isInteger(p.prix) && p.prix > 0));

async function majCarte(code) {
  const donnees = await lireSheet(code);
  const recus = donnees.produits ?? [];
  const produits = recus.filter(produitValide);
  if (produits.length === 0) throw new Error('La carte du Sheet est vide : rien n’a été changé.');
  carte = { produits, articles: donnees.articles ?? [], date: new Date().toISOString() };
  ecrire(CLES.carte, carte);
  const ecartes = recus.length - produits.length;
  return ecartes > 0
    ? `⚠️ Carte mise à jour, mais ${ecartes} ligne(s) de l’onglet Produits ignorée(s) : catégorie ou prix à corriger.`
    : '✓ Carte mise à jour.';
}

function messageErreurSheet(err) {
  if (err.message === 'Code d’accès incorrect') return 'Code incorrect. Il est dans le classeur, tiroir central du comptoir.';
  // TypeError = pas de réseau ; TimeoutError = le Sheet n'a pas répondu à temps.
  if (['TypeError', 'TimeoutError', 'AbortError', 'SyntaxError'].includes(err.name))
    return 'Pas de connexion internet. Réessaie quand le wifi ou les données mobiles reviennent.';
  return err.message;
}

/* =====================================================================
   Envois au Sheet (file d'attente)
   ===================================================================== */
// Chaque envoi est d'abord rangé dans le téléphone, puis envoyé. Sans réseau, il reste dans la file
// et repart tout seul plus tard (au prochain lancement ou quand le réseau revient).
// Le Sheet reconnaît un envoi déjà reçu grâce à son id : renvoyer deux fois ne crée pas de doublon.
const fileEnvois = () => lire(CLES.envois, []);
function ajouterEnvoi(type, contenu) {
  ecrire(CLES.envois, [...fileEnvois(), { type, id: contenu.id, contenu }]);
}

let envoisEnCours = false;
async function envoyerFile() {
  const code = lire(CLES.code, null);
  if (!code) throw new Error('Code d’accès incorrect');
  for (const envoi of fileEnvois()) {
    // Corps en texte simple : le navigateur l'envoie sans vérification CORS préalable, que Apps Script ne gère pas.
    const reponse = await fetch(URL_SHEET, {
      method: 'POST',
      body: JSON.stringify({ code, type: envoi.type, [envoi.type]: envoi.contenu }),
      signal: AbortSignal.timeout(30000),
    });
    const resultat = await reponse.json();
    if (!resultat.ok) throw new Error(resultat.erreur);
    ecrire(CLES.envois, fileEnvois().filter((e) => e.id !== envoi.id)); // reçu : on le retire de la file
  }
}

// Lance les envois en attente et renvoie un message pour l'accueil ('' s'il n'y avait rien à envoyer).
async function lancerEnvois() {
  if (envoisEnCours || fileEnvois().length === 0) return '';
  envoisEnCours = true;
  try {
    await envoyerFile();
    return '✓ Bien reçu par le Sheet.';
  } catch (err) {
    if (err.message === 'Code d’accès incorrect') {
      localStorage.removeItem(CLES.code);
      return 'Le code d’accès a changé : appuie sur « Récupérer la carte » pour le retaper. Rien n’est perdu.';
    }
    // Le Sheet a répondu, mais avec une erreur (onglet renommé, bug du script…) : on le dit clairement.
    if (!['TypeError', 'TimeoutError', 'AbortError', 'SyntaxError'].includes(err.name)) {
      return `⚠️ Le Sheet a refusé l’envoi (${err.message}). C’est gardé dans le téléphone : préviens la personne qui gère le Sheet.`;
    }
    return '⏳ Pas de réseau : c’est gardé dans le téléphone et ça partira tout seul plus tard.';
  } finally {
    envoisEnCours = false;
  }
}

/* =====================================================================
   Inventaire
   ===================================================================== */
// On compte dans l'unité du stock : litres pour le vin et le jus, bouteilles, pièces.
// Pour les articles en contenants (cubis, bouteilles de sirop), on compte les pleins
// puis on estime l'entamé (¼, ½, ¾) : l'appli fait la conversion.
const NOM_UNITE = { litre: 'L', bouteille: 'bouteilles', pièce: 'pièces' };
const nomUnite = (u) => NOM_UNITE[u] ?? u;
const FRACTIONS = [
  [0, '0'],
  [0.25, '¼'],
  [0.5, '½'],
  [0.75, '¾'],
];
const FORMAT_NOMBRE = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 });

// Texte saisi → nombre. null = champ vide ; NaN = saisie invalide.
function versNombre(texte) {
  const t = String(texte ?? '').trim().replace(',', '.');
  if (t === '') return null;
  const n = Number(t);
  return Number.isFinite(n) && n >= 0 ? n : NaN;
}

// Le brouillon est enregistré à chaque saisie : compter la réserve prend du temps,
// l'appli peut se fermer entre-temps sans rien perdre.
let brouillon = lire(CLES.inventaire, null); // { benevoles, saisies: { [article]: { valeur, entame } } }
const sauverBrouillon = () => ecrire(CLES.inventaire, brouillon);
const articlesInventaire = () => carte?.articles ?? [];
const brouillonCommence = () => Boolean(brouillon && (brouillon.benevoles || Object.keys(brouillon.saisies).length));

// Quantité comptée, dans l'unité du stock. null = article pas compté.
function quantiteComptee(article) {
  const s = brouillon.saisies[article.nom];
  if (!s) return null;
  const n = versNombre(s.valeur);
  if (!article.contenance) return n;
  if (n === null && s.entame == null) return null;
  if (Number.isNaN(n)) return NaN;
  return ((n ?? 0) + (s.entame ?? 0)) * article.contenance;
}

function texteQuantite(article) {
  const q = quantiteComptee(article);
  if (q === null) return '';
  if (Number.isNaN(q)) return 'Nombre à corriger';
  return `= ${FORMAT_NOMBRE.format(q)} ${nomUnite(article.unite)}`;
}

function ligneInventaire(article) {
  const i = articlesInventaire().indexOf(article);
  const s = brouillon.saisies[article.nom] ?? {};
  if (!article.contenance) {
    return `
      <div class="ligne-inv">
        <label class="ligne-inv-nom" for="inv-${i}">${echapper(article.nom)}</label>
        <div class="champ-montant champ-inv">
          <input id="inv-${i}" data-inv="${i}" inputmode="decimal" autocomplete="off" value="${echapper(s.valeur ?? '')}">
          <span class="suffixe">${nomUnite(article.unite)}</span>
        </div>
      </div>`;
  }
  const cubis = article.unite === 'litre';
  const pleins = cubis ? `Cubis pleins (${FORMAT_NOMBRE.format(article.contenance)} L)` : 'Bouteilles pleines';
  return `
    <div class="ligne-inv">
      <p class="ligne-inv-nom">${echapper(article.nom)}</p>
      <label class="champ champ-inv-plein">${pleins}
        <input id="inv-${i}" data-inv="${i}" inputmode="numeric" autocomplete="off" value="${echapper(s.valeur ?? '')}">
      </label>
      <p class="aide">${cubis ? 'Cubis entamé' : 'Bouteille entamée'} :</p>
      <div class="fractions">
        ${FRACTIONS.map(
          ([v, t]) =>
            `<button class="btn btn-choix btn-fraction" data-action="entame" data-i="${i}" data-v="${v}" aria-pressed="${s.entame === v}">${t}</button>`
        ).join('')}
      </div>
      <p class="aide total-inv" id="total-inv-${i}">${texteQuantite(article)}</p>
    </div>`;
}

// Met à jour le total d'une ligne sans redessiner l'écran (pour garder le clavier et la position).
function majLigneInventaire(i) {
  const article = articlesInventaire()[i];
  const zone = document.getElementById(`total-inv-${i}`);
  if (zone) zone.textContent = texteQuantite(article);
  document.querySelectorAll(`.btn-fraction[data-i="${i}"]`).forEach((b) => {
    b.setAttribute('aria-pressed', String(brouillon.saisies[article.nom]?.entame === Number(b.dataset.v)));
  });
}

/* =====================================================================
   Les écrans
   ===================================================================== */
const ECRANS = {
  accueil() {
    return `
    <main class="page accueil">
      <img src="assets/logo-capellobulles.png" alt="Logo de Capello'Bulles" class="logo">
      <h1>À fond la caisse !</h1>
      <p class="sous-titre">La caisse du bar de Capello'Bulles</p>
      ${
        carte
          ? `<button class="btn btn-principal btn-geant" data-action="ouverture">Ouvrir la caisse</button>
             ${
               articlesInventaire().length
                 ? `<button class="btn btn-secondaire btn-geant" data-action="inventaire">📦 ${brouillonCommence() ? 'Reprendre l’inventaire' : 'Faire l’inventaire'}</button>`
                 : ''
             }
             ${blocSheet()}`
          : blocSansCarte()
      }
      <p class="version" id="version"></p>
    </main>`;
  },

  inventaire() {
    const groupes = CATEGORIES.map((c) => ({
      c,
      articles: articlesInventaire().filter((a) => (ID_CATEGORIES.includes(a.categorie) ? a.categorie : 'autres') === c.id),
    })).filter((g) => g.articles.length);
    return `
    <main class="page">
      ${retour('accueil', 'Retour')}
      <h1>Inventaire</h1>
      <p class="date">📅 ${dateLongue(new Date())}</p>

      <section class="bloc">
        <h2>Qui compte ?</h2>
        <label class="champ">
          <span class="aide">Vos prénoms</span>
          <input id="inv-benevoles" type="text" autocomplete="off" autocapitalize="words"
                 placeholder="Ex. : Elise et Thierry" value="${echapper(brouillon.benevoles)}">
        </label>
      </section>

      <p class="rappel">Compte ce qu'il y a vraiment dans la réserve et au bar. Laisse vide un article que tu ne comptes pas.</p>

      ${groupes
        .map(
          ({ c, articles }) => `
        <section class="bloc">
          <h2>${c.emoji} ${c.nom}</h2>
          ${articles.map(ligneInventaire).join('')}
        </section>`
        )
        .join('')}

      <p class="erreur" id="erreur" role="alert"></p>
      <button class="btn btn-principal btn-geant" data-action="envoyer-inventaire">📤 Envoyer l'inventaire</button>
      <button class="btn btn-lien" data-action="effacer-inventaire">Effacer ce comptage</button>
    </main>`;
  },

  code() {
    return `
    <main class="page">
      ${retour('accueil', 'Retour')}
      <h1>Récupérer la carte</h1>
      <p class="aide">Le code d'accès à 6 chiffres est à récupérer dans le classeur (tiroir central du comptoir). Il est à entrer une fois par téléphone.</p>
      <label class="champ">Code d'accès
        <input id="code-acces" inputmode="numeric" autocomplete="off" maxlength="6" data-focus>
      </label>
      <p class="erreur" id="erreur" role="alert"></p>
      <button class="btn btn-principal btn-geant" id="valider-code" data-action="valider-code">Valider</button>
    </main>`;
  },

  ouverture() {
    const dernierFond = lire(CLES.fond, null);
    const fond = ui.fondSaisi ?? (dernierFond !== null ? versSaisie(dernierFond) : '');
    const titres = [TITRE_DEFAUT, 'Jam Session', 'Autre'];
    return `
    <main class="page">
      ${retour('accueil', 'Retour')}
      <h1>Ouvrir la caisse</h1>
      <p class="date">📅 ${dateLongue(new Date())}</p>

      <section class="bloc">
        <h2>Quel événement ?</h2>
        <div class="pile">
          ${titres
            .map(
              (t) =>
                `<button class="btn btn-choix" aria-pressed="${ui.titre === t}" data-action="titre" data-titre="${t}">${t}</button>`
            )
            .join('')}
        </div>
        ${
          ui.titre === 'Autre'
            ? `<label class="champ">Nom de l'événement
                 <input id="titre-autre" type="text" autocomplete="off" value="${echapper(ui.titreAutre)}" data-focus>
               </label>`
            : ''
        }
      </section>

      <section class="bloc">
        <h2>Bénévoles référents</h2>
        <label class="champ">
          <span class="aide">Vos prénoms</span>
          <input id="benevoles" type="text" autocomplete="off" autocapitalize="words"
                 placeholder="Ex. : Elise et Thierry" value="${echapper(ui.benevoles)}">
        </label>
      </section>

      <section class="bloc">
        <h2>Fond de caisse</h2>
        <p class="aide">Compte l'argent déjà dans la caisse avant de commencer.</p>
        <label class="champ-montant">
          <span class="visuellement-cache">Fond de caisse en euros</span>
          <input id="fond" inputmode="decimal" autocomplete="off" placeholder="0,00" value="${echapper(fond)}">
          <span class="suffixe">€</span>
        </label>
      </section>

      <p class="erreur" id="erreur" role="alert"></p>
      <button class="btn btn-principal btn-geant" data-action="ouvrir">Ouvrir la caisse</button>
    </main>`;
  },

  categories() {
    const categories = CATEGORIES.filter((c) => produitsDe(c.id).length > 0);
    return `
    ${entete()}${bandeauCasse()}
    <main class="page">
      ${ui.mode === 'casse' ? '<h1 class="titre-ecran">Qu’est-ce qui est cassé ?</h1>' : ''}
      <div class="grille-categories">
        ${categories
          .map(
            (c) => `
          <button class="tuile tuile-${c.id}" data-action="categorie" data-id="${c.id}">
            <span class="tuile-emoji" aria-hidden="true">${c.emoji}</span>
            <span class="tuile-nom">${c.nom}</span>
          </button>`
          )
          .join('')}
      </div>
    </main>
    ${barrePanier()}`;
  },

  produits() {
    const categorie = CATEGORIES.find((c) => c.id === ui.categorie);
    return `
    ${entete()}${bandeauCasse()}
    <main class="page">
      ${retour('categories', 'Catégories')}
      <h1 class="titre-ecran">${categorie.emoji} ${categorie.nom}</h1>
      <ul class="liste-produits">
        ${produitsDe(categorie.id)
          .map((p) => {
            const q = qteDansPanier(p.id);
            return `
          <li class="ligne-produit">
            <button class="btn-produit ${q ? 'actif' : ''}" data-action="ajouter" data-id="${p.id}">
              <span class="nom">${p.nom}</span>
              <span class="prix">${p.libre ? 'Montant libre' : euros(p.prix)}</span>
              ${q ? `<span class="badge">× ${q}</span>` : ''}
            </button>
            ${
              q && !p.libre
                ? `<button class="btn-moins" data-action="retirer" data-id="${p.id}" aria-label="Enlever un ${p.nom}">−</button>`
                : ''
            }
          </li>`;
          })
          .join('')}
      </ul>
    </main>
    ${barrePanier()}`;
  },

  montant() {
    const p = listeProduits().find((x) => x.id === ui.produitLibre);
    return `
    ${entete()}
    <main class="page">
      ${retour('retour-montant', 'Retour')}
      <h1 class="titre-ecran">${p.nom}</h1>
      ${
        p.id === 'adhesion'
          ? `<p class="rappel">💳 Seulement pour une adhésion payée <strong>par carte</strong>, avec les consommations.<br>
               🐷 En espèces, l'adhérent met l'argent dans la <strong>tirelire cochon</strong>.</p>`
          : ''
      }
      <p class="aide">Indique le montant :</p>
      <label class="champ-montant">
        <span class="visuellement-cache">Montant en euros</span>
        <input id="montant" inputmode="decimal" autocomplete="off" placeholder="0,00" data-focus>
        <span class="suffixe">€</span>
      </label>
      <p class="erreur" id="erreur" role="alert"></p>
      <button class="btn btn-principal btn-geant" data-action="ajouter-montant">Ajouter au panier</button>
    </main>`;
  },

  panier() {
    const casse = ui.mode === 'casse';
    if (!ui.panier.length) {
      return `
      ${entete()}${bandeauCasse()}
      <main class="page">
        <h1 class="titre-ecran">Le panier est vide</h1>
        <button class="btn btn-principal btn-geant" data-action="categories">Choisir des produits</button>
      </main>`;
    }
    return `
    ${entete()}${bandeauCasse()}
    <main class="page">
      ${retour('categories', casse ? 'Ajouter des produits' : 'Continuer la vente')}
      <h1 class="titre-ecran">${casse ? 'Casse à enregistrer' : 'Panier'}</h1>
      <ul class="liste-panier">
        ${ui.panier
          .map(
            (l) => `
          <li class="ligne-panier">
            <div class="lp-info">
              <span class="nom">${echapper(l.nom)}</span>
              <span class="lp-prix">${euros(l.prix * l.qte)}</span>
            </div>
            <div class="compteur">
              <button class="btn-pas" data-action="moins" data-cle="${l.cle}" aria-label="Enlever un ${echapper(l.nom)}">−</button>
              <span class="qte">${l.qte}</span>
              <button class="btn-pas" data-action="plus" data-cle="${l.cle}" aria-label="Ajouter un ${echapper(l.nom)}" ${l.libre ? 'disabled' : ''}>+</button>
            </div>
          </li>`
          )
          .join('')}
      </ul>
      <p class="total total-panier">Total <strong>${euros(totalPanier())}</strong></p>
      ${
        casse
          ? `<button class="btn btn-danger btn-geant" data-action="valider-casse">💥 Enregistrer la casse</button>`
          : `<h2>Comment le client paie ?</h2>
             <div class="pile">
               <button class="btn btn-paiement btn-especes" data-action="especes">💶 Espèces</button>
               <button class="btn btn-paiement btn-cb" data-action="cb">💳 Carte bancaire</button>
               <button class="btn btn-paiement btn-offert" data-action="offert">🎁 Offert</button>
             </div>`
      }
      <button class="btn btn-lien" data-action="vider">Vider le panier</button>
    </main>`;
  },

  especes() {
    const total = totalPanier();
    const billets = [500, 1000, 2000, 5000].filter((b) => b > total);
    return `
    ${entete()}
    <main class="page">
      ${retour('panier', 'Retour au panier')}
      <h1 class="titre-ecran">💶 Paiement en espèces</h1>
      <p class="total">À payer <strong>${euros(total)}</strong></p>
      <h2>Le client donne :</h2>
      <div class="raccourcis">
        <button class="btn btn-raccourci" data-action="recu" data-montant="${total}">Compte juste</button>
        ${billets.map((b) => `<button class="btn btn-raccourci" data-action="recu" data-montant="${b}">${b / 100} €</button>`).join('')}
      </div>
      <label class="champ-montant">
        <span class="visuellement-cache">Montant donné par le client, en euros</span>
        <input id="recu" inputmode="decimal" autocomplete="off" placeholder="Autre montant">
        <span class="suffixe">€</span>
      </label>
      <div id="rendu" class="rendu" aria-live="polite"></div>
      <button id="valider-especes" class="btn btn-principal btn-geant" data-action="valider-especes" disabled>✓ Valider la vente</button>
    </main>`;
  },

  cb() {
    const total = euros(totalPanier());
    return `
    ${entete()}
    <main class="page">
      ${retour('panier', 'Retour au panier')}
      <h1 class="titre-ecran">💳 Paiement par carte</h1>
      <p class="total">Montant <strong>${total}</strong></p>
      <ol class="etapes">
        <li>Ouvre l'appli de paiement (TPE).</li>
        <li>Tape <strong>${total}</strong>.</li>
        <li>Le client pose sa carte.</li>
        <li>Quand c'est accepté, reviens ici.</li>
      </ol>
      <button class="btn btn-principal btn-geant" data-action="valider-cb">✓ Le paiement est accepté</button>
      <button class="btn btn-secondaire btn-bloc" data-action="panier">✗ Refusé : revenir au panier</button>
    </main>`;
  },

  confirmation() {
    const op = ui.derniereOperation;
    const titre =
      op.type === 'casse' ? 'Casse enregistrée' : op.paiement === 'offert' ? 'Offert enregistré' : 'Vente enregistrée';
    const rendu =
      op.paiement === 'especes'
        ? op.rendu > 0
          ? `<p class="rendu-geant">À rendre<strong>${euros(op.rendu)}</strong></p>`
          : `<p class="rendu-geant">Pas de monnaie à rendre</p>`
        : '';
    return `
    <main class="page confirmation">
      <div class="coche" aria-hidden="true">✓</div>
      <h1>${titre}</h1>
      ${rendu}
      <button class="btn btn-principal btn-geant" data-action="categories">Nouvelle vente</button>
    </main>`;
  },

  menu() {
    return `
    ${entete()}
    <main class="page">
      ${retour('categories', 'Retour aux ventes')}
      <h1 class="titre-ecran">Menu</h1>
      <div class="pile">
        <button class="btn btn-secondaire btn-geant" data-action="mode-casse">💥 Signaler une casse</button>
        <button class="btn btn-secondaire btn-geant" data-action="historique">↩️ Annuler une opération</button>
        <button class="btn btn-principal btn-geant" data-action="fermeture">🔒 Fermer la caisse</button>
      </div>
      <p class="aide">Caisse ouverte à ${heure(evenement.ouverture)} par ${echapper(evenement.benevoles ?? "")}, fond de caisse : ${euros(evenement.fond)}.</p>
    </main>`;
  },

  historique() {
    const ops = operationsActives().slice(-15).reverse();
    const libelle = (o) =>
      o.type === 'casse' ? '💥 Casse' : { especes: '💶 Espèces', cb: '💳 CB', offert: '🎁 Offert' }[o.paiement];
    return `
    ${entete()}
    <main class="page">
      ${retour('menu', 'Menu')}
      <h1 class="titre-ecran">Annuler une opération</h1>
      ${ui.message ? `<p class="message-ok" role="status">${ui.message}</p>` : ''}
      ${
        ops.length
          ? `<p class="aide">Les plus récentes en haut.</p>
             <ul class="liste-operations">
               ${ops
                 .map(
                   (o) => `
                 <li class="operation">
                   <div>
                     <strong>${heure(o.date)} · ${libelle(o)}${o.type === 'casse' ? '' : ` · ${euros(o.total)}`}</strong>
                     <span class="op-detail">${o.lignes.map((l) => `${l.qte} × ${echapper(l.nom)}`).join(', ')}</span>
                   </div>
                   <button class="btn btn-danger-contour" data-action="annuler-op" data-id="${o.id}">Annuler</button>
                 </li>`
                 )
                 .join('')}
             </ul>`
          : '<p class="aide">Aucune opération pour le moment.</p>'
      }
    </main>`;
  },

  fermeture() {
    const b = bilan();
    const champ = (id, libelle) => `
        <label class="champ-montant">
          <span class="visuellement-cache">${libelle}, en euros</span>
          <input id="${id}" inputmode="decimal" autocomplete="off" placeholder="0,00">
          <span class="suffixe">€</span>
        </label>`;
    return `
    ${entete()}
    <main class="page">
      ${retour('menu', 'Menu')}
      <h1 class="titre-ecran">Fermer la caisse</h1>

      <section class="carte">
        <h2>💶 Caisse</h2>
        <dl class="calcul">
          <div><dt>Fond de caisse</dt><dd>${euros(evenement.fond)}</dd></div>
          <div><dt>+ Ventes en espèces</dt><dd>${euros(b.especes)}</dd></div>
          <div class="somme"><dt>= Doit être dans la caisse</dt><dd>${euros(b.especesAttendues)}</dd></div>
        </dl>
        <p class="aide">Compte l'argent de la caisse (sans les tirelires) :</p>
        ${champ('compte-especes', 'Espèces comptées dans la caisse')}
        <p id="ecart-especes" class="ecart" aria-live="polite"></p>
      </section>

      <section class="carte">
        <h2>🐷 Tirelires</h2>
        <p class="aide">Compte chaque tirelire (0 si elle est vide) :</p>
        <p class="sous-champ">🐷 Cochon : adhésions en espèces</p>
        ${champ('tirelire-cochon', 'Tirelire cochon')}
        <p class="sous-champ">🐱 Chat : café libre-service</p>
        ${champ('tirelire-chat', 'Tirelire chat')}
      </section>

      <section class="carte">
        <h2>💳 Carte bancaire</h2>
        <dl class="calcul">
          <div><dt>Ventes CB</dt><dd>${euros(b.cb)}</dd></div>
        </dl>
        <p class="aide">Total affiché sur Monetico :</p>
        ${champ('compte-cb', 'Total Monetico')}
        <p id="ecart-cb" class="ecart" aria-live="polite"></p>
      </section>

      <section class="carte">
        <h2>ℹ️ Pour information</h2>
        <dl class="calcul">
          <div><dt>Nombre de ventes</dt><dd>${b.nbVentes}</dd></div>
          <div><dt>Offerts</dt><dd>${b.nbOfferts} art. (${euros(b.offert)})</dd></div>
          <div><dt>Casse</dt><dd>${b.nbCasse} art.</dd></div>
        </dl>
      </section>

      <p class="erreur" id="erreur" role="alert"></p>
      <button class="btn btn-principal btn-geant" data-action="cloturer">🔒 Fermer la caisse</button>
    </main>`;
  },

  resume() {
    const c = ui.resume.cloture;
    const ligneEcart = (ecart) =>
      ecart === null ? 'non vérifié' : ecart === 0 ? '✓ juste' : ecart > 0 ? `${euros(ecart)} en trop` : `il manque ${euros(-ecart)}`;
    return `
    <main class="page confirmation">
      <div class="coche" aria-hidden="true">🔒</div>
      <h1>Caisse fermée</h1>
      <section class="carte">
        <dl class="calcul">
          <div><dt>Caisse (espèces)</dt><dd>${ligneEcart(c.ecartEspeces)}</dd></div>
          <div><dt>Carte bancaire</dt><dd>${ligneEcart(c.ecartCb)}</dd></div>
        </dl>
      </section>
      ${ui.etatSheet ? `<p class="aide" role="status">${echapper(ui.etatSheet)}</p>` : ''}
      <p class="aide">Merci ! Pense à ranger la caisse.</p>
      <button class="btn btn-principal btn-geant" data-action="accueil">Terminé</button>
    </main>`;
  },
};

/* =====================================================================
   Les actions (ce qui se passe quand on appuie sur un bouton)
   ===================================================================== */
function erreur(texte) {
  const zone = document.getElementById('erreur');
  if (zone) zone.textContent = texte;
}

function texteEcart(ecart) {
  if (ecart === 0) return { texte: '✓ C’est juste', classe: 'ok' };
  if (ecart > 0) return { texte: `${euros(ecart)} en trop`, classe: 'attention' };
  return { texte: `Il manque ${euros(-ecart)}`, classe: 'attention' };
}

function majRendu() {
  const total = totalPanier();
  const recu = versCentimes(document.getElementById('recu').value);
  const zone = document.getElementById('rendu');
  const bouton = document.getElementById('valider-especes');
  if (recu === null) {
    zone.innerHTML = '';
    bouton.disabled = true;
  } else if (recu < total) {
    zone.innerHTML = `<span class="attention">Il manque ${euros(total - recu)}</span>`;
    bouton.disabled = true;
  } else {
    zone.innerHTML = `À rendre <strong>${euros(recu - total)}</strong>`;
    bouton.disabled = false;
  }
}

function majEcart(champId, zoneId, attendu) {
  const compte = versCentimes(document.getElementById(champId).value);
  const zone = document.getElementById(zoneId);
  if (compte === null) {
    zone.textContent = '';
    zone.className = 'ecart';
    return;
  }
  const { texte, classe } = texteEcart(compte - attendu);
  zone.textContent = texte;
  zone.className = `ecart ${classe}`;
}

const ACTIONS = {
  accueil: () => aller('accueil', { etatSheet: '' }),
  code: () => aller('code'),

  async 'valider-code'() {
    const code = document.getElementById('code-acces').value.trim();
    if (!/^\d{6}$/.test(code)) return erreur('Le code a 6 chiffres.');
    const bouton = document.getElementById('valider-code');
    bouton.disabled = true;
    bouton.textContent = 'Vérification…';
    try {
      const message = await majCarte(code);
      ecrire(CLES.code, code); // on ne garde le code qu'une fois vérifié par le Sheet
      aller('accueil', { etatSheet: message });
      const envoi = await lancerEnvois(); // un inventaire attendait peut-être ce code
      if (envoi && ui.ecran === 'accueil') aller('accueil', { etatSheet: envoi });
    } catch (err) {
      bouton.disabled = false;
      bouton.textContent = 'Valider';
      erreur(messageErreurSheet(err));
    }
  },

  inventaire() {
    if (!brouillon) {
      brouillon = { benevoles: '', saisies: {} };
      sauverBrouillon();
    }
    aller('inventaire');
  },

  entame(d) {
    const article = articlesInventaire()[Number(d.i)];
    const saisie = (brouillon.saisies[article.nom] ??= {});
    const v = Number(d.v);
    saisie.entame = saisie.entame === v ? null : v; // un 2e appui sur le même bouton l'enlève
    sauverBrouillon();
    majLigneInventaire(Number(d.i));
  },

  'effacer-inventaire'() {
    if (!confirm('Effacer tout ce comptage ? Rien ne sera envoyé au Sheet.')) return;
    brouillon = null;
    localStorage.removeItem(CLES.inventaire);
    aller('accueil', { etatSheet: '' });
  },

  async 'envoyer-inventaire'() {
    const benevoles = brouillon.benevoles.trim();
    if (!benevoles) return erreur('Indique le prénom des bénévoles qui comptent (en haut de l’écran).');
    const lignes = [];
    for (const article of articlesInventaire()) {
      const q = quantiteComptee(article);
      if (Number.isNaN(q)) return erreur(`Nombre à corriger pour « ${article.nom} ».`);
      if (q !== null) lignes.push({ article: article.nom, quantite: Math.round(q * 1000) / 1000 });
    }
    if (lignes.length === 0) return erreur('Aucun article compté.');
    const total = articlesInventaire().length;
    const question =
      lignes.length < total
        ? `Envoyer l'inventaire ? ${lignes.length} article(s) compté(s) sur ${total}. Les articles laissés vides ne sont pas modifiés dans le stock.`
        : `Envoyer l'inventaire des ${total} articles ?`;
    if (!confirm(question)) return;
    // On range l'inventaire dans la file AVANT d'effacer le brouillon : rien ne peut se perdre entre les deux.
    ajouterEnvoi('inventaire', { id: nouvelId(), date: new Date().toISOString(), benevoles, lignes });
    brouillon = null;
    localStorage.removeItem(CLES.inventaire);
    aller('accueil', { etatSheet: 'Envoi en cours…' });
    const message = await lancerEnvois();
    if (ui.ecran === 'accueil') aller('accueil', { etatSheet: message });
  },

  async envoyer() {
    aller('accueil', { etatSheet: 'Envoi en cours…' });
    const message = await lancerEnvois();
    if (ui.ecran === 'accueil') aller('accueil', { etatSheet: message });
  },

  'maj-carte'() {
    ui.etatSheet = 'Mise à jour en cours…';
    render();
    rafraichirCarte(true);
  },

  ouverture: () => (carte ? aller('ouverture', { titre: TITRE_DEFAUT, titreAutre: '', benevoles: '', fondSaisi: null }) : aller('accueil')),
  titre: (d) => aller('ouverture', { titre: d.titre }),

  ouvrir() {
    if (!carte) return aller('accueil'); // sécurité : jamais de caisse sans la carte du Sheet
    const titre = ui.titre === 'Autre' ? ui.titreAutre.trim() : ui.titre;
    if (!titre) return erreur("Indique le nom de l'événement.");
    const benevoles = ui.benevoles.trim();
    if (!benevoles) return erreur('Indique le prénom des bénévoles référents.');
    const fond = versCentimes(document.getElementById('fond').value);
    if (fond === null) return erreur('Indique le fond de caisse (0 si la caisse est vide).');
    evenement = { id: nouvelId(), titre, benevoles, ouverture: new Date().toISOString(), fond, operations: [] };
    sauverEvenement();
    ecrire(CLES.fond, fond);
    ui.panier = [];
    ui.mode = 'vente';
    sauverPanier();
    aller('categories');
  },

  categories: () => aller('categories'),

  categorie(d) {
    const produits = produitsDe(d.id);
    // Une catégorie qui ne contient qu'un montant libre (Adhésions) ouvre directement la saisie du montant.
    if (produits.length === 1 && produits[0].libre) return aller('montant', { categorie: d.id, produitLibre: produits[0].id });
    aller('produits', { categorie: d.id });
  },

  ajouter(d) {
    const p = listeProduits().find((x) => x.id === d.id);
    if (p.libre) return aller('montant', { produitLibre: p.id });
    const ligne = ui.panier.find((l) => l.cle === p.id);
    if (ligne) ligne.qte++;
    else ui.panier.push({ cle: p.id, produitId: p.id, nom: p.nom, prix: p.prix, qte: 1 });
    sauverPanier();
    render();
    // Petit flash vert pour confirmer l'appui.
    document.querySelector(`.btn-produit[data-id="${p.id}"]`)?.classList.add('flash');
  },

  retirer(d) {
    const ligne = ui.panier.find((l) => l.cle === d.id);
    if (!ligne) return;
    ligne.qte--;
    if (ligne.qte <= 0) ui.panier = ui.panier.filter((l) => l !== ligne);
    sauverPanier();
    render();
  },

  'retour-montant'() {
    const produits = produitsDe(ui.categorie);
    aller(produits.length === 1 ? 'categories' : 'produits');
  },

  'ajouter-montant'() {
    const p = listeProduits().find((x) => x.id === ui.produitLibre);
    const montant = versCentimes(document.getElementById('montant').value);
    if (!montant) return erreur('Indique un montant (par exemple 2 ou 2,50).');
    ui.panier.push({ cle: nouvelId(), produitId: p.id, nom: p.nom, prix: montant, qte: 1, libre: true });
    sauverPanier();
    aller('categories');
  },

  panier: () => aller('panier'),
  plus(d) {
    const ligne = ui.panier.find((l) => l.cle === d.cle);
    if (ligne && !ligne.libre) ligne.qte++;
    sauverPanier();
    render();
  },
  moins(d) {
    ACTIONS.retirer({ id: d.cle });
  },
  vider() {
    if (!confirm('Vider le panier ?')) return;
    ui.panier = [];
    sauverPanier();
    aller('categories');
  },

  especes() {
    if (contientAdhesion()) return alert("Les adhésions en espèces vont dans la tirelire cochon.\nRetire l'adhésion du panier, puis encaisse le reste.");
    aller('especes');
  },
  recu(d) {
    document.getElementById('recu').value = versSaisie(Number(d.montant));
    majRendu();
  },
  'valider-especes'() {
    const recu = versCentimes(document.getElementById('recu').value);
    const total = totalPanier();
    if (recu === null || recu < total) return;
    enregistrer('vente', 'especes', { recu, rendu: recu - total });
  },
  cb: () => aller('cb'),
  'valider-cb': () => enregistrer('vente', 'cb'),
  offert() {
    if (contientAdhesion()) return alert("Une adhésion ne peut pas être offerte. Retire-la du panier.");
    if (!confirm(`Offrir ces produits (valeur ${euros(totalPanier())}) ?`)) return;
    enregistrer('vente', 'offert');
  },

  menu: () => aller('menu'),
  'mode-casse'() {
    if (ui.panier.length && !confirm('Le panier en cours va être vidé. Continuer ?')) return;
    ui.panier = [];
    ui.mode = 'casse';
    sauverPanier();
    aller('categories');
  },
  'quitter-casse'() {
    if (ui.panier.length && !confirm('Abandonner la casse en cours ?')) return;
    ui.panier = [];
    ui.mode = 'vente';
    sauverPanier();
    aller('categories');
  },
  'valider-casse': () => enregistrer('casse', null),

  historique: () => aller('historique', { message: '' }),
  'annuler-op'(d) {
    if (!confirm('Annuler cette opération ? Elle ne comptera plus dans la caisse ni dans le stock.')) return;
    evenement.operations.push({ id: nouvelId(), date: new Date().toISOString(), type: 'annulation', refId: d.id });
    sauverEvenement();
    aller('historique', { message: '✓ Opération annulée' });
  },

  fermeture: () => aller('fermeture'),
  async cloturer() {
    const b = bilan();
    const saisies = lireSaisiesFermeture();
    if (saisies.especesComptees === null) return erreur("Compte la caisse et indique le montant d'espèces.");
    if (saisies.cochon === null || saisies.chat === null) return erreur('Compte les deux tirelires (0 si elles sont vides).');
    if (ui.panier.length && !confirm('Il reste un panier non encaissé. Il sera perdu. Continuer ?')) return;
    if (!confirm('Fermer la caisse ? Tu ne pourras plus ajouter de ventes à cet événement.')) return;
    evenement.cloture = {
      date: new Date().toISOString(),
      ...b,
      ...saisies,
      ecartEspeces: saisies.especesComptees - b.especesAttendues,
      ecartCb: saisies.monetico === null ? null : saisies.monetico - b.cb,
      compta: calculsCompta(b, saisies),
    };
    const archives = lire(CLES.archives, []);
    archives.push(evenement);
    ecrire(CLES.archives, archives);
    // Pour le Sheet : seulement les opérations qui comptent (ni les annulations, ni les opérations annulées).
    const { operations, ...infos } = evenement;
    ajouterEnvoi('evenement', { ...infos, operations: operationsActives() });
    ui.resume = evenement;
    evenement = null;
    localStorage.removeItem(CLES.evenement);
    ui.panier = [];
    ui.mode = 'vente';
    sauverPanier();
    aller('resume', { etatSheet: 'Envoi au Sheet en cours…' });
    const message = await lancerEnvois();
    if (ui.ecran === 'resume') aller('resume', { etatSheet: message });
  },
};

/* =====================================================================
   Affichage
   ===================================================================== */
const app = document.getElementById('app');
const ECRANS_SANS_EVENEMENT = ['accueil', 'ouverture', 'resume', 'code', 'inventaire'];

function aller(ecran, changements = {}) {
  Object.assign(ui, changements, { ecran });
  render();
  window.scrollTo(0, 0);
}

function render() {
  if (!evenement && !ECRANS_SANS_EVENEMENT.includes(ui.ecran)) ui.ecran = 'accueil';
  app.innerHTML = ECRANS[ui.ecran]();
  app.querySelector('[data-focus]')?.focus();
  if (ui.ecran === 'accueil') afficherVersion();
}

// Un seul écouteur pour tous les boutons (on appelle ça la "délégation d'événements").
document.addEventListener('click', (e) => {
  const bouton = e.target.closest('[data-action]');
  if (!bouton || bouton.disabled) return;
  ACTIONS[bouton.dataset.action]?.(bouton.dataset);
});

// Mise à jour en direct pendant la saisie (sans redessiner l'écran, pour garder le clavier ouvert).
document.addEventListener('input', (e) => {
  const id = e.target.id;
  if (id === 'fond') ui.fondSaisi = e.target.value;
  else if (id === 'titre-autre') ui.titreAutre = e.target.value;
  else if (id === 'benevoles') ui.benevoles = e.target.value;
  else if (id === 'recu') majRendu();
  else if (id === 'inv-benevoles') {
    brouillon.benevoles = e.target.value;
    sauverBrouillon();
  } else if (e.target.dataset.inv !== undefined) {
    const i = Number(e.target.dataset.inv);
    const article = articlesInventaire()[i];
    (brouillon.saisies[article.nom] ??= {}).valeur = e.target.value;
    sauverBrouillon();
    majLigneInventaire(i);
  }
  if (['compte-especes', 'compte-cb', 'tirelire-cochon', 'tirelire-chat'].includes(id)) {
    const b = bilan();
    majEcart('compte-especes', 'ecart-especes', b.especesAttendues);
    majEcart('compte-cb', 'ecart-cb', b.cb);
  }
});

// Recharge la carte depuis le Sheet. Seulement quand la caisse est fermée :
// les prix ne doivent pas changer au milieu d'un événement.
async function rafraichirCarte(afficherErreur) {
  const code = lire(CLES.code, null);
  if (!code || evenement) return;
  try {
    ui.etatSheet = await majCarte(code);
  } catch (err) {
    if (err.message === 'Code d’accès incorrect') localStorage.removeItem(CLES.code); // le code a changé : on le redemande
    if (afficherErreur || err.message === 'Code d’accès incorrect') ui.etatSheet = messageErreurSheet(err);
  }
  if (ui.ecran === 'accueil') render();
}

// Envoie ce qui attend dans la file, sans message s'il n'y a toujours pas de réseau.
async function envoisAuDemarrage() {
  const message = await lancerEnvois();
  if (message && !message.startsWith('⏳')) ui.etatSheet = message;
  if (['accueil', 'resume'].includes(ui.ecran)) render();
}

render();
rafraichirCarte(false); // au démarrage, sans message s'il n'y a pas de réseau
envoisAuDemarrage();
window.addEventListener('online', envoisAuDemarrage); // le réseau revient : on retente

// Active le mode hors ligne (le service worker ne fonctionne qu'en HTTPS ou sur localhost).
if ('serviceWorker' in navigator) {
  // Quand une nouvelle version vient de s'installer, on recharge la page pour l'afficher tout de suite.
  // Pas pendant une caisse ouverte : la nouvelle version sera prise au prochain lancement.
  const dejaUneVersion = Boolean(navigator.serviceWorker.controller); // faux à la toute première visite
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (dejaUneVersion && !evenement) location.reload();
  });
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

// Numéro de version en bas de l'accueil : c'est le nom du cache du service worker (ex. "afc-v16").
// Pratique pour vérifier qu'un téléphone a bien la dernière version.
async function afficherVersion() {
  const zone = document.getElementById('version');
  if (!zone || !('caches' in window)) return;
  const noms = (await caches.keys()).filter((n) => n.startsWith('afc-'));
  zone.textContent = noms.length ? `Version ${Math.max(...noms.map((n) => Number(n.replace('afc-v', ''))))}` : '';
}
