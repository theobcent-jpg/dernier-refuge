// =====================================================================
//  DERNIER REFUGE : fichier d'équilibrage
//  Toutes les valeurs de jeu sont ici. Modifie-les librement :
//  dégâts, usure, butin, recettes, temps, coûts de trajet...
//  Les durées sont en minutes réelles sauf mention contraire.
// =====================================================================

export const MINUTE = 60 * 1000;
export const HOUR = 60 * MINUTE;

export const CONFIG = {
  // --- Joueur -------------------------------------------------------
  player: {
    maxHp: 100,
    maxFaim: 100,
    maxSoif: 100,
    speed: 150,              // vitesse de déplacement
    bagSlots: 16,            // emplacements du sac
    faimLossPerMin: 2,       // faim perdue par minute de jeu (seulement quand tu joues)
    soifLossPerMin: 3,       // soif perdue par minute de jeu
    starveDmgPerMin: 12,     // vie perdue par minute quand faim ou soif est à 0
    respawn: { hp: 50, faim: 50, soif: 50 }, // état après une mort
  },

  // --- Temps réel ---------------------------------------------------
  time: {
    dayLengthMin: 24,         // durée d'un cycle jour/nuit complet (minutes réelles)
    nightShare: 0.33,         // part du cycle passée de nuit
    hordeIntervalH: 48,       // une horde toutes les X heures réelles
    hordeWarningH: 12,        // annonce affichée X heures avant
    firstHordeH: 24,          // première horde X heures après le début de la partie
    visitorIntervalH: 48,     // passage du colporteur toutes les X heures (après l'établi)
    visitorStayH: 12,         // il reste X heures à la base
    radioCooldownH: 20,       // un appel radio par jour
    collectorEveryMin: 45,    // le collecteur d'eau remplit une bouteille toutes les X minutes
    collectorMax: 5,
    debugSpeed: 60,           // mode accéléré caché : le temps passe X fois plus vite
  },

  // --- Hordes -------------------------------------------------------
  horde: {
    baseCount: 6,             // zombies à la première horde
    countPerHorde: 3,         // zombies en plus à chaque horde suivante
    zombieHp: 30,
    hpGrowth: 0.1,            // +10 % de vie par horde
    wallDmgPerHp: 1.2,        // dégâts aux murs par point de vie de zombie non tué (résolution auto)
  },

  // --- Négociation radio --------------------------------------------
  radio: {
    tries: 3,
    priceMin: 40,
    priceMax: 70,
    priceGrowth: 5,           // le prix monte à chaque raid radio accepté
    lootFactor: 0.7,          // butin des raids radio = 70 % d'un raid normal
  },
};

// --- Objets -----------------------------------------------------------
// value : valeur utilisée par le contact radio pendant la négociation
// stack : quantité max par emplacement
export const ITEMS = {
  bois:       { name: 'Bois',            icon: '🪵', stack: 30, value: 1 },
  pierre:     { name: 'Pierre',          icon: '🪨', stack: 30, value: 1 },
  fibre:      { name: 'Fibre',           icon: '🌿', stack: 30, value: 0.5 },
  ferraille:  { name: 'Ferraille',       icon: '🔩', stack: 30, value: 3 },
  tissu:      { name: 'Tissu',           icon: '🧵', stack: 20, value: 2 },
  poudre:     { name: 'Poudre',          icon: '🧂', stack: 20, value: 5 },
  pieces:     { name: "Pièces d'arme",   icon: '⚙️', stack: 20, value: 10 },
  munitions:  { name: 'Munitions',       icon: '🔸', stack: 60, value: 2 },

  baies:      { name: 'Baies',           icon: '🫐', stack: 10, value: 1, eat: { faim: 10, soif: 3 } },
  champignon: { name: 'Champignon',      icon: '🍄', stack: 10, value: 1, eat: { faim: 8 } },
  conserve:   { name: 'Conserve',        icon: '🥫', stack: 10, value: 6, eat: { faim: 35 } },
  ragout:     { name: 'Ragoût',          icon: '🍲', stack: 10, value: 8, eat: { faim: 45, soif: 8 } },
  eau_sale:   { name: 'Eau croupie',     icon: '🟤', stack: 10, value: 0.5, eat: { soif: 15, hp: -5 } },
  eau:        { name: 'Eau potable',     icon: '💧', stack: 10, value: 3, eat: { soif: 35 } },
  soda:       { name: 'Soda tiède',      icon: '🥤', stack: 10, value: 4, eat: { soif: 20, faim: 5 } },
  bandage:    { name: 'Bandage',         icon: '🩹', stack: 10, value: 4, eat: { hp: 20 } },
  trousse:    { name: 'Trousse de soins',icon: '💊', stack: 5,  value: 15, eat: { hp: 60 } },

  // Armes et outils. dmg : dégâts, dur : durabilité (1 coup = 1 point),
  // cd : délai entre deux coups (s), range : portée, ranged : utilise des munitions
  // harvest : efficacité pour récolter (bois / pierre)
  hachette:   { name: 'Hachette',        icon: '🪓', stack: 1, value: 4,  weapon: { dmg: 11, dur: 70,  cd: 0.5,  range: 46 }, harvest: { bois: 3, pierre: 1 } },
  pioche:     { name: 'Pioche',          icon: '⛏️', stack: 1, value: 4,  weapon: { dmg: 9,  dur: 70,  cd: 0.55, range: 46 }, harvest: { pierre: 3, bois: 1 } },
  lance:      { name: 'Lance',           icon: '🔱', stack: 1, value: 5,  weapon: { dmg: 14, dur: 50,  cd: 0.6,  range: 62 } },
  batte:      { name: 'Batte cloutée',   icon: '🏏', stack: 1, value: 10, weapon: { dmg: 19, dur: 90,  cd: 0.55, range: 50 } },
  machette:   { name: 'Machette',        icon: '🔪', stack: 1, value: 14, weapon: { dmg: 24, dur: 120, cd: 0.45, range: 50 } },
  pistolet:   { name: 'Pistolet',        icon: '🔫', stack: 1, value: 40, weapon: { dmg: 30, dur: 160, cd: 0.6,  range: 280, ranged: true } },
  fusil:      { name: 'Fusil',           icon: '🎯', stack: 1, value: 80, weapon: { dmg: 50, dur: 220, cd: 1.0,  range: 360, ranged: true } },
};

