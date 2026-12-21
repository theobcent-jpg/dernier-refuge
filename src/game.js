// Règles du jeu indépendantes de l'affichage : temps réel, hordes,
// colporteur, raids, craft, construction, mort, trajets.
import { CONFIG, ITEMS, RECIPES, BUILDINGS, ZONES, LOOT, RAID, HOUR, MINUTE } from './config.js';
import { S, now, give, canPay, pay, removeSlot, hasBuilt, storageSlots, addTo, count } from './state.js';

export const GRID = 48;
export const BASE_PLOT = { x0: 9, y0: 9, x1: 20, y1: 20 }; // cases constructibles (zone de la base)

// ---------------------------------------------------------------------
// Événements en temps réel
// ---------------------------------------------------------------------
// Renvoie une liste d'événements à afficher (messages)
export function updateTimers({ atBase, live }) {
  const events = [];
  const t = now();

  // Chantiers terminés
  for (const s of S.structures) {
    if (s.doneAt && t >= s.doneAt) { s.doneAt = null; events.push({ type: 'built', text: `${BUILDINGS[s.type].name} terminé !` }); }
  }

  // Collecteurs d'eau
  for (const s of S.structures) {
    if (s.type !== 'collecteur' || s.doneAt) continue;
    if (!s.lastFill) s.lastFill = t;
    const every = CONFIG.time.collectorEveryMin * MINUTE;
    while (t - s.lastFill >= every) {
      s.lastFill += every;
      s.stock = Math.min(CONFIG.time.collectorMax, (s.stock || 0) + 1);
    }
  }

  // Colporteur : commence à passer une fois l'établi construit
  if (hasBuilt('etabli') && S.visitor.next === null) S.visitor.next = t + 2 * MINUTE; // première visite rapide
  if (S.visitor.next !== null && t >= S.visitor.next && !S.visitor.presentUntil) {
    S.visitor.presentUntil = t + CONFIG.time.visitorStayH * HOUR;
    S.visitor.next = t + CONFIG.time.visitorIntervalH * HOUR;
    events.push({ type: 'visitor', text: 'Un colporteur attend devant ta base. Il a peut-être des informations…' });
  }
  if (S.visitor.presentUntil && t >= S.visitor.presentUntil) { S.visitor.presentUntil = null; events.push({ type: 'info', text: 'Le colporteur est reparti.' }); }

  // Horde
  if (t >= S.horde.next && !S.horde.live) {
    if (atBase && live) {
      S.horde.live = true;
      events.push({ type: 'hordeLive', text: 'LA HORDE ARRIVE ! Défends ta base !' });
    } else {
      const report = resolveHorde();
      S.horde.report = report;
      events.push({ type: 'hordeAuto', text: 'Une horde a attaqué ta base pendant ton absence.' });
    }
  }
  return events;
}

export function hordeSize(index = S.horde.index) {
  const h = CONFIG.horde;
  return { count: h.baseCount + h.countPerHorde * index, hp: Math.round(h.zombieHp * (1 + h.hpGrowth * index)) };
}

export function hordeWarning() {
  const left = S.horde.next - now();
  return left > 0 && left <= CONFIG.time.hordeWarningH * HOUR ? left : null;
}

function scheduleNextHorde() {
  S.horde.index++;
  S.horde.next = now() + CONFIG.time.hordeIntervalH * HOUR;
  S.horde.live = false;
  S.stats.hordes++;
}

