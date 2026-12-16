// Données FICTIVES pour la V1a (test de l'appli).
// En V1b, elles viendront de l'onglet "Produits" du Google Sheet.
//
// Les prix sont en CENTIMES (350 = 3,50 €) : en JavaScript, 0.1 + 0.2 donne 0.30000000000000004.
// Avec des nombres entiers, les additions d'argent tombent toujours juste.
// "ordre" fixe la place du produit dans sa catégorie (1 = en haut) : les plus vendus en premier.
// "libre: true" = pas de prix fixe, on saisit un montant (et pas de suivi de stock).

// L'ordre ci-dessous est l'ordre d'affichage des tuiles (2 par ligne, de gauche à droite).
const CATEGORIES = [
  { id: 'bieres', nom: 'Bières', emoji: '🍺' },
  { id: 'vins', nom: 'Vins', emoji: '🍷' },
  { id: 'softs', nom: 'Softs', emoji: '🥤' },
  { id: 'chaudes', nom: 'Boissons chaudes', emoji: '☕' },
  { id: 'sale', nom: 'Snack salé', emoji: '🥨' },
  { id: 'sucre', nom: 'Snack sucré', emoji: '🍰' },
  { id: 'adhesions', nom: 'Adhésions', emoji: '🎟️' },
  { id: 'autres', nom: 'Autres', emoji: '➕' },
];

const PRODUITS = [
  { id: 'adhesion', categorie: 'adhesions', nom: 'Adhésion', libre: true, ordre: 1 },

  { id: 'biere-blonde', categorie: 'bieres', nom: 'Blonde pression', prix: 300, ordre: 1 },
  { id: 'biere-ambree', categorie: 'bieres', nom: 'Ambrée', prix: 350, ordre: 2 },
  { id: 'biere-ipa', categorie: 'bieres', nom: 'IPA bouteille', prix: 400, ordre: 3 },
  { id: 'biere-sans', categorie: 'bieres', nom: 'Bière sans alcool', prix: 300, ordre: 4 },

  { id: 'vin-rouge', categorie: 'vins', nom: 'Verre de rouge', prix: 300, ordre: 1 },
  { id: 'vin-blanc', categorie: 'vins', nom: 'Verre de blanc', prix: 300, ordre: 2 },
  { id: 'vin-rose', categorie: 'vins', nom: 'Verre de rosé', prix: 300, ordre: 3 },
  { id: 'vin-bouteille', categorie: 'vins', nom: 'Bouteille de vin', prix: 1500, ordre: 4 },

  { id: 'sirop', categorie: 'softs', nom: "Sirop à l'eau", prix: 100, ordre: 1 },
  { id: 'jus-pomme', categorie: 'softs', nom: 'Jus de pomme', prix: 200, ordre: 2 },
  { id: 'limonade', categorie: 'softs', nom: 'Limonade', prix: 200, ordre: 3 },
  { id: 'cola', categorie: 'softs', nom: 'Cola', prix: 200, ordre: 4 },

  { id: 'cafe', categorie: 'chaudes', nom: 'Café', prix: 100, ordre: 1 },
  { id: 'the', categorie: 'chaudes', nom: 'Thé', prix: 100, ordre: 2 },
  { id: 'chocolat', categorie: 'chaudes', nom: 'Chocolat chaud', prix: 150, ordre: 3 },
  { id: 'infusion', categorie: 'chaudes', nom: 'Infusion', prix: 100, ordre: 4 },

  { id: 'chips', categorie: 'sale', nom: 'Chips', prix: 150, ordre: 1 },
  { id: 'cacahuetes', categorie: 'sale', nom: 'Cacahuètes', prix: 150, ordre: 2 },
  { id: 'assiette', categorie: 'sale', nom: 'Assiette apéro', prix: 500, ordre: 3 },

  { id: 'gateau', categorie: 'sucre', nom: 'Gâteau maison', prix: 200, ordre: 1 },
  { id: 'crepe', categorie: 'sucre', nom: 'Crêpe', prix: 200, ordre: 2 },
  { id: 'barre', categorie: 'sucre', nom: 'Barre chocolatée', prix: 150, ordre: 3 },

  { id: 'ecocup', categorie: 'autres', nom: 'Écocup', prix: 100, ordre: 1 },
  { id: 'divers', categorie: 'autres', nom: 'Divers', libre: true, ordre: 2 },
];
