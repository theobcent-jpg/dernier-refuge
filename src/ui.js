// Interface HTML par-dessus le jeu : jauges, boutons tactiles, menus.
import { CONFIG, ITEMS, RECIPES, BUILDINGS, ZONES } from './config.js';
import { S, save, have, count, give, addTo, removeSlot, storageSlots, equipped, hasBuilt, now, fmtDuration,
  exportSave, importSave, resetSave, speed } from './state.js';
import { consume, craft, recipeAvailable, travel, travelCost, radioReady, startRadioCall, judgeOffer, hordeWarning,
  repairCost, repair, structureAt } from './game.js';
import { input } from './world.js';

let scene = null;
export function setScene(s) { scene = s; }

const $ = (sel) => document.querySelector(sel);
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; };
export const fmtLeft = (ms) => fmtDuration(ms);

function costHtml(cost) {
  return Object.entries(cost).map(([id, n]) => {
    const h = have(id);
    return `<span class="cost ${h >= n ? 'ok' : 'ko'}">${ITEMS[id].icon} ${h}/${n}</span>`;
  }).join(' ');
}

// ---------------------------------------------------------------------
// HUD
// ---------------------------------------------------------------------
export function refreshHud() {
  if (!S) return;
  const p = S.player, c = CONFIG.player;
  const set = (id, v, max) => {
    const pct = Math.max(0, Math.min(100, v / max * 100));
    $(`#bar-${id} .fill`).style.width = pct + '%';
    $(`#bar-${id} .val`).textContent = Math.ceil(v);
    $(`#bar-${id}`).classList.toggle('low', pct < 25);
  };
  set('hp', p.hp, c.maxHp); set('faim', p.faim, c.maxFaim); set('soif', p.soif, c.maxSoif);

  const night = scene && scene.night && scene.night.alpha > 0.4;
  let info = night ? '🌙 Nuit' : '☀️ Jour';
  const warn = hordeWarning();
  if (warn !== null) info += ` · 🧟 Horde dans ${fmtDuration(warn)}`;
  if (S.debug) info += ` · ⏩×${speed()}`;
  $('#clock').textContent = info;

  // Arme équipée
  const w = equipped();
  const wb = $('#weapon-btn');
  if (w) {
    const def = ITEMS[w.id];
    wb.querySelector('.icon').textContent = def.icon;
    wb.querySelector('.dur').style.width = (w.d / def.weapon.dur * 100) + '%';
    wb.querySelector('.ammo').textContent = def.weapon.ranged ? count(S.player.bag, 'munitions') : '';
  } else {
    wb.querySelector('.icon').textContent = '✊';
    wb.querySelector('.dur').style.width = '0%';
    wb.querySelector('.ammo').textContent = '';
  }
}

export function refresh() {
  refreshHud();
  if (currentPanel && currentPanel.refresh) currentPanel.refresh();
}

let lastActionLabel = '';
export function setAction(label, target) {
  if (label === lastActionLabel) return;
  lastActionLabel = label;
  $('#action .label').textContent = label;
  $('#action').classList.toggle('active', !!target);
}

export function enterZone(zone, cinematic) {
  closePanel();
  $('#zone-name').textContent = zone === 'raid' && scene.raid ? scene.raid.name : ZONES[zone].name;
  document.body.classList.toggle('at-base', zone === 'base');
  document.body.classList.toggle('cinematic', !!cinematic);
  exitBuildMode(false);
  refreshHud();
  if (!S.tutorial.seen && zone === 'base' && !cinematic) {
    S.tutorial.seen = true; save();
    setTimeout(showHelp, 400);
  }
}

// ---------------------------------------------------------------------
// Toasts, bannières, effets
// ---------------------------------------------------------------------
export function toast(text, ms = 2200) {
  const t = el('div', 'toast', text);
  $('#toasts').appendChild(t);
  while ($('#toasts').children.length > 4) $('#toasts').firstChild.remove();
  setTimeout(() => t.classList.add('out'), ms);
  setTimeout(() => t.remove(), ms + 400);
}

export function banner(text) {
  const b = $('#banner'); b.textContent = text; b.classList.add('show');
  setTimeout(() => b.classList.remove('show'), 3500);
}

export function flashDamage() {
  const f = $('#hurt'); f.classList.remove('on'); void f.offsetWidth; f.classList.add('on');
}