// Résolution automatique : les défenses combattent à ta place.
// Les murs peuvent tomber, les coffres ne sont jamais touchés.
export function resolveHorde() {
  const { count: n, hp } = hordeSize();
  let totalHp = n * hp;
  let trapKills = 0, trapDamage = 0;
  const traps = S.structures.filter(s => s.type === 'piege' && !s.doneAt);
  // Chaque zombie passe sur des pièges tant qu'il en reste
  const zombies = Array.from({ length: n }, () => hp);
  for (const trap of traps) {
    for (let i = 0; i < zombies.length && trap.uses > 0; i++) {
      if (zombies[i] <= 0) continue;
      if (Math.random() < 0.6) { // tous ne passent pas sur chaque piège
        const d = Math.min(zombies[i], BUILDINGS.piege.trap.dmg);
        zombies[i] -= d; trapDamage += d; trap.uses--;
        if (zombies[i] <= 0) trapKills++;
      }
    }
  }
  const destroyedTraps = traps.filter(t => t.uses <= 0).map(t => t.id);
  let remaining = zombies.reduce((a, b) => a + Math.max(0, b), 0);
  let wallDmg = remaining * CONFIG.horde.wallDmgPerHp;

  // Les murs et portails encaissent, puis les stations exposées (jamais les coffres)
  const defenders = S.structures.filter(s => (s.type === 'mur_bois' || s.type === 'mur_pierre' || s.type === 'portail') && !s.doneAt);
  const exposed = S.structures.filter(s => ['feu', 'collecteur', 'etabli', 'radio'].includes(s.type) && !s.doneAt);
  const damaged = [], destroyed = [...destroyedTraps];
  const hit = (list) => {
    // On répartit sur quelques cibles au hasard (une horde attaque d'un côté)
    const targets = list.sort(() => Math.random() - 0.5).slice(0, Math.max(1, Math.ceil(list.length / 3)));
    for (const s of targets) {
      if (wallDmg <= 0) break;
      const d = Math.min(s.hp, wallDmg);
      s.hp -= d; wallDmg -= d;
      if (s.hp <= 0) destroyed.push(s.id); else damaged.push(s.id);
    }
  };
  hit(defenders);
  if (wallDmg > 0) hit(exposed);
  const destroyedTypes = destroyed.map(id => S.structures.find(s => s.id === id)).filter(Boolean).map(s => s.type);
  const snapshot = JSON.parse(JSON.stringify(S.structures)); // pour la cinématique (avant destruction)
  S.structures = S.structures.filter(s => !destroyed.includes(s.id));

  const report = {
    index: S.horde.index + 1, count: n, trapKills, trapDamage: Math.round(trapDamage),
    damaged: damaged.length, destroyedTypes, destroyedIds: destroyed, snapshot,
    repelled: true, auto: true,
  };
  scheduleNextHorde();
  return report;
}

export function endLiveHorde(stats) {
  S.horde.report = { index: S.horde.index + 1, count: stats.count, killedByYou: stats.kills, trapKills: stats.trapKills,
    destroyedTypes: stats.destroyedTypes, auto: false, seen: true };
  scheduleNextHorde();
  return S.horde.report;
}

// ---------------------------------------------------------------------
// Survie
// ---------------------------------------------------------------------
export function clampPlayer() {
  const p = S.player, c = CONFIG.player;
  p.hp = Math.max(0, Math.min(c.maxHp, p.hp));
  p.faim = Math.max(0, Math.min(c.maxFaim, p.faim));
  p.soif = Math.max(0, Math.min(c.maxSoif, p.soif));
}

// Appelé en continu pendant qu'on joue (dtMs = temps réel écoulé, ×vitesse)
export function survivalTick(dtMs) {
  const p = S.player, c = CONFIG.player;
  const m = dtMs / MINUTE;
  p.faim -= c.faimLossPerMin * m;
  p.soif -= c.soifLossPerMin * m;
  if (p.faim <= 0 || p.soif <= 0) p.hp -= c.starveDmgPerMin * m * ((p.faim <= 0) + (p.soif <= 0));
  clampPlayer();
}

export function consume(list, index) {
  const slot = list[index];
  const def = ITEMS[slot.id];
  if (!def.eat) return null;
  const p = S.player;
  p.hp += def.eat.hp || 0; p.faim += def.eat.faim || 0; p.soif += def.eat.soif || 0;
  clampPlayer();
  slot.n--;
  if (slot.n <= 0) { if (list === S.player.bag) removeSlot(list, index); else list.splice(index, 1); }
  return def;
}

// ---------------------------------------------------------------------
// Craft
// ---------------------------------------------------------------------
export function recipeAvailable(r) {
  if (r.at === 'main') return true;
  return S.zone === 'base' && hasBuilt(r.at);
}

export function craft(r) {
  if (!recipeAvailable(r) || !canPay(r.cost)) return false;
  pay(r.cost);
  const lost = give(r.out, r.n);
  return { lost };
}

// ---------------------------------------------------------------------
// Construction
// ---------------------------------------------------------------------
export function structureAt(gx, gy) { return S.structures.find(s => s.gx === gx && s.gy === gy); }

export function canPlace(type, gx, gy) {
  const def = BUILDINGS[type];
  if (gx < BASE_PLOT.x0 || gx > BASE_PLOT.x1 || gy < BASE_PLOT.y0 || gy > BASE_PLOT.y1) return 'Hors de la zone constructible';
  if (structureAt(gx, gy)) return 'Case occupée';
  if (def.needs && !hasBuilt(def.needs)) return `Il faut d'abord un ${BUILDINGS[def.needs].name.toLowerCase()}`;
  if (!canPay(def.cost)) return 'Ressources insuffisantes';
  return null;
}

export function place(type, gx, gy) {
  const def = BUILDINGS[type];
  pay(def.cost);
  const s = { id: S.nextStructId++, type, gx, gy, hp: def.hp };
  if (def.buildMin > 0) s.doneAt = now() + def.buildMin * MINUTE;
  if (def.trap) s.uses = def.trap.uses;
  S.structures.push(s);
  return s;
}