export const FISTS = { dmg: 6, cd: 0.5, range: 40 };
// Récolte à mains nues : 1 point par coup (une hachette fait 3 sur le bois)
export const HAND_HARVEST = 1;

// --- Recettes ---------------------------------------------------------
// at : 'main' (partout), 'feu' (feu de camp), 'etabli' (établi) ; ces deux-là se trouvent à la base
export const RECIPES = [
  { out: 'hachette',  n: 1, at: 'main',   cost: { bois: 3, pierre: 2 } },
  { out: 'pioche',    n: 1, at: 'main',   cost: { bois: 3, pierre: 3 } },
  { out: 'lance',     n: 1, at: 'main',   cost: { bois: 4, fibre: 3 } },
  { out: 'tissu',     n: 1, at: 'main',   cost: { fibre: 4 } },
  { out: 'bandage',   n: 1, at: 'main',   cost: { tissu: 2 } },
  { out: 'eau',       n: 1, at: 'feu',    cost: { eau_sale: 1 } },
  { out: 'ragout',    n: 1, at: 'feu',    cost: { baies: 3, champignon: 2, eau: 1 } },
  { out: 'batte',     n: 1, at: 'etabli', cost: { bois: 5, ferraille: 3 } },
  { out: 'machette',  n: 1, at: 'etabli', cost: { ferraille: 5, bois: 2, tissu: 1 } },
  { out: 'munitions', n: 6, at: 'etabli', cost: { ferraille: 2, poudre: 1 } },
  { out: 'trousse',   n: 1, at: 'etabli', cost: { bandage: 3, tissu: 2 } },
  { out: 'pistolet',  n: 1, at: 'etabli', cost: { pieces: 4, ferraille: 6 } },
  { out: 'fusil',     n: 1, at: 'etabli', cost: { pieces: 8, ferraille: 10, bois: 4 } },
];

// --- Constructions de la base -------------------------------------------
// buildMin : durée de construction en minutes réelles (0 = instantané)
// needs : bâtiment requis avant de pouvoir construire celui-ci
export const BUILDINGS = {
  mur_bois:   { name: 'Mur en bois',      icon: '🟫', cost: { bois: 6 },                          hp: 150, buildMin: 0, solid: true },
  portail:    { name: 'Portail',          icon: '🚪', cost: { bois: 8 },                          hp: 150, buildMin: 0, gate: true, desc: 'Tu passes, les zombies non.' },
  feu:        { name: 'Feu de camp',      icon: '🔥', cost: { bois: 5, pierre: 3 },               hp: 80,  buildMin: 0, solid: true, station: 'feu' },
  coffre:     { name: 'Coffre',           icon: '📦', cost: { bois: 10 },                         hp: 999, buildMin: 0, solid: true, storage: 20, desc: '+20 emplacements de stockage, jamais pillé.' },
  etabli:     { name: 'Établi',           icon: '🛠️', cost: { bois: 12, pierre: 6 },              hp: 200, buildMin: 2, solid: true, station: 'etabli' },
  collecteur: { name: "Collecteur d'eau", icon: '🪣', cost: { bois: 6, tissu: 2 },                hp: 80,  buildMin: 0, solid: true, collector: true },
  mur_pierre: { name: 'Mur en pierre',    icon: '⬜', cost: { pierre: 8, bois: 2 },               hp: 400, buildMin: 0, solid: true, needs: 'etabli' },
  piege:      { name: 'Piège à pointes',  icon: '📍', cost: { bois: 4, ferraille: 2 },            hp: 60,  buildMin: 0, trap: { dmg: 25, uses: 10 }, needs: 'etabli', desc: 'Blesse les zombies qui marchent dessus (10 utilisations).' },
  radio:      { name: 'Radio',            icon: '📻', cost: { ferraille: 10, tissu: 2, bois: 4 }, hp: 120, buildMin: 5, solid: true, radio: true, needs: 'etabli', desc: 'Un appel par jour pour négocier un raid bonus.' },
};