// ---------------------------------------------------------------------
// Panneaux
// ---------------------------------------------------------------------
let currentPanel = null;

function openPanel(title, render, opts = {}) {
  closePanel();
  const wrap = $('#panel');
  wrap.innerHTML = '';
  const sheet = el('div', 'sheet' + (opts.small ? ' small' : ''));
  const head = el('div', 'sheet-head');
  head.appendChild(el('div', 'sheet-title', title));
  if (!opts.noClose) {
    const x = el('button', 'close', '✕'); x.onclick = closePanel; head.appendChild(x);
  }
  const body = el('div', 'sheet-body');
  sheet.append(head, body);
  wrap.appendChild(sheet);
  wrap.classList.add('open');
  currentPanel = { refresh: () => { const st = body.scrollTop; body.innerHTML = ''; render(body); body.scrollTop = st; }, onClose: opts.onClose };
  render(body);
  input.jx = input.jy = 0; input.action = false;
}

export function closePanel() {
  const p = currentPanel;
  currentPanel = null;
  $('#panel').classList.remove('open');
  $('#panel').innerHTML = '';
  if (p && p.onClose) p.onClose();
  save();
}

function button(label, onclick, cls = '') {
  const b = el('button', 'btn ' + cls, label);
  b.onclick = (e) => { e.stopPropagation(); onclick(); };
  return b;
}

export function dialog(title, text, actions = [], opts = {}) {
  openPanel(title, (body) => {
    body.appendChild(el('p', 'dialog-text', text));
    const row = el('div', 'row');
    for (const a of actions) row.appendChild(button(a.label, () => { closePanel(); a.act(); }, a.cls || 'primary'));
    if (!opts.noCancel) row.appendChild(button(opts.cancelLabel || 'Fermer', closePanel));
    body.appendChild(row);
  }, { small: true, noClose: opts.noClose });
}

export function confirm(text, onYes) {
  dialog('Confirmer', text, [{ label: 'Oui', act: onYes }], { cancelLabel: 'Annuler' });
}

// --- Sac -------------------------------------------------------------
function slotEl(slot, onclick, extraCls = '') {
  const def = ITEMS[slot.id];
  const s = el('button', 'slot ' + extraCls);
  s.innerHTML = `<span class="ic">${def.icon}</span>${slot.n > 1 ? `<span class="n">${slot.n}</span>` : ''}` +
    (def.weapon ? `<span class="durbar"><i style="width:${slot.d / def.weapon.dur * 100}%"></i></span>` : '');
  s.onclick = onclick;
  return s;
}

export function openBag() {
  let selected = null;
  openPanel('🎒 Sac', (body) => {
    const bagList = S.player.bag;
    body.appendChild(el('div', 'hint', `${bagList.length}/${CONFIG.player.bagSlots} emplacements`));
    const grid = el('div', 'grid');
    bagList.forEach((slot, i) => grid.appendChild(slotEl(slot, () => { selected = i; currentPanel.refresh(); },
      (i === S.player.weapon ? 'equipped ' : '') + (i === selected ? 'selected' : ''))));
    for (let i = bagList.length; i < CONFIG.player.bagSlots; i++) grid.appendChild(el('div', 'slot empty'));
    body.appendChild(grid);

    const slot = bagList[selected];
    if (!slot) { body.appendChild(el('div', 'hint', 'Touche un objet pour l\'utiliser.')); return; }
    const def = ITEMS[slot.id];
    const info = el('div', 'item-info');
    let desc = `<b>${def.icon} ${def.name}</b>`;
    if (def.eat) desc += '<br>' + Object.entries(def.eat).map(([k, v]) => `${v > 0 ? '+' : ''}${v} ${{ hp: '❤️', faim: '🍖', soif: '💧' }[k]}`).join(' ');
    if (def.weapon) desc += `<br>Dégâts ${def.weapon.dmg} · Usure ${slot.d}/${def.weapon.dur}${def.weapon.ranged ? ' · utilise des munitions' : ''}`;
    if (def.harvest) desc += `<br>Outil : récolte plus vite ${def.harvest.bois > 1 ? 'le bois' : 'la pierre'}`;
    info.innerHTML = desc;
    body.appendChild(info);
    const row = el('div', 'row');
    if (def.eat) row.appendChild(button(def.eat.hp > 0 && !def.eat.faim ? 'Se soigner' : (def.eat.soif && !def.eat.faim ? 'Boire' : 'Manger'), () => {
      consume(bagList, selected); if (!bagList[selected] || bagList[selected].id !== slot.id) selected = null; refresh();
    }, 'primary'));
    if (def.weapon) {
      const eq = S.player.weapon === selected;
      row.appendChild(button(eq ? 'Ranger' : 'Équiper', () => { S.player.weapon = eq ? -1 : selected; refresh(); }, 'primary'));
    }
    if (S.zone === 'base' && storageSlots() > 0) row.appendChild(button('Au coffre', () => {
      const rest = addTo(S.storage, slot.id, slot.n, storageSlots(), { d: slot.d });
      if (rest === slot.n) toast('Coffre plein');
      else { if (rest) slot.n = rest; else removeSlot(bagList, selected); selected = null; }
      refresh();
    }));
    row.appendChild(button('Jeter', () => confirm(`Jeter ${slot.n} ${def.name} ?`, () => { removeSlot(bagList, bagList.indexOf(slot)); openBag(); }), 'danger'));
    body.appendChild(row);
  });
}