export function demolish(s) {
  const def = BUILDINGS[s.type];
  // Le contenu d'un coffre doit encore tenir dans le stockage restant
  if (def.storage && S.storage.length > storageSlots() - def.storage) return 'Vide d\'abord le stockage';
  S.structures = S.structures.filter(x => x !== s);
  for (const [id, n] of Object.entries(def.cost)) give(id, Math.floor(n / 2));
  return null;
}

export function repairCost(s) {
  const def = BUILDINGS[s.type];
  const missing = 1 - s.hp / def.hp;
  if (missing <= 0.01) return null;
  const cost = {};
  for (const [id, n] of Object.entries(def.cost)) cost[id] = Math.max(1, Math.ceil(n * missing * 0.5));
  return cost;
}

export function repair(s) {
  const cost = repairCost(s);
  if (!cost || !canPay(cost)) return false;
  pay(cost); s.hp = BUILDINGS[s.type].hp; return true;
}

// ---------------------------------------------------------------------
// Raids
// ---------------------------------------------------------------------
export function createRaid(source) {
  const used = S.raids.map(r => r.name);
  const pool = RAID.names.filter(n => !used.includes(n));
  const name = (pool.length ? pool : RAID.names)[Math.floor(Math.random() * (pool.length || RAID.names.length))];
  const raid = { id: S.nextRaidId++, name, source, seed: Math.floor(Math.random() * 1e9), state: null,
    lootFactor: source === 'radio' ? CONFIG.radio.lootFactor : 1 };
  S.raids.push(raid);
  return raid;
}

export function rollLoot(table, factor = 1) {
  const out = {};
  for (const [id, min, max, chance] of table) {
    if (Math.random() > chance) continue;
    let n = min + Math.floor(Math.random() * (max - min + 1));
    n = Math.max(chance >= 1 ? 1 : 0, Math.round(n * factor));
    if (n > 0) out[id] = (out[id] || 0) + n;
  }
  return out;
}

export function talkToVisitor() {
  S.visitor.presentUntil = null;
  return createRaid('visiteur');
}

// Négociation radio
export function radioReady() { return now() >= S.radio.nextCall; }

export function startRadioCall() {
  const r = CONFIG.radio;
  S.radio.nextCall = now() + CONFIG.time.radioCooldownH * HOUR;
  return {
    price: r.priceMin + Math.random() * (r.priceMax - r.priceMin) + r.priceGrowth * S.radio.raidsBought,
    triesLeft: r.tries,
  };
}

export function offerValue(offer) {
  return Object.entries(offer).reduce((a, [id, n]) => a + ITEMS[id].value * n, 0);
}

export function judgeOffer(call, offer) {
  const v = offerValue(offer);
  const ratio = v / call.price;
  if (ratio >= 1) {
    pay(offer);
    S.radio.raidsBought++;
    const raid = createRaid('radio');
    return { ok: true, text: '« Marché conclu. Je t\'envoie la position. Fais attention à toi. »', raid };
  }
  call.triesLeft--;
  let text;
  if (ratio < 0.5) text = '« Tu te fiches de moi ? »';
  else if (ratio < 0.8) text = '« C\'est trop peu. Fais un vrai effort. »';
  else text = '« On se rapproche… encore un petit geste. »';
  if (call.triesLeft <= 0) text += ' *grésillement* Il a raccroché. Rappelle demain.';
  return { ok: false, text };
}

// ---------------------------------------------------------------------
// Mort et trajets
// ---------------------------------------------------------------------
export function die(zone, x, y) {
  const p = S.player;
  // Le sac reste sur place. Un seul sac à la fois : l'ancien est perdu.
  S.sac = p.bag.length ? { zone, raidId: S.currentRaid || null, x, y, items: p.bag } : null;
  p.bag = []; p.weapon = -1;
  const r = CONFIG.player.respawn;
  p.hp = r.hp; p.faim = Math.max(p.faim, r.faim); p.soif = Math.max(p.soif, r.soif);
  S.stats.deaths++;
  S.zone = 'base'; S.pos = null; S.currentRaid = null;
}

// Récupère le sac ; ce qui ne rentre pas reste dans le sac au sol
export function pickSac() {
  const sac = S.sac;
  const left = [];
  for (const it of sac.items) {
    const rest = addTo(S.player.bag, it.id, it.n, CONFIG.player.bagSlots, { d: it.d });
    if (rest > 0) left.push({ ...it, n: rest });
  }
  S.sac = left.length ? { ...sac, items: left } : null;
  return left.length;
}

export function travelCost(zone) { return ZONES[zone].cost; }

export function travel(zone, raidId = null) {
  const c = travelCost(zone);
  S.player.faim -= c.faim; S.player.soif -= c.soif;
  clampPlayer();
  S.zone = zone; S.pos = null; S.currentRaid = raidId;
}
