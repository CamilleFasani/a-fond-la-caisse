// Les catégories de la carte, dans l'ordre d'affichage des tuiles (2 par ligne, de gauche à droite).
// Les produits et leurs prix, eux, viennent uniquement de l'onglet "Produits" du Google Sheet :
// pas de liste de secours, pour ne jamais ouvrir une caisse sur des produits ou des prix inventés.
// Les "id" ci-dessous doivent correspondre à la colonne Catégorie de l'onglet Produits.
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