// --- Coffre ----------------------------------------------------------
export function openStorage() {
  openPanel('📦 Stockage de la base', (body) => {
    const cap = storageSlots();
    body.appendChild(el('div', 'hint', `Touche un objet pour le déplacer. Coffres : ${S.storage.length}/${cap} emplacements. Ils ne sont jamais pillés.`));
    const row = el('div', 'row');
    row.appendChild(button('Tout déposer (sauf l\'arme équipée)', () => {
      const keep = equipped();
      for (let i = S.player.bag.length - 1; i >= 0; i--) {
        const s = S.player.bag[i]; if (s === keep) continue;
        const rest = addTo(S.storage, s.id, s.n, cap, { d: s.d });
        if (rest) s.n = rest; else removeSlot(S.player.bag, i);
      }
      refresh();
    }, 'primary'));
    body.appendChild(row);
    body.appendChild(el('h4', '', `Sac (${S.player.bag.length}/${CONFIG.player.bagSlots})`));
    const g1 = el('div', 'grid');
    S.player.bag.forEach((s, i) => g1.appendChild(slotEl(s, () => {
      const rest = addTo(S.storage, s.id, s.n, cap, { d: s.d });
      if (rest === s.n) toast('Coffre plein'); else if (rest) s.n = rest; else removeSlot(S.player.bag, i);
      refresh();
    }, i === S.player.weapon ? 'equipped' : '')));
    body.appendChild(g1);
    body.appendChild(el('h4', '', 'Coffres'));
    const g2 = el('div', 'grid');
    const sorted = S.storage;
    sorted.forEach((s, i) => g2.appendChild(slotEl(s, () => {
      const rest = addTo(S.player.bag, s.id, s.n, CONFIG.player.bagSlots, { d: s.d });
      if (rest === s.n) toast('Sac plein'); else if (rest) s.n = rest; else S.storage.splice(i, 1);
      refresh();
    })));
    body.appendChild(g2);
  });
}

// --- Craft -----------------------------------------------------------
export function openCraft(station = null) {
  let tab = station || 'main';
  openPanel('🔨 Fabrication', (body) => {
    const tabs = el('div', 'tabs');
    const names = { main: '✋ À la main', feu: '🔥 Feu de camp', etabli: '🛠️ Établi' };
    for (const t of ['main', 'feu', 'etabli']) {
      const ok = t === 'main' || (S.zone === 'base' && hasBuilt(t));
      const b = button(names[t], () => { tab = t; refresh(); }, (tab === t ? 'on ' : '') + (ok ? '' : 'off'));
      tabs.appendChild(b);
    }
    body.appendChild(tabs);
    if (tab !== 'main' && !(S.zone === 'base' && hasBuilt(tab))) {
      body.appendChild(el('div', 'hint', S.zone === 'base' ? `Construis d'abord : ${BUILDINGS[tab].name}.` : 'Disponible seulement à ta base.'));
      return;
    }
    if (S.zone === 'base') body.appendChild(el('div', 'hint', 'À la base, les ressources de tes coffres sont utilisées aussi.'));
    for (const r of RECIPES.filter(r => r.at === tab)) {
      const def = ITEMS[r.out];
      const line = el('div', 'recipe');
      let extra = '';
      if (def.weapon) extra = `<small>Dégâts ${def.weapon.dmg} · Usure ${def.weapon.dur}${def.weapon.ranged ? ' · munitions' : ''}</small>`;
      else if (def.eat) extra = `<small>${Object.entries(def.eat).map(([k, v]) => `${v > 0 ? '+' : ''}${v} ${{ hp: '❤️', faim: '🍖', soif: '💧' }[k]}`).join(' ')}</small>`;
      line.innerHTML = `<div class="r-out">${def.icon} ${def.name}${r.n > 1 ? ' ×' + r.n : ''}${extra}</div><div class="r-cost">${costHtml(r.cost)}</div>`;
      const b = button('Fabriquer', () => {
        const res = craft(r);
        if (!res) { toast('Il manque des ressources'); return; }
        toast(`${def.icon} ${def.name} fabriqué${res.lost ? ' (sac plein, une partie perdue)' : ''}`);
        refresh();
      }, 'primary small');
      line.appendChild(b);
      body.appendChild(line);
    }
  });
}