// --- Ennemis -----------------------------------------------------------
export const ENEMIES = {
  zombie:   { hp: 30, dmg: 8,  speed: 55, aggro: 210, cd: 1.0, tex: 'zombie' },
  rapide:   { hp: 20, dmg: 6,  speed: 95, aggro: 260, cd: 0.8, tex: 'zrapide' },
  costaud:  { hp: 90, dmg: 16, speed: 42, aggro: 200, cd: 1.3, tex: 'zcostaud' },
  pillard:  { hp: 50, dmg: 12, speed: 85, aggro: 280, cd: 0.9, tex: 'pillard' },
  tireur:   { hp: 40, dmg: 10, speed: 70, aggro: 320, cd: 1.6, tex: 'tireur', ranged: 260 },
};

// --- Zones -------------------------------------------------------------
export const ZONES = {
  base:     { name: 'Ta base',            cost: { faim: 0, soif: 0 },  size: 1400, ground: 'gBase' },
  foret:    { name: 'Forêt des Hautes-Combes', cost: { faim: 4, soif: 6 },   size: 1800, ground: 'gForet',
              desc: 'Bois, baies, champignons, fibre. Peu de zombies.' },
  carriere: { name: 'Carrière abandonnée', cost: { faim: 6, soif: 8 },  size: 1700, ground: 'gCarriere',
              desc: 'Pierre et ferraille. Zombies plus nombreux.' },
  village:  { name: 'Village de Saint-Aubert', cost: { faim: 8, soif: 10 }, size: 2000, ground: 'gVillage',
              desc: 'Maisons à fouiller : nourriture, tissu, poudre. Dangereux.' },
  raid:     { name: 'Repaire de pillards', cost: { faim: 8, soif: 10 }, size: 1500, ground: 'gRaid' },
};

// Ressources récoltables : hp = points de récolte, kind = type d'outil efficace
export const NODES = {
  arbre:     { tex: 'arbre',     hp: 6,  kind: 'bois',   drop: { bois: [3, 4] }, solid: true, r: 18 },
  rocher:    { tex: 'rocher',    hp: 6,  kind: 'pierre', drop: { pierre: [3, 4] }, solid: true, r: 18 },
  ferraille: { tex: 'tasferraille', hp: 6, kind: 'pierre', drop: { ferraille: [2, 3] }, solid: true, r: 16 },
  buisson:   { tex: 'buisson',   hp: 1,  drop: { baies: [2, 3] }, label: 'Cueillir' },
  champi:    { tex: 'champi',    hp: 1,  drop: { champignon: [1, 2] }, label: 'Cueillir' },
  herbes:    { tex: 'herbes',    hp: 1,  drop: { fibre: [2, 3] }, label: 'Cueillir' },
  flaque:    { tex: 'flaque',    hp: 1,  drop: { eau_sale: [1, 2] }, label: 'Puiser', uses: 3 },
};

// Contenu des caisses (tirage aléatoire) : [objet, min, max, chance]
export const LOOT = {
  maison: [
    ['conserve', 1, 2, 0.45], ['soda', 1, 1, 0.35], ['tissu', 1, 3, 0.5], ['ferraille', 1, 3, 0.45],
    ['poudre', 1, 2, 0.25], ['bandage', 1, 1, 0.25], ['munitions', 2, 5, 0.12], ['eau', 1, 1, 0.25],
  ],
  // Butin garanti d'une caisse de raid (4 caisses par raid)
  raid: [
    ['pieces', 1, 2, 1], ['ferraille', 2, 3, 1], ['munitions', 3, 5, 0.8], ['poudre', 1, 1, 0.7],
    ['conserve', 1, 1, 0.6], ['trousse', 1, 1, 0.3], ['eau', 1, 2, 0.5],
  ],
};

export const RAID = {
  crates: 4,
  pillards: 4,
  tireurs: 3,
  zombiesOutside: 4,
  doorHp: 160,
  traps: 6,
  trapDmg: 15,
  names: ['Ferme des Corbeaux', 'Scierie du Bas-Moulin', 'Station-service de la Nationale', 'Coopérative agricole',
          'Gendarmerie désaffectée', 'Domaine des Tilleuls', 'Garage Rivière', 'Moulin de la Sauve'],
};
