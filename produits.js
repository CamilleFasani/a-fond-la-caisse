// La carte du bar, avec les intitulés et les tarifs du journal de ventes (onglet du 04/12/2026).
// En V1b, ces données viendront de l'onglet "Produits" du Google Sheet ; ce fichier servira de liste de départ.
//
// Les prix sont en CENTIMES (350 = 3,50 €) : en JavaScript, 0.1 + 0.2 donne 0.30000000000000004.
// Avec des nombres entiers, les additions d'argent tombent toujours juste.
// "ordre" fixe la place du produit dans sa catégorie (1 = en haut). Il suit les quantités vendues
// sur les 19 soirées du journal (septembre à décembre 2026), les plus vendus en premier.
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

  // Bières (bouteilles)
  { id: 'th-blonde-33', categorie: 'bieres', nom: 'TETE HAUTE BLONDE 33 CL', prix: 300, ordre: 1 },
  { id: 'th-ipa-33', categorie: 'bieres', nom: 'TETE HAUTE IPA 33 CL', prix: 350, ordre: 2 },
  { id: 'ecl-blonde', categorie: 'bieres', nom: 'L ECLUSIERE BLONDE jaune', prix: 300, ordre: 3 },
  { id: 'ecl-ipa', categorie: 'bieres', nom: 'L ECLUSIERE IPA rose', prix: 350, ordre: 4 },
  { id: 'th-ipa-75', categorie: 'bieres', nom: 'TETE HAUTE IPA 75 CL', prix: 750, ordre: 5 },
  { id: 'th-blonde-75', categorie: 'bieres', nom: 'TETE HAUTE BLONDE 75 CL', prix: 700, ordre: 6 },
  { id: 'ecl-fumee', categorie: 'bieres', nom: 'L ECLUSIERE FUMEE blanc', prix: 350, ordre: 7 },
  { id: 'ecl-noel', categorie: 'bieres', nom: 'L ECLUSIERE DE NOEL', prix: 350, ordre: 8 },
  { id: 'ecl-brune', categorie: 'bieres', nom: 'L ECLUSIERE BRUNE', prix: 350, ordre: 9 },

  // Vins (cubis de 3 L ; rosé en cubis de 5 L)
  { id: 'vin-blanc-verre', categorie: 'vins', nom: 'VIN BLANC verre', prix: 250, ordre: 1 },
  { id: 'vin-rouge-verre', categorie: 'vins', nom: 'VIN ROUGE verre', prix: 250, ordre: 2 },
  { id: 'vin-blanc-pichet', categorie: 'vins', nom: 'VIN BLANC Pichet', prix: 600, ordre: 3 },
  { id: 'vin-rose-verre', categorie: 'vins', nom: 'VIN ROSE verre', prix: 250, ordre: 4 },
  { id: 'vin-rouge-pichet', categorie: 'vins', nom: 'VIN ROUGE Pichet', prix: 600, ordre: 5 },

  // Softs
  { id: 'limonade', categorie: 'softs', nom: 'LIMONADE', prix: 250, ordre: 1 },
  { id: 'jus-pomme', categorie: 'softs', nom: 'JUS DE POMME (verre)', prix: 200, ordre: 2 },
  { id: 'coca-meuh', categorie: 'softs', nom: 'COCA MEUH', prix: 250, ordre: 3 },
  { id: 'ginger-beer', categorie: 'softs', nom: 'TETE HAUTE Ginger Beer', prix: 250, ordre: 4 },
  { id: 'sirop', categorie: 'softs', nom: 'Sirops (verre 25 cl)', prix: 100, ordre: 5 },
  { id: 'th-sans-alcool', categorie: 'softs', nom: 'TETE HAUTE BIERE SANS ALC', prix: 350, ordre: 6 },

  // Boissons chaudes (pas de suivi de stock pour l'instant)
  { id: 'cafe', categorie: 'chaudes', nom: 'Café', prix: 100, ordre: 1 },
  { id: 'the', categorie: 'chaudes', nom: 'Thé', prix: 100, ordre: 2 },
  { id: 'tisane', categorie: 'chaudes', nom: 'Tisane', prix: 100, ordre: 3 },
  { id: 'the-theiere', categorie: 'chaudes', nom: 'Thé (théière)', prix: 200, ordre: 4 },
  { id: 'tisane-theiere', categorie: 'chaudes', nom: 'Tisane (théière)', prix: 200, ordre: 5 },

  // Snack salé
  { id: 'chips', categorie: 'sale', nom: 'CHIPS', prix: 300, ordre: 1 },
  { id: 'tortillas', categorie: 'sale', nom: 'TORTILLAS', prix: 300, ordre: 2 },
  { id: 'baguettes-jambon', categorie: 'sale', nom: 'Baguettes Apéro Jambon', prix: 600, ordre: 3 },
  { id: 'baguettes-vege', categorie: 'sale', nom: 'Baguettes Apéro Végé', prix: 600, ordre: 4 },
  { id: 'baguettes-poulet', categorie: 'sale', nom: 'Baguettes Apéro Poulet', prix: 600, ordre: 5 },
  { id: 'gressins', categorie: 'sale', nom: 'GRESSINS', prix: 300, ordre: 6 },
  { id: 'tarti-curry', categorie: 'sale', nom: 'TARTI CURRY', prix: 400, ordre: 7 },
  { id: 'tarti-toscane', categorie: 'sale', nom: 'TARTI TOSCANE', prix: 400, ordre: 8 },
  { id: 'tarti-tomate', categorie: 'sale', nom: 'TARTI TOMATE', prix: 400, ordre: 9 },
  { id: 'sauce-mex', categorie: 'sale', nom: 'SAUCE MEX', prix: 400, ordre: 10 },
  { id: 'pate', categorie: 'sale', nom: 'PATÉ', prix: 400, ordre: 11 },

  // Snack sucré
  { id: 'madeleines', categorie: 'sucre', nom: 'Madeleines', prix: 50, ordre: 1 },

  // Autres
  { id: 'guinness', categorie: 'autres', nom: 'GUINNESS', prix: 500, ordre: 1 },
  { id: 'divers', categorie: 'autres', nom: 'Divers', libre: true, ordre: 2 },
];