// --- Construction ----------------------------------------------------
export function openBuild() {
  openPanel('🏗️ Construire', (body) => {
    body.appendChild(el('div', 'hint', 'Choisis une construction, puis touche une case de la zone claire. Glisse le doigt pour déplacer la vue.'));
    for (const [type, def] of Object.entries(BUILDINGS)) {
      const line = el('div', 'recipe');
      const locked = def.needs && !hasBuilt(def.needs);
      line.innerHTML = `<div class="r-out">${def.icon} ${def.name}<small>${def.desc || ''}${def.buildMin ? ` ⏳ ${def.buildMin} min` : ''}${locked ? ` 🔒 Nécessite : ${BUILDINGS[def.needs].name}` : ''}</small></div><div class="r-cost">${costHtml(def.cost)}</div>`;
      line.appendChild(button('Placer', () => { closePanel(); enterBuildMode({ type }); }, 'primary small' + (locked ? ' off' : '')));
      body.appendChild(line);
    }
    const row = el('div', 'row');
    row.appendChild(button('🔧 Réparer', () => { closePanel(); enterBuildMode({ repair: true }); }));
    row.appendChild(button('🪓 Démolir', () => { closePanel(); enterBuildMode({ demolish: true }); }, 'danger'));
    body.appendChild(row);
  });
}

function enterBuildMode(mode) {
  document.body.classList.add('building');
  const label = mode.demolish ? 'Touche une construction à démolir' : mode.repair ? 'Touche une construction abîmée à réparer'
    : `${BUILDINGS[mode.type].icon} ${BUILDINGS[mode.type].name} : touche une case`;
  $('#buildbar .what').textContent = label;
  scene.setBuildMode(mode);
}

export function exitBuildMode(callScene = true) {
  document.body.classList.remove('building');
  if (callScene && scene) scene.setBuildMode(null);
}

function repairTap(cssX, cssY) {
  const w = scene.screenToWorld(cssX, cssY);
  const s = structureAt(Math.floor(w.x / 48), Math.floor(w.y / 48));
  if (!s) { toast('Rien ici'); return; }
  const cost = repairCost(s);
  if (!cost) { toast('Pas besoin de réparation'); return; }
  dialog('Réparer', `Réparer ${BUILDINGS[s.type].name.toLowerCase()} ?<br>${costHtml(cost)}`, [{ label: 'Réparer', act: () => {
    if (repair(s)) { toast('Réparé'); refresh(); } else toast('Il manque des ressources');
  } }]);
}

