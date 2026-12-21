// Scène Phaser : affiche une zone (base, forêt, carrière, village, raid)
// et gère déplacements, combat, récolte, ennemis, hordes et cinématique.
import { CONFIG, ITEMS, BUILDINGS, ZONES, NODES, ENEMIES, LOOT, RAID, FISTS, HAND_HARVEST } from './config.js';
import { S, tickClock, speed, nightFactor, isNight, give, equipped, wear, count, removeFrom, save, now } from './state.js';
import { GRID, BASE_PLOT, updateTimers, survivalTick, hordeSize, resolveHorde, endLiveHorde, rollLoot, die, pickSac,
  talkToVisitor, structureAt, canPlace, place, demolish } from './game.js';
import { makeTextures } from './textures.js';
import * as UI from './ui.js';

export const input = { jx: 0, jy: 0, action: false, actionPressed: false };

function seeded(seed) {
  let s = seed >>> 0 || 1;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

export class WorldScene extends Phaser.Scene {
  constructor() { super('World'); }

  preload() {}

  create(data = {}) {
    if (!this.textures.exists('player')) makeTextures(this);
    UI.setScene(this);
    this.zone = S.zone;
    this.zdef = ZONES[this.zone];
    this.size = this.zdef.size;
    this.cinematic = !!data.cinematic;
    this.rand = Math.random;

    this.physics.world.setBounds(0, 0, this.size, this.size);
    this.add.tileSprite(-800, -800, this.size + 1600, this.size + 1600, this.zdef.ground).setOrigin(0).setDepth(-10);

    this.solids = this.physics.add.staticGroup();
    this.zombieWalls = this.physics.add.staticGroup(); // portails : bloquent les zombies, pas toi
    this.enemies = this.physics.add.group();
    this.bullets = this.physics.add.group();
    this.interactables = []; // { x, y, r, label, use(), sprite, hold?, kind }
    this.structSprites = new Map();
    this.hpGfx = this.add.graphics().setDepth(50);
    this.fxGfx = this.add.graphics().setDepth(51);
    this.lastAttack = 0;
    this.saveTimer = 0;
    this.timerAcc = 900;
    this.dead = false;
    this.liveHorde = null;
    this.trapSprites = [];

    // Point d'apparition : en bas de la carte
    this.spawn = this.zone === 'base'
      ? { x: (BASE_PLOT.x0 + BASE_PLOT.x1 + 1) / 2 * GRID, y: (BASE_PLOT.y1 + 1) * GRID + 100 }
      : { x: this.size / 2, y: this.size - 110 };

    if (this.zone === 'base') this.buildBase();
    else if (this.zone === 'raid') this.buildRaid();
    else this.buildWild();

    // Sortie
    if (!this.cinematic) {
      const ex = this.add.image(this.spawn.x, this.spawn.y + 40, 'sortie').setDepth(-5);
      this.tweens.add({ targets: ex, alpha: 0.6, duration: 900, yoyo: true, repeat: -1 });
      this.interactables.push({ x: ex.x, y: ex.y, r: 30, label: this.zone === 'base' ? 'Carte' : 'Partir', kind: 'exit',
        use: () => UI.openMap() });
    }

    // Sac perdu
    if (S.sac && S.sac.zone === this.zone && (this.zone !== 'raid' || S.sac.raidId === S.currentRaid) && !this.cinematic) {
      const sac = this.add.image(S.sac.x, S.sac.y, 'sac').setDepth(2);
      this.tweens.add({ targets: sac, y: sac.y - 4, duration: 600, yoyo: true, repeat: -1 });
      const it = { x: sac.x, y: sac.y, r: 18, label: 'Ton sac', kind: 'sac', sprite: sac, use: () => {
        const left = pickSac();
        UI.toast(left ? 'Sac partiellement récupéré : ton sac est plein.' : 'Tu as récupéré ton sac !');
        if (!left) { sac.destroy(); this.removeInteractable(it); }
        UI.refresh();
      } };
      this.interactables.push(it);
    }

    // Joueur
    const p = S.pos && S.pos.zone === this.zone ? S.pos : this.spawn;
    this.player = this.physics.add.image(p.x, p.y, 'player').setDepth(10);
    this.player.body.setCircle(12, 12, 12);
    this.player.setCollideWorldBounds(true);
    if (this.cinematic) this.player.setVisible(false).body.enable = false;

    this.physics.add.collider(this.player, this.solids);
    this.physics.add.collider(this.enemies, this.solids, (e, w) => this.enemyHitsWall(e, w));
    this.physics.add.collider(this.enemies, this.zombieWalls, (e, w) => this.enemyHitsWall(e, w));
    this.physics.add.collider(this.enemies, this.enemies);
    this.physics.add.collider(this.player, this.enemies);
    this.physics.add.collider(this.bullets, this.solids, b => b.destroy());
    this.physics.add.overlap(this.bullets, this.player, (pl, b) => { b.destroy(); this.hurtPlayer(b.getData('dmg')); });

    // Caméra
    const cam = this.cameras.main;
    cam.setBounds(0, 0, this.size, this.size);
    cam.setBackgroundColor('#1c2414');
    this.applyZoom();
    if (!this.cinematic) cam.startFollow(this.player, true, 0.15, 0.15);
    cam.fadeIn(300);

    // Nuit
    this.night = this.add.image(0, 0, 'nuit').setDepth(100).setDisplaySize(2600, 2600);

    // Fantôme de construction
    this.ghost = this.add.image(0, 0, 'ghost').setDepth(60).setVisible(false);
    this.buildMode = null;

    if (this.cinematic) this.playCinematic(data.report);
    else {
      // Une horde en direct interrompue (appli fermée) est résolue automatiquement
      if (S.horde.live) { S.horde.live = false; S.horde.report = resolveHorde(); }
      if (this.zone === 'base' && S.horde.report && !S.horde.report.seen) {
        this.time.delayedCall(50, () => this.scene.restart({ cinematic: true, report: S.horde.report }));
        return;
      }
    }

    UI.enterZone(this.zone, this.cinematic);
    S.pos = null;
  }

  applyZoom() {
    const cam = this.cameras.main;
    const dpr = this.game.registry.get('dpr') || 1;
    const cssMin = Math.min(this.scale.width, this.scale.height) / dpr;
    const z = Phaser.Math.Clamp(cssMin / 400, 0.85, 1.6);
    cam.setZoom(z * dpr);
    if (this.cinematic) {
      const plotW = (BASE_PLOT.x1 - BASE_PLOT.x0 + 1) * GRID + 260;
      cam.setZoom(Math.min(this.scale.width, this.scale.height * 0.76) / plotW);
    }
  }

  // ------------------------------------------------------------------
  // Génération des zones
  // ------------------------------------------------------------------
  free(x, y, r, list) {
    if (Math.hypot(x - this.spawn.x, y - this.spawn.y) < 160) return false;
    return list.every(o => Math.hypot(o.x - x, o.y - y) > o.r + r + 8);
  }

  scatter(n, r, list, rnd = this.rand, margin = 60, area = null) {
    const pts = [];
    for (let i = 0, tries = 0; i < n && tries < n * 40; tries++) {
      const x = area ? area.x + rnd() * area.w : margin + rnd() * (this.size - 2 * margin);
      const y = area ? area.y + rnd() * area.h : margin + rnd() * (this.size - 2 * margin);
      if (this.free(x, y, r, list)) { const p = { x, y, r }; list.push(p); pts.push(p); i++; }
    }
    return pts;
  }

  addNode(type, x, y) {
    const d = NODES[type];
    const sp = d.solid ? this.solids.create(x, y, d.tex) : this.add.image(x, y, d.tex);
    sp.setDepth(d.solid ? 20 + y / 10000 : 1);
    if (d.solid) { sp.body.setCircle(d.r, sp.width / 2 - d.r, sp.height / 2 - d.r); }
    const node = { x, y, r: d.r || 14, kind: 'node', type, hp: d.hp, uses: d.uses || 1, sprite: sp, def: d };
    node.label = d.label || (d.kind === 'bois' ? 'Couper' : 'Miner');
    node.harvest = true;
    this.interactables.push(node);
    return node;
  }

  addDeco(tex, x, y, solid, bodyW, bodyH) {
    if (solid) {
      const sp = this.solids.create(x, y, tex).setDepth(19);
      if (bodyW) { sp.body.setSize(bodyW, bodyH); }
      return sp;
    }
    return this.add.image(x, y, tex).setDepth(0);
  }

  spawnEnemy(type, x, y, extra = {}) {
    const d = ENEMIES[type];
    const e = this.enemies.create(x, y, d.tex).setDepth(9);
    const r = type === 'costaud' ? 17 : 12;
    e.body.setCircle(r, e.width / 2 - r, e.height / 2 - r);
    e.setCollideWorldBounds(true);
    e.setData({ type, def: d, hp: extra.hp || d.hp, maxHp: extra.hp || d.hp, cd: 0, wanderAt: 0, aggro: false, ...extra });
    return e;
  }

  buildWild() {
    const L = [];
    const z = this.zone;
    const night = isNight();
    const n = (k) => Math.round(k * (this.size / 1800) ** 2);
    if (z === 'foret') {
      this.scatter(n(5), 30, L).forEach(p => this.addNode('flaque', p.x, p.y));
      this.scatter(n(75), 26, L).forEach(p => this.addNode('arbre', p.x, p.y));
      this.scatter(n(7), 20, L).forEach(p => this.addNode('rocher', p.x, p.y));
      this.scatter(n(14), 14, L).forEach(p => this.addNode('buisson', p.x, p.y));
      this.scatter(n(12), 10, L).forEach(p => this.addNode('champi', p.x, p.y));
      this.scatter(n(16), 12, L).forEach(p => this.addNode('herbes', p.x, p.y));
      this.scatter(5, 20, L).forEach(p => this.spawnEnemy('zombie', p.x, p.y));
      if (night) this.scatter(3, 20, L).forEach(p => this.spawnEnemy('rapide', p.x, p.y));
    } else if (z === 'carriere') {
      this.scatter(2, 50, L).forEach(p => this.addDeco('voiture', p.x, p.y, true, 80, 36));
      this.scatter(3, 30, L).forEach(p => this.addNode('flaque', p.x, p.y));
      this.scatter(n(38), 22, L).forEach(p => this.addNode('rocher', p.x, p.y));
      this.scatter(n(16), 20, L).forEach(p => this.addNode('ferraille', p.x, p.y));
      this.scatter(n(8), 26, L).forEach(p => this.addNode('arbre', p.x, p.y));
      this.scatter(n(8), 12, L).forEach(p => this.addNode('herbes', p.x, p.y));
      this.scatter(9, 20, L).forEach(p => this.spawnEnemy('zombie', p.x, p.y));
      this.scatter(1, 20, L).forEach(p => this.spawnEnemy('costaud', p.x, p.y));
      if (night) this.scatter(4, 20, L).forEach(p => this.spawnEnemy('rapide', p.x, p.y));
    } else if (z === 'village') {
      this.buildHouses(L);
      this.scatter(4, 50, L).forEach(p => this.addDeco('voiture', p.x, p.y, true, 80, 36));
      this.scatter(2, 30, L).forEach(p => this.addNode('flaque', p.x, p.y));
      this.scatter(n(16), 26, L).forEach(p => this.addNode('arbre', p.x, p.y));
      this.scatter(n(6), 14, L).forEach(p => this.addNode('buisson', p.x, p.y));
      this.scatter(n(8), 20, L).forEach(p => this.addNode('ferraille', p.x, p.y));
      this.scatter(12, 20, L).forEach(p => this.spawnEnemy('zombie', p.x, p.y));
      this.scatter(3, 20, L).forEach(p => this.spawnEnemy('costaud', p.x, p.y));
      if (night) this.scatter(5, 20, L).forEach(p => this.spawnEnemy('rapide', p.x, p.y));
    }
  }

  // Maisons du village : murs de 32 px avec une ouverture, deux caisses dedans
  buildHouses(L) {
    const T = 32;
    for (let h = 0, tries = 0; h < 6 && tries < 200; tries++) {
      const w = 6 + Math.floor(this.rand() * 3), hh = 5 + Math.floor(this.rand() * 2);
      const x = 120 + this.rand() * (this.size - 240 - w * T), y = 120 + this.rand() * (this.size - 400 - hh * T);
      const cx = x + w * T / 2, cy = y + hh * T / 2, r = Math.max(w, hh) * T / 2 + 30;
      if (!this.free(cx, cy, r, L)) continue;
      L.push({ x: cx, y: cy, r });
      this.add.tileSprite(x, y, w * T, hh * T, 'sol_maison').setOrigin(0).setDepth(-4);
      const doorSide = Math.floor(this.rand() * 4), doorPos = 2 + Math.floor(this.rand() * (Math.min(w, hh) - 3));
      for (let i = 0; i < w; i++) for (let j = 0; j < hh; j++) {
        const edge = i === 0 || j === 0 || i === w - 1 || j === hh - 1;
        if (!edge) continue;
        const door = (doorSide === 0 && j === hh - 1 && (i === doorPos || i === doorPos + 1)) ||
          (doorSide === 1 && j === 0 && (i === doorPos || i === doorPos + 1)) ||
          (doorSide === 2 && i === 0 && (j === doorPos || j === doorPos + 1)) ||
          (doorSide === 3 && i === w - 1 && (j === doorPos || j === doorPos + 1));
        if (door) continue;
        this.solids.create(x + i * T + T / 2, y + j * T + T / 2, 'mur_maison').setDepth(18);
      }
      for (let c = 0; c < 2; c++) {
        const crx = x + T * (1.5 + this.rand() * (w - 3)), cry = y + T * (1.5 + this.rand() * (hh - 3));
        this.addCrate(crx, cry, LOOT.maison, 1);
      }
      h++;
    }
  }

  addCrate(x, y, table, factor, state) {
    const opened = state && state.opened;
    const sp = this.add.image(x, y, opened ? 'caisseouverte' : 'caisse').setDepth(3);
    if (opened) return;
    const it = { x, y, r: 16, label: 'Fouiller', kind: 'crate', sprite: sp, use: () => {
      const loot = rollLoot(table, factor);
      if (!Object.keys(loot).length) loot.fibre = 1;
      const got = [];
      for (const [id, n] of Object.entries(loot)) { const lost = give(id, n); got.push(`${ITEMS[id].icon} ${n - lost}`); if (lost) UI.toast(`Sac plein : ${lost} ${ITEMS[id].name} perdu(s)`); }
      UI.toast(`Butin : ${got.join('  ')}`);
      sp.setTexture('caisseouverte');
      if (state) state.opened = true;
      this.removeInteractable(it);
      this.checkRaidDone();
      UI.refresh();
    } };
    this.interactables.push(it);
  }

  // ------------------------------------------------------------------
  // Base
  // ------------------------------------------------------------------
  buildBase() {
    const L = [];
    const plot = { x: BASE_PLOT.x0 * GRID, y: BASE_PLOT.y0 * GRID, w: (BASE_PLOT.x1 - BASE_PLOT.x0 + 1) * GRID, h: (BASE_PLOT.y1 - BASE_PLOT.y0 + 1) * GRID };
    this.plot = plot;
    L.push({ x: plot.x + plot.w / 2, y: plot.y + plot.h / 2, r: plot.w / 2 + 70 });
    const g = this.add.graphics().setDepth(-6);
    g.fillStyle(0x4b5d36, 0.6).fillRect(plot.x, plot.y, plot.w, plot.h);
    g.lineStyle(2, 0xd9c27a, 0.35).strokeRect(plot.x, plot.y, plot.w, plot.h);
    // Ressources de départ autour de la base (repoussent à chaque retour)
    const rnd = seeded(1234);
    this.scatter(40, 26, L, rnd, 40).forEach((p, i) => {
      if (i < 6) this.addNode('arbre', p.x, p.y);
      else this.addDeco('arbre', p.x, p.y, true, 30, 30);
    });
    this.scatter(4, 20, L, rnd).forEach(p => this.addNode('rocher', p.x, p.y));
    this.scatter(4, 14, L, rnd).forEach(p => this.addNode('buisson', p.x, p.y));
    this.scatter(4, 12, L, rnd).forEach(p => this.addNode('herbes', p.x, p.y));
    this.addNode('flaque', plot.x + plot.w + 120, plot.y + plot.h / 2);

    const structs = this.cinematic && this.cineReport ? this.cineReport.snapshot : S.structures;
    for (const s of structs) this.addStructSprite(s);

    // Colporteur
    if (S.visitor.presentUntil && !this.cinematic) {
      const v = this.add.image(this.spawn.x + 70, this.spawn.y - 30, 'visiteur').setDepth(9).setAngle(-90);
      this.tweens.add({ targets: v, angle: -80, duration: 1200, yoyo: true, repeat: -1 });
      const it = { x: v.x, y: v.y, r: 16, label: 'Parler', kind: 'npc', sprite: v, use: () => {
        UI.dialog('Le colporteur',
          "« Salut, survivant. Je traîne sur les routes et j'entends des choses. Une bande de pillards s'est installée pas loin, avec un sacré stock. Je te donne la position, gratis. Tu me revaudras ça. »",
          [{ label: 'Prendre la position', act: () => {
            const raid = talkToVisitor();
            v.destroy(); this.removeInteractable(it);
            UI.toast(`Nouveau raid sur ta carte : ${raid.name}`);
            save();
          } }]);
      } };
      this.interactables.push(it);
    }
  }

  structPos(s) { return { x: s.gx * GRID + GRID / 2, y: s.gy * GRID + GRID / 2 }; }

  addStructSprite(s) {
    const def = BUILDINGS[s.type];
    const { x, y } = this.structPos(s);
    const tex = s.doneAt ? 'b_chantier' : 'b_' + s.type;
    let sp;
    if (s.doneAt || def.trap) sp = this.add.image(x, y, tex).setDepth(def.trap ? 1 : 15);
    else if (def.gate) sp = this.zombieWalls.create(x, y, tex).setDepth(15);
    else sp = this.solids.create(x, y, tex).setDepth(15);
    sp.setData('struct', s);
    const entry = { sprite: sp, s };
    if (s.doneAt) {
      entry.label = this.add.text(x, y, '', { fontFamily: 'system-ui, sans-serif', fontSize: '12px', color: '#fff', stroke: '#000', strokeThickness: 3 }).setOrigin(0.5).setDepth(16);
    }
    this.structSprites.set(s.id, entry);
    if (def.trap) this.trapSprites.push(entry);

    if (!this.cinematic && !s.doneAt) {
      let it = null;
      if (def.station) it = { label: def.station === 'feu' ? 'Cuisiner' : 'Établi', use: () => UI.openCraft(def.station) };
      else if (def.storage) it = { label: 'Coffre', use: () => UI.openStorage() };
      else if (def.collector) it = { label: 'Collecteur', use: () => {
        if (!s.stock) { UI.toast("Le collecteur est vide. Il se remplit avec le temps."); return; }
        const lost = give('eau', s.stock); const got = s.stock - lost; s.stock = lost;
        UI.toast(`+${got} 💧 eau potable`); UI.refresh();
      } };
      else if (def.radio) it = { label: 'Radio', use: () => UI.openRadio() };
      if (it) {
        Object.assign(it, { x, y, r: 24, kind: 'struct', sprite: sp, struct: s });
        entry.interact = it;
        this.interactables.push(it);
      }
    }
  }

  rebuildStructures() {
    for (const [, e] of this.structSprites) { e.sprite.destroy(); e.label?.destroy(); if (e.interact) this.removeInteractable(e.interact); }
    this.structSprites.clear(); this.trapSprites = [];
    for (const s of S.structures) this.addStructSprite(s);
  }

  destroyStruct(s) {
    S.structures = S.structures.filter(x => x !== s);
    const e = this.structSprites.get(s.id);
    if (e) {
      this.burst(e.sprite.x, e.sprite.y, 0x8b5a2b);
      e.sprite.destroy(); e.label?.destroy();
      if (e.interact) this.removeInteractable(e.interact);
      this.structSprites.delete(s.id);
      this.trapSprites = this.trapSprites.filter(t => t !== e);
    }
    if (this.liveHorde) this.liveHorde.destroyedTypes.push(s.type);
  }

  // Construction : appelé par l'interface
  setBuildMode(mode) {
    this.buildMode = mode;
    const cam = this.cameras.main;
    if (mode) { cam.stopFollow(); this.ghost.setVisible(false); }
    else { this.ghost.setVisible(false); cam.startFollow(this.player, true, 0.15, 0.15); }
  }

  panCamera(dx, dy) {
    const cam = this.cameras.main;
    cam.scrollX -= dx / cam.zoom; cam.scrollY -= dy / cam.zoom;
  }

  // Coordonnées écran (px CSS) -> monde
  screenToWorld(cssX, cssY) {
    const dpr = this.game.registry.get('dpr') || 1;
    return this.cameras.main.getWorldPoint(cssX * dpr, cssY * dpr);
  }

  buildTap(cssX, cssY) {
    if (!this.buildMode) return;
    const w = this.screenToWorld(cssX, cssY);
    const gx = Math.floor(w.x / GRID), gy = Math.floor(w.y / GRID);
    this.ghost.setPosition(gx * GRID + GRID / 2, gy * GRID + GRID / 2).setVisible(true);
    if (this.buildMode.demolish) {
      const s = structureAt(gx, gy);
      if (!s) { UI.toast('Rien à démolir ici'); return; }
      UI.confirm(`Démolir ${BUILDINGS[s.type].name.toLowerCase()} ? Tu récupères la moitié des matériaux.`, () => {
        const err = demolish(s);
        if (err) { UI.toast(err); return; }
        this.rebuildStructures(); UI.refresh(); save();
      });
      return;
    }
    const type = this.buildMode.type;
    const err = canPlace(type, gx, gy);
    if (err) { UI.toast(err); this.ghost.setTint(0xff5555); return; }
    // Ne pas construire sur le joueur
    const px = Math.floor(this.player.x / GRID), py = Math.floor(this.player.y / GRID);
    if (px === gx && py === gy && (BUILDINGS[type].solid || BUILDINGS[type].gate === undefined && !BUILDINGS[type].trap)) {
      UI.toast('Tu es sur cette case, décale-toi'); return;
    }
    this.ghost.clearTint();
    const s = place(type, gx, gy);
    this.addStructSprite(s);
    UI.toast(s.doneAt ? `${BUILDINGS[type].name} en construction…` : `${BUILDINGS[type].name} construit`);
    UI.refresh(); save();
  }

  // ------------------------------------------------------------------
  // Raid
  // ------------------------------------------------------------------
  buildRaid() {
    const raid = S.raids.find(r => r.id === S.currentRaid);
    this.raid = raid;
    if (!raid) { this.buildWild(); return; }
    const rnd = seeded(raid.seed);
    const T = 32, W = 16, H = 13;
    const x0 = Math.round(this.size / 2 - W * T / 2), y0 = Math.round(this.size / 2 - H * T / 2 - 120);
    const doorI = Math.floor(W / 2) - 1;
    const L = [{ x: x0 + W * T / 2, y: y0 + H * T / 2, r: W * T / 2 + 60 }];
    this.compound = { x: x0, y: y0, w: W * T, h: H * T };

    if (!raid.state) {
      // Première visite : on fige la disposition
      const st = { doorHp: RAID.doorHp, crates: [], enemies: [], traps: [] };
      for (let c = 0; c < RAID.crates; c++) st.crates.push({ x: x0 + T * (2 + c * ((W - 4) / (RAID.crates - 1))), y: y0 + T * 2, opened: false });
      const inside = () => ({ x: x0 + T * (2 + rnd() * (W - 4)), y: y0 + T * (3.5 + rnd() * (H - 6)) });
      for (let i = 0; i < RAID.pillards; i++) st.enemies.push({ type: 'pillard', ...inside(), hp: ENEMIES.pillard.hp });
      for (let i = 0; i < RAID.tireurs; i++) st.enemies.push({ type: 'tireur', x: x0 + T * (2 + rnd() * (W - 4)), y: y0 + T * (2 + rnd() * 3), hp: ENEMIES.tireur.hp });
      for (let i = 0; i < RAID.traps; i++) {
        const outside = i < 2;
        st.traps.push(outside ? { x: x0 + (doorI + rnd() * 2) * T, y: y0 + H * T + 40 + rnd() * 60 } : inside());
      }
      for (let i = 0; i < RAID.zombiesOutside; i++) {
        const a = rnd() * Math.PI * 2;
        st.enemies.push({ type: 'zombie', x: this.size / 2 + Math.cos(a) * 420, y: y0 + H * T / 2 + Math.sin(a) * 420 + 150, hp: ENEMIES.zombie.hp });
      }
      raid.state = st;
    }
    const st = raid.state;

    this.add.tileSprite(x0, y0, W * T, H * T, 'sol_maison').setOrigin(0).setDepth(-4);
    for (let i = 0; i < W; i++) for (let j = 0; j < H; j++) {
      if (!(i === 0 || j === 0 || i === W - 1 || j === H - 1)) continue;
      if (j === H - 1 && (i === doorI || i === doorI + 1)) continue;
      this.solids.create(x0 + i * T + T / 2, y0 + j * T + T / 2, 'mur_raid').setDepth(18);
    }
    // Porte
    if (st.doorHp > 0) {
      const door = this.solids.create(x0 + doorI * T + T, y0 + (H - 1) * T + T / 2, 'porte_raid').setDepth(18);
      const it = { x: door.x, y: door.y, r: 34, label: 'Forcer la porte', kind: 'door', sprite: door, hp: st.doorHp, maxHp: RAID.doorHp };
      it.onHit = (dmg) => {
        st.doorHp -= dmg; it.hp = st.doorHp;
        this.cameras.main.shake(80, 0.003);
        if (st.doorHp <= 0) { this.burst(door.x, door.y, 0x6d4c2c); door.destroy(); this.removeInteractable(it); UI.toast('La porte a cédé !'); this.alertAll(); }
      };
      this.interactables.push(it);
    }
    for (const c of st.crates) this.addCrate(c.x, c.y, LOOT.raid, raid.lootFactor, c);
    for (const t of st.traps) {
      const sp = this.add.image(t.x, t.y, 'pointes').setDepth(1);
      this.raidTraps = this.raidTraps || [];
      this.raidTraps.push({ sprite: sp, x: t.x, y: t.y, cd: 0 });
    }
    st.enemies.forEach((e, i) => { if (e.hp > 0) this.spawnEnemy(e.type, e.x, e.y, { hp: e.hp, raidIndex: i, home: { x: e.x, y: e.y } }).setData('maxHp', ENEMIES[e.type].hp); });
    // Décor
    this.scatter(30, 26, L, rnd, 40).forEach(p => this.addDeco('arbre', p.x, p.y, true, 30, 30));
    this.scatter(3, 50, L, rnd).forEach(p => this.addDeco('voiture', p.x, p.y, true, 80, 36));
  }

  alertAll() { this.enemies.getChildren().forEach(e => e.setData('aggro', true)); }

  checkRaidDone() {
    if (!this.raid || !this.raid.state) return;
    if (this.raid.state.crates.every(c => c.opened) && !this.raid.done) {
      this.raid.done = true;
      UI.toast(`${this.raid.name} est vidé ! Rentre à la base avec ton butin.`, 4000);
    }
  }

  saveRaidState() {
    if (!this.raid || !this.raid.state) return;
    const st = this.raid.state;
    st.enemies.forEach(e => { e.hp = 0; });
    this.enemies.getChildren().forEach(e => {
      const i = e.getData('raidIndex');
      if (i !== undefined) st.enemies[i].hp = e.getData('hp');
    });
    if (this.raid.done) { S.raids = S.raids.filter(r => r !== this.raid); S.stats.raidsDone++; }
  }

  // ------------------------------------------------------------------
  // Boucle
  // ------------------------------------------------------------------
  update(time, delta) {
    const realDt = tickClock();
    const dt = Math.min(delta, 100) / 1000;

    if (this.cinematic) { this.updateNight(); return; }
    if (this.dead) return;

    survivalTick(realDt * speed());

    // Événements temps réel (une fois par seconde)
    this.timerAcc += delta;
    if (this.timerAcc > 1000) {
      this.timerAcc = 0;
      const events = updateTimers({ atBase: this.zone === 'base', live: !document.hidden });
      for (const ev of events) this.handleEvent(ev);
      this.updateChantiers();
      UI.refreshHud();
    }

    this.updatePlayer(dt, time);
    this.updateEnemies(time);
    this.updateTraps(time);
    this.updateNight();
    this.drawBars();

    if (S.player.hp <= 0) this.onDeath();

    this.saveTimer += delta;
    if (this.saveTimer > 10000) { this.saveTimer = 0; save(); }
  }

  handleEvent(ev) {
    if (ev.type === 'built') { this.rebuildStructures(); UI.toast(ev.text); }
    else if (ev.type === 'visitor') { UI.toast(ev.text, 4000); if (this.zone === 'base') this.restartHere(); }
    else if (ev.type === 'hordeLive') this.startLiveHorde();
    else if (ev.type === 'hordeAuto') {
      UI.toast(ev.text, 4000);
      if (this.zone === 'base') this.restartHere();
    } else UI.toast(ev.text);
  }

  restartHere() {
    S.pos = { zone: this.zone, x: this.player.x, y: this.player.y };
    this.scene.restart({});
  }

  updateChantiers() {
    for (const [, e] of this.structSprites) {
      if (e.label && e.s.doneAt) e.label.setText('⏳ ' + UI.fmtLeft(e.s.doneAt - now()));
    }
  }

  updateNight() {
    const f = nightFactor();
    this.night.setAlpha(f * 0.92);
    const c = this.cinematic ? this.cameras.main.midPoint : this.player;
    this.night.setPosition(c.x, c.y);
  }

  updatePlayer(dt, time) {
    const pl = this.player;
    if (this.buildMode) { pl.setVelocity(0, 0); return; }
    const { jx, jy } = input;
    const sp = CONFIG.player.speed * (S.player.hp < 25 ? 0.8 : 1);
    pl.setVelocity(jx * sp, jy * sp);
    if (Math.hypot(jx, jy) > 0.15) pl.setRotation(Math.atan2(jy, jx));

    // Cible de l'action
    const target = this.findTarget();
    this.target = target;
    UI.setAction(target ? target.label : 'Frapper', target);

    if (input.actionPressed || input.action) {
      const edge = input.actionPressed;
      input.actionPressed = false;
      if (!target) { if (edge) this.swing(time, null); return; }
      if (target.kind === 'enemy' || target.kind === 'door' || target.harvest) this.swing(time, target);
      else if (edge) { target.use(); }
    }
  }

  weaponStats() {
    const slot = equipped();
    if (!slot) return { ...FISTS, slot: null };
    const w = ITEMS[slot.id].weapon;
    if (w.ranged && count(S.player.bag, 'munitions') <= 0) return { ...FISTS, slot: null, noAmmo: true };
    return { ...w, slot };
  }

  findTarget() {
    const pl = this.player;
    const w = this.weaponStats();
    let best = null, bestD = Infinity;
    // Ennemis à portée d'arme
    const reach = w.ranged ? w.range : w.range + 14;
    for (const e of this.enemies.getChildren()) {
      if (!e.active) continue;
      const d = Phaser.Math.Distance.Between(pl.x, pl.y, e.x, e.y);
      if (d < reach && d < bestD && (!w.ranged || this.lineClear(pl.x, pl.y, e.x, e.y))) { best = e; bestD = d; }
    }
    if (best) return { kind: 'enemy', label: w.ranged ? 'Tirer' : 'Frapper', enemy: best };
    // Objets proches
    for (const it of this.interactables) {
      const d = Math.hypot(it.x - pl.x, it.y - pl.y) - it.r;
      if (d < 34 && d < bestD) { best = it; bestD = d; }
    }
    return best;
  }

  lineClear(x1, y1, x2, y2) {
    const line = new Phaser.Geom.Line(x1, y1, x2, y2);
    for (const b of this.solids.getChildren()) {
      if (!b.body) continue;
      const rect = new Phaser.Geom.Rectangle(b.body.x, b.body.y, b.body.width, b.body.height);
      // Les arbres et rochers ne bloquent pas (on tire entre eux), les murs oui
      if (b.texture.key !== 'mur_raid' && b.texture.key !== 'porte_raid' && b.texture.key !== 'mur_maison') continue;
      if (Phaser.Geom.Intersects.LineToRectangle(line, rect)) return false;
    }
    return true;
  }

  swing(time, target) {
    const w = this.weaponStats();
    if (time < this.lastAttack + w.cd * 1000) return;
    this.lastAttack = time;
    const pl = this.player;

    if (target && target.kind === 'enemy') {
      const e = target.enemy;
      pl.setRotation(Phaser.Math.Angle.Between(pl.x, pl.y, e.x, e.y));
      if (w.ranged) {
        removeFrom(S.player.bag, 'munitions', 1);
        this.fxGfx.clear().lineStyle(2, 0xffe08a, 0.9).lineBetween(pl.x, pl.y, e.x, e.y);
        this.time.delayedCall(60, () => this.fxGfx.clear());
        this.cameras.main.shake(50, 0.002);
        this.alertAround(pl.x, pl.y, 350);
      } else this.slash();
      this.damageEnemy(e, w.dmg);
      if (w.slot && wear(w.slot)) UI.toast(`${ITEMS[w.slot.id].name} s'est cassé(e) !`, 2500);
      UI.refresh();
      return;
    }
    this.slash();
    if (!target) return;
    if (target.kind === 'door') {
      target.onHit(w.dmg);
      if (w.slot && wear(w.slot)) UI.toast(`${ITEMS[w.slot.id].name} s'est cassé(e) !`, 2500);
      UI.refresh();
      return;
    }
    if (target.harvest) this.harvest(target);
  }

  slash() {
    const pl = this.player;
    const a = pl.rotation;
    this.fxGfx.clear().lineStyle(3, 0xffffff, 0.7);
    this.fxGfx.beginPath(); this.fxGfx.arc(pl.x, pl.y, 30, a - 0.8, a + 0.8); this.fxGfx.strokePath();
    this.time.delayedCall(90, () => this.fxGfx.clear());
    this.tweens.add({ targets: pl, scale: 1.12, duration: 60, yoyo: true });
  }

  // Récolte : l'outil le plus efficace du sac est utilisé automatiquement
  harvest(node) {
    const d = node.def;
    if (d.hp === 1 && !d.kind) {
      this.collect(node);
      return;
    }
    let best = null, power = HAND_HARVEST;
    for (const s of S.player.bag) {
      const h = ITEMS[s.id].harvest;
      if (h && h[d.kind] > power) { power = h[d.kind]; best = s; }
    }
    node.hp -= power;
    if (best && wear(best)) UI.toast(`${ITEMS[best.id].name} s'est cassé(e) !`, 2500);
    this.tweens.add({ targets: node.sprite, scale: 0.94, duration: 50, yoyo: true });
    this.floatText(node.x, node.y - 20, best ? '' : '✋', '#fff');
    if (node.hp <= 0) this.collect(node);
    UI.refresh();
  }

  collect(node) {
    const d = node.def;
    const got = [];
    for (const [id, [a, b]] of Object.entries(d.drop)) {
      const n = a + Math.floor(Math.random() * (b - a + 1));
      const lost = give(id, n);
      got.push(`+${n - lost} ${ITEMS[id].icon}`);
      if (lost) UI.toast('Sac plein !');
    }
    this.floatText(node.x, node.y - 20, got.join(' '), '#ffe9a0');
    node.uses--;
    if (node.uses > 0) { node.hp = d.hp; return; }
    this.removeInteractable(node);
    if (node.type === 'arbre') { node.sprite.destroy(); this.add.image(node.x, node.y, 'souche').setDepth(0); }
    else if (node.type === 'buisson') node.sprite.setTexture('buissonvide');
    else { this.tweens.add({ targets: node.sprite, alpha: 0, scale: 0.6, duration: 200, onComplete: () => node.sprite.destroy() }); }
    UI.refresh();
  }

  removeInteractable(it) { this.interactables = this.interactables.filter(x => x !== it); }

  floatText(x, y, text, color = '#fff') {
    if (!text) return;
    const t = this.add.text(x, y, text, { fontFamily: 'system-ui, sans-serif', fontSize: '15px', color, stroke: '#000', strokeThickness: 3, fontStyle: 'bold' }).setOrigin(0.5).setDepth(70);
    this.tweens.add({ targets: t, y: y - 36, alpha: 0, duration: 900, onComplete: () => t.destroy() });
  }

  burst(x, y, color) {
    for (let i = 0; i < 8; i++) {
      const r = this.add.rectangle(x, y, 5, 5, color).setDepth(40);
      const a = Math.random() * Math.PI * 2, d = 20 + Math.random() * 30;
      this.tweens.add({ targets: r, x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, alpha: 0, duration: 400, onComplete: () => r.destroy() });
    }
  }

  // ------------------------------------------------------------------
  // Ennemis
  // ------------------------------------------------------------------
  damageEnemy(e, dmg) {
    const hp = e.getData('hp') - dmg;
    e.setData('hp', hp);
    e.setData('aggro', true);
    e.setData('knockUntil', this.time.now + 120);
    const a = Phaser.Math.Angle.Between(this.player.x, this.player.y, e.x, e.y);
    e.setVelocity(Math.cos(a) * 220, Math.sin(a) * 220);
    e.setTintFill(0xffffff);
    this.time.delayedCall(70, () => e.active && e.clearTint());
    this.floatText(e.x, e.y - 18, String(Math.round(dmg)), '#ff8080');
    if (hp <= 0) this.killEnemy(e);
  }

  killEnemy(e, byTrap = false) {
    const type = e.getData('type');
    S.stats.kills++;
    if (this.liveHorde && e.getData('horde')) { this.liveHorde.left--; if (byTrap) this.liveHorde.trapKills++; else this.liveHorde.kills++; }
    if ((type === 'pillard' || type === 'tireur') && Math.random() < 0.5) {
      const id = Math.random() < 0.6 ? 'munitions' : 'ferraille';
      const n = id === 'munitions' ? 2 + Math.floor(Math.random() * 3) : 1 + Math.floor(Math.random() * 2);
      const lost = give(id, n);
      this.floatText(e.x, e.y - 30, `+${n - lost} ${ITEMS[id].icon}`, '#ffe9a0');
    }
    e.body.enable = false;
    e.setActive(false);
    this.tweens.add({ targets: e, alpha: 0, angle: e.angle + 90, duration: 350, onComplete: () => e.destroy() });
    if (this.liveHorde && this.liveHorde.left <= 0) this.finishLiveHorde();
  }

  alertAround(x, y, r) {
    this.enemies.getChildren().forEach(e => { if (Phaser.Math.Distance.Between(x, y, e.x, e.y) < r) e.setData('aggro', true); });
  }

  updateEnemies(time) {
    const pl = this.player;
    const nightMul = isNight() ? 1.3 : 1;
    for (const e of this.enemies.getChildren()) {
      if (!e.active) continue;
      const d = e.getData('def');
      if (time < (e.getData('knockUntil') || 0)) continue;
      const dist = Phaser.Math.Distance.Between(e.x, e.y, pl.x, pl.y);
      let aggro = e.getData('aggro') || e.getData('horde') || dist < d.aggro * nightMul;
      // Les pillards ne te repèrent pas à travers leurs murs tant que la porte tient
      if (aggro && this.compound && !e.getData('aggro') && (e.getData('type') === 'pillard' || e.getData('type') === 'tireur')) {
        aggro = this.raid.state.doorHp <= 0 || this.insideCompound(pl.x, pl.y) || (d.ranged && this.lineClear(e.x, e.y, pl.x, pl.y) && dist < d.ranged);
      }
      if (aggro) e.setData('aggro', true);
      if (!aggro) { this.wander(e, time); continue; }
      const ang = Phaser.Math.Angle.Between(e.x, e.y, pl.x, pl.y);
      e.setRotation(ang);
      if (d.ranged) {
        if (dist > d.ranged * 0.9 || !this.lineClear(e.x, e.y, pl.x, pl.y)) this.moveToward(e, pl, d.speed);
        else if (dist < 130) e.setVelocity(-Math.cos(ang) * d.speed, -Math.sin(ang) * d.speed);
        else e.setVelocity(0, 0);
        if (dist < d.ranged && time > e.getData('cd') && this.lineClear(e.x, e.y, pl.x, pl.y)) {
          e.setData('cd', time + d.cd * 1000);
          this.shoot(e, ang, d.dmg);
        }
      } else {
        this.moveToward(e, pl, d.speed * (this.zone === 'base' && e.getData('horde') ? 1.1 : 1));
        const reach = (e.getData('type') === 'costaud' ? 40 : 32);
        if (dist < reach && time > e.getData('cd')) { e.setData('cd', time + d.cd * 1000); this.hurtPlayer(d.dmg); }
      }
    }
  }

  insideCompound(x, y) {
    const c = this.compound; return x > c.x && x < c.x + c.w && y > c.y && y < c.y + c.h;
  }

  moveToward(e, t, speed) {
    const a = Phaser.Math.Angle.Between(e.x, e.y, t.x, t.y);
    e.setVelocity(Math.cos(a) * speed, Math.sin(a) * speed);
  }

  wander(e, time) {
    if (time > e.getData('wanderAt')) {
      e.setData('wanderAt', time + 1500 + Math.random() * 2500);
      if (Math.random() < 0.4) { e.setVelocity(0, 0); return; }
      const home = e.getData('home');
      let a = Math.random() * Math.PI * 2;
      if (home && Phaser.Math.Distance.Between(e.x, e.y, home.x, home.y) > 80) a = Phaser.Math.Angle.Between(e.x, e.y, home.x, home.y);
      e.setVelocity(Math.cos(a) * 25, Math.sin(a) * 25);
      e.setRotation(a);
    }
  }

  shoot(e, ang, dmg) {
    const b = this.bullets.create(e.x + Math.cos(ang) * 20, e.y + Math.sin(ang) * 20, 'balle').setDepth(12);
    b.setData('dmg', dmg);
    b.body.setCircle(3, 1, 1);
    const spread = (Math.random() - 0.5) * 0.12;
    b.setVelocity(Math.cos(ang + spread) * 420, Math.sin(ang + spread) * 420);
    this.time.delayedCall(1200, () => b.active && b.destroy());
  }

  hurtPlayer(dmg) {
    if (this.dead) return;
    S.player.hp -= dmg;
    this.player.setTintFill(0xff4444);
    this.time.delayedCall(90, () => this.player.clearTint());
    this.cameras.main.shake(90, 0.004);
    this.floatText(this.player.x, this.player.y - 22, '-' + dmg, '#ff5050');
    UI.flashDamage();
    UI.refreshHud();
  }

  // Zombies qui frappent les constructions pendant une horde
  enemyHitsWall(e, wall) {
    const s = wall.getData && wall.getData('struct');
    if (!s || !e.getData('horde')) return;
    const t = this.time.now;
    if (t < (e.getData('wallCd') || 0)) return;
    e.setData('wallCd', t + 1000);
    if (s.type === 'coffre') return; // les coffres ne craignent rien
    s.hp -= e.getData('def').dmg;
    this.tweens.add({ targets: wall, scale: 0.95, duration: 50, yoyo: true });
    if (s.hp <= 0) this.destroyStruct(s);
  }

  updateTraps(time) {
    // Pièges de la base contre les zombies
    for (const t of this.trapSprites) {
      if (t.s.doneAt) continue;
      for (const e of this.enemies.getChildren()) {
        if (!e.active || Math.abs(e.x - t.sprite.x) > 26 || Math.abs(e.y - t.sprite.y) > 26) continue;
        if (time < (e.getData('trapCd') || 0)) continue;
        e.setData('trapCd', time + 1200);
        t.s.uses--;
        const hp = e.getData('hp') - BUILDINGS.piege.trap.dmg;
        e.setData('hp', hp);
        this.floatText(e.x, e.y - 18, String(BUILDINGS.piege.trap.dmg), '#ffb070');
        if (hp <= 0) this.killEnemy(e, true);
        if (t.s.uses <= 0) { this.destroyStruct(t.s); break; }
      }
    }
    // Pièges des pillards contre toi
    if (this.raidTraps) {
      for (const t of this.raidTraps) {
        if (Math.abs(this.player.x - t.x) < 18 && Math.abs(this.player.y - t.y) < 18 && time > t.cd) {
          t.cd = time + 1000; this.hurtPlayer(RAID.trapDmg);
        }
      }
    }
  }

  drawBars() {
    const g = this.hpGfx; g.clear();
    for (const e of this.enemies.getChildren()) {
      if (!e.active) continue;
      const hp = e.getData('hp'), max = e.getData('maxHp');
      if (hp >= max) continue;
      g.fillStyle(0x000000, 0.6).fillRect(e.x - 15, e.y - 26, 30, 4);
      g.fillStyle(0xe74c3c).fillRect(e.x - 15, e.y - 26, 30 * Math.max(0, hp / max), 4);
    }
    if (this.zone === 'base') {
      for (const [, en] of this.structSprites) {
        const s = en.s, max = BUILDINGS[s.type].hp;
        if (s.hp >= max || s.type === 'coffre') continue;
        g.fillStyle(0x000000, 0.6).fillRect(en.sprite.x - 20, en.sprite.y - 28, 40, 4);
        g.fillStyle(0xf1c40f).fillRect(en.sprite.x - 20, en.sprite.y - 28, 40 * Math.max(0, s.hp / max), 4);
      }
    }
    const t = this.target;
    if (t && t.kind === 'door') {
      g.fillStyle(0x000000, 0.6).fillRect(t.x - 30, t.y - 28, 60, 5);
      g.fillStyle(0xf1c40f).fillRect(t.x - 30, t.y - 28, 60 * Math.max(0, t.hp / t.maxHp), 5);
    }
  }

  // ------------------------------------------------------------------
  // Horde en direct
  // ------------------------------------------------------------------
  startLiveHorde() {
    const { count: n, hp } = hordeSize();
    this.liveHorde = { count: n, left: n, kills: 0, trapKills: 0, destroyedTypes: [] };
    UI.banner('🧟 LA HORDE ARRIVE ! Défends ta base !');
    for (let i = 0; i < n; i++) {
      this.time.delayedCall(i * 700, () => {
        const side = Math.floor(Math.random() * 4), s = this.size, m = 30;
        const pos = [[Math.random() * s, m], [s - m, Math.random() * s], [Math.random() * s, s - m], [m, Math.random() * s]][side];
        const e = this.spawnEnemy(Math.random() < 0.15 ? 'rapide' : 'zombie', pos[0], pos[1], { hp, horde: true, aggro: true });
        e.setData('maxHp', hp);
      });
    }
  }

  finishLiveHorde() {
    const r = endLiveHorde(this.liveHorde);
    this.liveHorde = null;
    UI.hordeReport(r);
    save();
  }

  // ------------------------------------------------------------------
  // Cinématique de la horde (résolue pendant ton absence)
  // ------------------------------------------------------------------
  playCinematic(report) {
    this.cineReport = report;
    // Recrée la base telle qu'elle était avant l'attaque
    for (const [, e] of this.structSprites) { e.sprite.destroy(); e.label?.destroy(); }
    this.structSprites.clear(); this.trapSprites = [];
    for (const s of report.snapshot || S.structures) this.addStructSprite(s);
    this.enemies.clear(true, true);

    const cam = this.cameras.main;
    const cx = this.plot.x + this.plot.w / 2, cy = this.plot.y + this.plot.h / 2;
    cam.removeBounds();
    cam.centerOn(cx, cy);
    UI.cinematicStart(report, () => this.endCinematic());

    // Chaque zombie fonce vers un point du bord de la base
    const zs = [];
    for (let i = 0; i < report.count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sx = cx + Math.cos(a) * 650, sy = cy + Math.sin(a) * 650;
      const z = this.add.image(sx, sy, Math.random() < 0.15 ? 'zrapide' : 'zombie').setDepth(9).setRotation(a + Math.PI).setScale(1.3);
      const half = this.plot.w / 2 + 20;
      const tx = cx + Phaser.Math.Clamp(Math.cos(a) * half * 1.4, -half, half), ty = cy + Phaser.Math.Clamp(Math.sin(a) * half * 1.4, -half, half);
      zs.push(z);
      this.tweens.add({ targets: z, x: tx, y: ty, duration: 2600 + Math.random() * 1200, delay: i * 120, ease: 'Sine.easeIn',
        onComplete: () => this.tweens.add({ targets: z, x: tx + (cx - tx) * 0.03, y: ty + (cy - ty) * 0.03, duration: 180, yoyo: true, repeat: 6 }) });
    }
    // Les pièges tuent leurs zombies
    this.time.delayedCall(4200, () => {
      zs.slice(0, report.trapKills).forEach(z => { z.setTint(0xff5555); this.tweens.add({ targets: z, alpha: 0, angle: z.angle + 90, duration: 500 }); });
      for (const [, e] of this.structSprites) if (e.s.type === 'piege') this.tweens.add({ targets: e.sprite, scale: 1.2, duration: 100, yoyo: true, repeat: 3 });
      cam.shake(300, 0.004);
    });
    // Les constructions détruites tombent
    this.time.delayedCall(5600, () => {
      for (const id of report.destroyedIds || []) {
        const e = this.structSprites.get(id);
        if (!e) continue;
        e.sprite.setTint(0xff4444);
        this.burst(e.sprite.x, e.sprite.y, 0x8b5a2b);
        this.tweens.add({ targets: e.sprite, alpha: 0, scale: 0.6, duration: 500 });
      }
      cam.shake(400, 0.006);
    });
    // Les survivants repartent
    this.time.delayedCall(7200, () => zs.slice(report.trapKills).forEach(z => {
      const a = Math.atan2(z.y - cy, z.x - cx);
      this.tweens.killTweensOf(z);
      this.tweens.add({ targets: z, x: z.x + Math.cos(a) * 600, y: z.y + Math.sin(a) * 600, alpha: 0, duration: 1800 });
    }));
    this.time.delayedCall(9000, () => this.endCinematic());
  }

  endCinematic() {
    if (!this.cinematic || this.cineEnded) return;
    this.cineEnded = true;
    UI.cinematicEnd();
    const r = S.horde.report;
    if (r) r.seen = true;
    save();
    this.scene.restart({});
    UI.hordeReport(r);
  }

  // ------------------------------------------------------------------
  // Mort / départ
  // ------------------------------------------------------------------
  onDeath() {
    this.dead = true;
    this.player.setVelocity(0, 0);
    if (this.liveHorde) { this.liveHorde = null; S.horde.live = false; S.horde.report = resolveHorde(); S.horde.report.seen = true; }
    this.saveRaidState();
    const zoneName = this.zone === 'raid' && this.raid ? this.raid.name : ZONES[this.zone].name;
    const hadItems = S.player.bag.length > 0;
    die(this.zone, this.player.x, this.player.y);
    save();
    this.cameras.main.fadeOut(800, 80, 0, 0);
    this.time.delayedCall(850, () => {
      UI.deathScreen(zoneName, hadItems, () => this.scene.restart({}));
    });
  }

  // Quitte la zone actuelle (sauvegarde l'état du raid)
  leaveZone() {
    this.saveRaidState();
    if (this.liveHorde) { this.liveHorde = null; S.horde.live = false; S.horde.report = resolveHorde(); }
  }
}
