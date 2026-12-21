// État de la partie, temps réel, sauvegarde et inventaire.
import { CONFIG, ITEMS, BUILDINGS, HOUR, MINUTE } from './config.js';

const SAVE_KEY = 'dernier-refuge-save-v1';
const SAVE_VERSION = 1;

export let S = null; // l'état courant

let lastRealTick = Date.now();

// ---------------------------------------------------------------------
// Temps virtuel : avance en temps réel (×debugSpeed en mode accéléré)
// ---------------------------------------------------------------------
export function speed() { return S && S.debug ? CONFIG.time.debugSpeed : 1; }

export function now() { return S.clock; }

export function tickClock() {
  const real = Date.now();
  const dt = Math.max(0, real - lastRealTick);
  lastRealTick = real;
  S.clock += dt * speed();
  S.savedAtReal = real;
  return dt; // ms réelles écoulées
}

export function dayPhase() {
  const len = CONFIG.time.dayLengthMin * MINUTE;
  return (S.clock % len) / len; // 0..1, la nuit est la fin du cycle
}
export function isNight() { return dayPhase() > 1 - CONFIG.time.nightShare; }
export function nightFactor() {
  // 0 en plein jour, 1 en pleine nuit, avec transitions douces
  const p = dayPhase();
  const ns = 1 - CONFIG.time.nightShare;
  const fade = 0.04;
  if (p < ns - fade) return p < fade ? 1 - p / fade : 0;
  if (p < ns) return (p - (ns - fade)) / fade;
  return 1;
}

// ---------------------------------------------------------------------
// Nouvelle partie / chargement / sauvegarde
// ---------------------------------------------------------------------
function newGame() {
  const t = Date.now();
  return {
    v: SAVE_VERSION,
    clock: t,
    savedAtReal: t,
    debug: false,
    zone: 'base',
    pos: null,
    player: { hp: CONFIG.player.maxHp, faim: 80, soif: 80, bag: [ { id: 'baies', n: 3 } ], weapon: -1 },
    storage: [],
    structures: [],
    nextStructId: 1,
    sac: null,
    horde: { next: t + CONFIG.time.firstHordeH * HOUR, index: 0, report: null },
    visitor: { next: null, presentUntil: null },
    radio: { nextCall: 0, raidsBought: 0 },
    raids: [],
    nextRaidId: 1,
    stats: { kills: 0, deaths: 0, raidsDone: 0, hordes: 0 },
    tutorial: { seen: false },
  };
}

export function load() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) {
      const data = JSON.parse(raw);
      if (data && data.v === SAVE_VERSION) {
        S = data;
        // Temps passé hors du jeu
        const away = Math.max(0, Date.now() - (S.savedAtReal || Date.now()));
        S.clock += away * speed();
        lastRealTick = Date.now();
        return { fresh: false, awayMs: away };
      }
    }
  } catch (e) { console.warn('Sauvegarde illisible', e); }
  S = newGame();
  lastRealTick = Date.now();
  return { fresh: true, awayMs: 0 };
}

export function save() {
  if (!S) return;
  S.savedAtReal = Date.now();
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) { console.warn('Sauvegarde impossible', e); }
}

export function exportSave() {
  save();
  return btoa(unescape(encodeURIComponent(JSON.stringify(S))));
}

export function importSave(code) {
  const data = JSON.parse(decodeURIComponent(escape(atob(code.trim()))));
  if (!data || data.v !== SAVE_VERSION || !data.player) throw new Error('Code de sauvegarde invalide');
  data.savedAtReal = Date.now();
  localStorage.setItem(SAVE_KEY, JSON.stringify(data));
}

export function resetSave() { localStorage.removeItem(SAVE_KEY); }

// ---------------------------------------------------------------------
// Inventaire : sac du joueur et stockage de la base
// ---------------------------------------------------------------------
export function storageSlots() {
  return S.structures.filter(s => s.type === 'coffre' && !s.doneAt).length * BUILDINGS.coffre.storage;
}

export function count(list, id) { return list.reduce((a, s) => a + (s.id === id ? s.n : 0), 0); }

// Ajoute dans une liste ; renvoie la quantité qui n'a pas pu entrer
export function addTo(list, id, n, slots, extra = {}) {
  const def = ITEMS[id];
  if (def.stack > 1) {
    for (const s of list) {
      if (n <= 0) break;
      if (s.id === id && s.n < def.stack) {
        const k = Math.min(n, def.stack - s.n); s.n += k; n -= k;
      }
    }
  }
  while (n > 0 && list.length < slots) {
    const k = Math.min(n, def.stack);
    const slot = { id, n: k };
    if (def.weapon) slot.d = extra.d ?? def.weapon.dur;
    list.push(slot); n -= k;
  }
  return n;
}

export function removeFrom(list, id, n) {
  for (let i = list.length - 1; i >= 0 && n > 0; i--) {
    const s = list[i];
    if (s.id !== id) continue;
    const k = Math.min(n, s.n); s.n -= k; n -= k;
    if (s.n <= 0) removeSlot(list, i);
  }
  return n;
}

// Retire un emplacement en gardant l'arme équipée cohérente
export function removeSlot(list, i) {
  list.splice(i, 1);
  if (list === S.player.bag) {
    if (S.player.weapon === i) S.player.weapon = -1;
    else if (S.player.weapon > i) S.player.weapon--;
  }
}

export function bag() { return S.player.bag; }

// Ajoute au sac, puis au stockage si on est à la base. Renvoie le reste perdu.
export function give(id, n) {
  let rest = addTo(S.player.bag, id, n, CONFIG.player.bagSlots);
  if (rest > 0 && S.zone === 'base') rest = addTo(S.storage, id, rest, storageSlots());
  return rest;
}

// Quantité disponible : sac (+ stockage à la base)
export function have(id) {
  return count(S.player.bag, id) + (S.zone === 'base' ? count(S.storage, id) : 0);
}

export function canPay(cost) { return Object.entries(cost).every(([id, n]) => have(id) >= n); }

export function pay(cost) {
  for (const [id, n] of Object.entries(cost)) {
    let rest = removeFrom(S.player.bag, id, n);
    if (rest > 0 && S.zone === 'base') rest = removeFrom(S.storage, id, rest);
  }
}

export function equipped() {
  const i = S.player.weapon;
  const s = S.player.bag[i];
  if (s && ITEMS[s.id].weapon) return s;
  S.player.weapon = -1;
  return null;
}

// Use 1 durability; returns true if the weapon broke
export function wear(slot, amount = 1) {
  slot.d -= amount;
  if (slot.d <= 0) {
    const i = S.player.bag.indexOf(slot);
    if (i >= 0) removeSlot(S.player.bag, i);
    return true;
  }
  return false;
}

export function hasBuilt(type) { return S.structures.some(s => s.type === type && !s.doneAt); }

export function fmtDuration(ms) {
  ms = Math.max(0, ms / speed());
  const m = Math.ceil(ms / MINUTE);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  if (h < 48) return `${h} h ${String(m % 60).padStart(2, '0')}`;
  return `${Math.floor(h / 24)} j ${h % 24} h`;
}