// --- Carte du monde --------------------------------------------------
export function openMap() {
  openPanel('🗺️ Carte', (body) => {
    const p = S.player;
    body.appendChild(el('div', 'hint', `Chaque trajet coûte de la faim et de la soif. Tu as 🍖 ${Math.ceil(p.faim)} · 💧 ${Math.ceil(p.soif)}.`));
    const dests = ['base', 'foret', 'carriere', 'village'];
    const go = (zone, raid) => {
      const c = travelCost(zone);
      const doGo = () => {
        scene.leaveZone();
        travel(zone, raid ? raid.id : null);
        save(); closePanel();
        scene.cameras.main.fadeOut(250);
        scene.time.delayedCall(260, () => scene.scene.restart({}));
      };
      if (p.faim - c.faim <= 5 || p.soif - c.soif <= 5) confirm('Tu vas arriver affamé ou assoiffé. Partir quand même ?', doGo);
      else doGo();
    };
    for (const z of dests) {
      const def = ZONES[z];
      const here = S.zone === z;
      const line = el('div', 'dest' + (here ? ' here' : ''));
      const sac = S.sac && S.sac.zone === z ? ' 🎒 ton sac est ici' : '';
      line.innerHTML = `<div><b>${z === 'base' ? '🏠' : z === 'foret' ? '🌲' : z === 'carriere' ? '⛰️' : '🏚️'} ${def.name}</b><small>${def.desc || 'Ton refuge.'}${sac}</small></div>` +
        `<div class="r-cost">${z === 'base' && S.zone !== 'base' ? '' : ''}🍖 -${def.cost.faim} 💧 -${def.cost.soif}</div>`;
      line.appendChild(here ? el('span', 'tag', 'Tu es ici') : button('Y aller', () => go(z), 'primary small'));
      body.appendChild(line);
    }
    body.appendChild(el('h4', '', '☠️ Repaires de pillards'));
    if (!S.raids.length) body.appendChild(el('div', 'hint', S.structures.some(s => s.type === 'etabli') ?
      'Aucune position connue. Le colporteur passe de temps en temps, et une radio permet de négocier des positions.' :
      'Construis un établi : un colporteur viendra ensuite te proposer des cibles.'));
    for (const r of S.raids) {
      const here = S.zone === 'raid' && S.currentRaid === r.id;
      const st = r.state;
      const progress = st ? `${st.crates.filter(c => c.opened).length}/${st.crates.length} caisses` : 'jamais visité';
      const sac = S.sac && S.sac.zone === 'raid' && S.sac.raidId === r.id ? ' · 🎒 ton sac est ici' : '';
      const line = el('div', 'dest' + (here ? ' here' : ''));
      line.innerHTML = `<div><b>🏴 ${r.name}</b><small>${r.source === 'radio' ? 'Position achetée par radio' : 'Indiqué par le colporteur'} · ${progress}${sac}</small></div><div class="r-cost">🍖 -${ZONES.raid.cost.faim} 💧 -${ZONES.raid.cost.soif}</div>`;
      line.appendChild(here ? el('span', 'tag', 'Tu es ici') : button('Attaquer', () => go('raid', r), 'danger small'));
      body.appendChild(line);
    }
  });
}

// --- Radio -----------------------------------------------------------
export function openRadio() {
  if (!radioReady()) {
    dialog('📻 Radio', `Ton contact ne répond pas. Prochain appel possible dans ${fmtDuration(S.radio.nextCall - now())}.`);
    return;
  }
  dialog('📻 Radio', "Tu peux appeler ton contact une fois par jour. Il vend des positions de repaires contre des marchandises. Tu as 3 propositions : tu ne paies que s'il accepte.",
    [{ label: 'Appeler', act: startNegotiation }]);
}

function startNegotiation() {
  const call = startRadioCall();
  save();
  const offer = {};
  let lastReply = '« Ouais, j\'écoute. Qu\'est-ce que tu me proposes pour une position ? »';
  let finished = false;
  openPanel('📻 Négociation', (body) => {
    body.appendChild(el('div', 'radio-reply', lastReply));
    if (finished) { body.appendChild(button('Fermer', closePanel, 'primary')); return; }
    body.appendChild(el('div', 'hint', `Propositions restantes : ${call.triesLeft}. Ajoute des marchandises de ton sac et de tes coffres.`));
    const ids = Object.keys(ITEMS).filter(id => !ITEMS[id].weapon && have(id) > 0);
    if (!ids.length) body.appendChild(el('div', 'hint', 'Tu n\'as rien à proposer.'));
    for (const id of ids) {
      const line = el('div', 'offer');
      const n = offer[id] || 0;
      line.innerHTML = `<span>${ITEMS[id].icon} ${ITEMS[id].name} <small>(${have(id)})</small></span>`;
      const ctr = el('div', 'stepper');
      ctr.appendChild(button('−', () => { offer[id] = Math.max(0, n - 1); refresh(); }, 'small'));
      ctr.appendChild(el('b', '', String(n)));
      ctr.appendChild(button('+', () => { offer[id] = Math.min(have(id), n + 1); refresh(); }, 'small'));
      ctr.appendChild(button('+5', () => { offer[id] = Math.min(have(id), n + 5); refresh(); }, 'small'));
      line.appendChild(ctr);
      body.appendChild(line);
    }
    const clean = Object.fromEntries(Object.entries(offer).filter(([, n]) => n > 0));
    body.appendChild(button('Proposer', () => {
      if (!Object.keys(clean).length) { toast('Ajoute au moins une marchandise'); return; }
      const res = judgeOffer(call, clean);
      lastReply = res.text;
      if (res.ok) { finished = true; toast(`Nouveau raid sur ta carte : ${res.raid.name}`, 3500); }
      else if (call.triesLeft <= 0) finished = true;
      save(); refresh();
    }, 'primary'));
  }, { noClose: false });
}

// --- Menu ------------------------------------------------------------
let versionTaps = 0;
export function openMenu() {
  openPanel('⚙️ Menu', (body) => {
    const st = S.stats;
    body.appendChild(el('div', 'item-info', `Zombies et pillards éliminés : <b>${st.kills}</b><br>Raids terminés : <b>${st.raidsDone}</b><br>Hordes subies : <b>${st.hordes}</b><br>Morts : <b>${st.deaths}</b>`));
    const row = el('div', 'col');
    row.appendChild(button('❓ Comment jouer', showHelp));
    row.appendChild(button('📲 Installer sur l\'écran d\'accueil', () => dialog('Installer', "Dans Safari, touche le bouton Partager (carré avec une flèche), puis « Sur l'écran d'accueil ». Le jeu s'ouvrira en plein écran, et ta sauvegarde sera protégée : Safari peut effacer les données d'un site non visité depuis 7 jours, mais pas celles d'une appli installée.")));
    row.appendChild(button('💾 Exporter ma sauvegarde', () => {
      const code = exportSave();
      openPanel('💾 Exporter', (b) => {
        b.appendChild(el('div', 'hint', 'Copie ce code et garde-le dans tes notes. Il permet de restaurer ta partie.'));
        const ta = el('textarea', 'code'); ta.value = code; ta.readOnly = true; b.appendChild(ta);
        b.appendChild(button('Copier', async () => {
          try { await navigator.clipboard.writeText(code); toast('Code copié'); } catch { ta.select(); toast('Sélectionne et copie le texte'); }
        }, 'primary'));
      }, { small: true });
    }));
    row.appendChild(button('📥 Importer une sauvegarde', () => {
      openPanel('📥 Importer', (b) => {
        b.appendChild(el('div', 'hint', 'Colle ici un code exporté. Ta partie actuelle sera remplacée.'));
        const ta = el('textarea', 'code'); b.appendChild(ta);
        b.appendChild(button('Importer', () => {
          try { importSave(ta.value); location.reload(); } catch (e) { toast('Code invalide'); }
        }, 'primary'));
      }, { small: true });
    }));
    row.appendChild(button('🗑️ Recommencer de zéro', () => confirm('Effacer définitivement ta partie ?', () => {
      window.__noSave = true; resetSave(); location.reload();
    }), 'danger'));
    body.appendChild(row);
    const ver = el('div', 'version', `Dernier Refuge · prototype v1${S.debug ? ' · mode accéléré ×' + CONFIG.time.debugSpeed : ''}`);
    ver.onclick = () => {
      if (++versionTaps >= 5) { versionTaps = 0; S.debug = !S.debug; save(); toast(S.debug ? `Mode accéléré activé (×${CONFIG.time.debugSpeed})` : 'Mode accéléré désactivé'); refresh(); }
    };
    body.appendChild(ver);
  });
}

export function showHelp() {
  openPanel('❓ Comment jouer', (body) => {
    body.appendChild(el('div', 'help', `
      <p><b>Bouge</b> avec le pouce gauche, <b>agis</b> avec le gros bouton à droite : frapper, couper, miner, cueillir, fouiller, parler. Maintiens-le pour enchaîner les coups.</p>
      <p><b>Survis</b> : ❤️ vie, 🍖 faim, 💧 soif. Elles ne baissent que quand tu joues. À zéro de faim ou de soif, tu perds de la vie.</p>
      <p><b>Récolte</b> autour de ta base, puis sors par la flèche verte pour aller en forêt, à la carrière ou au village. Chaque trajet coûte un peu de faim et de soif.</p>
      <p><b>Fabrique</b> (🔨) une hachette et une pioche, puis <b>construis</b> (🏗️) un feu, un coffre et un établi. Les armes s'usent : prévois-en assez.</p>
      <p><b>Hordes</b> : tous les deux jours réels, une horde attaque ta base. Si tu es absent, tes murs et pièges se défendent seuls. Tes coffres ne sont jamais pillés.</p>
      <p><b>Raids</b> : après l'établi, un colporteur passe t'indiquer des repaires de pillards. Force la porte, élimine-les et vide les caisses. Une radio permet de négocier des raids bonus une fois par jour.</p>
      <p><b>Mort</b> : tu reviens à la base. Ton sac reste là où tu es tombé, tu peux aller le récupérer.</p>`));
    body.appendChild(button("C'est parti", closePanel, 'primary'));
  });
}

// --- Écrans spéciaux -------------------------------------------------
export function deathScreen(zoneName, hadItems, onContinue) {
  dialog('☠️ Tu es mort', `Tu reprends connaissance à ta base.${hadItems ? `<br><br>Ton sac est resté sur place : <b>${zoneName}</b>. Va le récupérer avant de mourir à nouveau, sinon il sera perdu.` : ''}`,
    [{ label: 'Continuer', act: onContinue }], { noCancel: true, noClose: true });
}

export function hordeReport(r) {
  if (!r) return;
  setTimeout(() => {
    const names = (r.destroyedTypes || []).map(t => BUILDINGS[t].name.toLowerCase());
    let txt = `Horde n°${r.index} : ${r.count} zombies.<br>`;
    if (r.auto) {
      txt += `Tes pièges en ont tué ${r.trapKills}.<br>`;
      txt += names.length ? `Détruit : ${names.join(', ')}.<br>` : 'Aucune construction détruite.<br>';
      if (r.damaged) txt += `${r.damaged} construction(s) abîmée(s) : répare-les avec 🏗️ → Réparer.<br>`;
    } else {
      txt += `Tu en as éliminé ${r.killedByYou}, tes pièges ${r.trapKills}.<br>`;
      txt += names.length ? `Détruit : ${names.join(', ')}.<br>` : 'Aucune construction détruite.<br>';
    }
    txt += 'Tes coffres sont intacts.<br><br>Prochaine horde dans ' + fmtDuration(S.horde.next - now()) + '.';
    dialog('🧟 Rapport de horde', txt, [], { cancelLabel: 'OK' });
  }, 450);
}

let cineSkip = null;
export function cinematicStart(report, onSkip) {
  cineSkip = onSkip;
  const c = $('#cine');
  c.querySelector('.cine-text').textContent = `Pendant ton absence… la horde n°${report.index} (${report.count} zombies) a frappé ta base.`;
  c.classList.add('show');
}

export function cinematicEnd() { $('#cine').classList.remove('show'); cineSkip = null; }

// ---------------------------------------------------------------------
// Contrôles tactiles
// ---------------------------------------------------------------------
export function initControls() {
  // Joystick
  const zone = $('#joy-zone'), base = $('#joy-base'), knob = $('#joy-knob');
  let joyId = null, cx = 0, cy = 0;
  const R = 55;
  const startJoy = (id, x, y) => {
    joyId = id; cx = x; cy = y;
    base.style.left = x + 'px'; base.style.top = y + 'px'; base.classList.add('on');
    knob.style.transform = 'translate(-50%,-50%)';
  };
  const moveJoy = (x, y) => {
    let dx = x - cx, dy = y - cy;
    const d = Math.hypot(dx, dy);
    if (d > R) { dx = dx / d * R; dy = dy / d * R; }
    knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
    const m = Math.min(1, d / R);
    input.jx = d > 6 ? dx / R : 0; input.jy = d > 6 ? dy / R : 0;
    if (m < 0.15) input.jx = input.jy = 0;
  };
  const endJoy = () => { joyId = null; input.jx = input.jy = 0; base.classList.remove('on'); };
  zone.addEventListener('touchstart', e => { e.preventDefault(); const t = e.changedTouches[0]; if (joyId === null) startJoy(t.identifier, t.clientX, t.clientY); }, { passive: false });
  zone.addEventListener('touchmove', e => { e.preventDefault(); for (const t of e.changedTouches) if (t.identifier === joyId) moveJoy(t.clientX, t.clientY); }, { passive: false });
  const tEnd = e => { for (const t of e.changedTouches) if (t.identifier === joyId) endJoy(); };
  zone.addEventListener('touchend', tEnd); zone.addEventListener('touchcancel', tEnd);
  // Souris (tests sur ordinateur)
  zone.addEventListener('mousedown', e => { startJoy('m', e.clientX, e.clientY); });
  window.addEventListener('mousemove', e => { if (joyId === 'm') moveJoy(e.clientX, e.clientY); });
  window.addEventListener('mouseup', () => { if (joyId === 'm') endJoy(); });

  // Bouton d'action
  const act = $('#action');
  const press = e => { e.preventDefault(); input.action = true; input.actionPressed = true; act.classList.add('down'); };
  const release = e => { e.preventDefault(); input.action = false; act.classList.remove('down'); };
  act.addEventListener('touchstart', press, { passive: false });
  act.addEventListener('touchend', release, { passive: false });
  act.addEventListener('touchcancel', release, { passive: false });
  act.addEventListener('mousedown', press); act.addEventListener('mouseup', release); act.addEventListener('mouseleave', release);

  // Changer d'arme : passe à la suivante du sac (ou poings)
  $('#weapon-btn').onclick = () => {
    const bag = S.player.bag;
    const weapons = bag.map((s, i) => ITEMS[s.id].weapon ? i : -1).filter(i => i >= 0);
    if (!weapons.length) { toast('Aucune arme dans ton sac. Fabrique-en une avec 🔨.'); return; }
    const cur = weapons.indexOf(S.player.weapon);
    S.player.weapon = cur + 1 >= weapons.length ? -1 : weapons[cur + 1];
    const w = equipped();
    toast(w ? `${ITEMS[w.id].icon} ${ITEMS[w.id].name}` : '✊ Mains nues', 1000);
    refreshHud();
  };

  $('#btn-bag').onclick = openBag;
  $('#btn-craft').onclick = () => openCraft();
  $('#btn-build').onclick = openBuild;
  $('#btn-map').onclick = openMap;
  $('#btn-menu').onclick = openMenu;
  $('#buildbar .done').onclick = () => exitBuildMode();
  $('#cine .skip').onclick = () => { const f = cineSkip; cinematicEnd(); f && f(); };
  $('#panel').addEventListener('click', e => { if (e.target.id === 'panel' && currentPanel && !$('#panel .sheet .close')?.hidden) closePanel(); });

  // Construction : glisser pour déplacer la vue, toucher pour placer
  const canvasLayer = $('#game');
  let ptr = null;
  canvasLayer.addEventListener('pointerdown', e => {
    if (!document.body.classList.contains('building')) return;
    ptr = { id: e.pointerId, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, moved: false };
  });
  canvasLayer.addEventListener('pointermove', e => {
    if (!ptr || e.pointerId !== ptr.id) return;
    const dx = e.clientX - ptr.x, dy = e.clientY - ptr.y;
    if (Math.hypot(e.clientX - ptr.sx, e.clientY - ptr.sy) > 10) ptr.moved = true;
    if (ptr.moved) { const dpr = scene.game.registry.get('dpr') || 1; scene.panCamera(dx * dpr, dy * dpr); }
    ptr.x = e.clientX; ptr.y = e.clientY;
  });
  canvasLayer.addEventListener('pointerup', e => {
    if (!ptr || e.pointerId !== ptr.id) return;
    if (!ptr.moved) {
      if (scene.buildMode && scene.buildMode.repair) repairTap(e.clientX, e.clientY);
      else scene.buildTap(e.clientX, e.clientY);
    }
    ptr = null;
  });

  // Clavier (tests sur ordinateur)
  const keys = {};
  const upd = () => {
    if (joyId !== null) return;
    input.jx = (keys.d || keys.arrowright ? 1 : 0) - (keys.q || keys.a || keys.arrowleft ? 1 : 0);
    input.jy = (keys.s || keys.arrowdown ? 1 : 0) - (keys.z || keys.w || keys.arrowup ? 1 : 0);
    const m = Math.hypot(input.jx, input.jy); if (m > 1) { input.jx /= m; input.jy /= m; }
  };
  window.addEventListener('keydown', e => {
    if (e.target.tagName === 'TEXTAREA') return;
    const k = e.key.toLowerCase(); keys[k] = true; upd();
    if (k === ' ' && !e.repeat) { input.action = true; input.actionPressed = true; }
  });
  window.addEventListener('keyup', e => { const k = e.key.toLowerCase(); keys[k] = false; upd(); if (k === ' ') input.action = false; });
}
