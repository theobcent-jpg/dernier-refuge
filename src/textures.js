// Tous les visuels sont dessinés par le code (aucune image externe).

function canvasTex(scene, key, w, h, draw) {
  if (scene.textures.exists(key)) scene.textures.remove(key);
  const tex = scene.textures.createCanvas(key, w, h);
  const ctx = tex.getContext();
  draw(ctx, w, h);
  tex.refresh();
}

function rnd(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

function circle(ctx, x, y, r, fill, stroke, lw = 2) {
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
}

function shadow(ctx, x, y, rx, ry) {
  ctx.save(); ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
}

// Personnage vu de dessus, orienté vers la droite
function person(ctx, body, head, extra) {
  shadow(ctx, 24, 27, 15, 10);
  // épaules
  ctx.fillStyle = body; ctx.beginPath(); ctx.ellipse(22, 24, 10, 15, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.lineWidth = 2; ctx.stroke();
  // mains
  circle(ctx, 32, 12, 4, head, 'rgba(0,0,0,0.4)', 1.5);
  circle(ctx, 32, 36, 4, head, 'rgba(0,0,0,0.4)', 1.5);
  // tête
  circle(ctx, 25, 24, 8, head, 'rgba(0,0,0,0.5)', 2);
  if (extra) extra(ctx);
}

export function makeTextures(scene) {
  const P = 48;
  canvasTex(scene, 'player', P, P, ctx => person(ctx, '#3d6b8c', '#e8c4a0', c => {
    c.fillStyle = '#5a3b22'; c.beginPath(); c.arc(23, 24, 7, Math.PI * 0.5, Math.PI * 1.5); c.fill(); // cheveux
  }));
  canvasTex(scene, 'zombie', P, P, ctx => person(ctx, '#5b6b4a', '#9fb38a', c => {
    circle(c, 29, 21, 1.6, '#c0392b'); circle(c, 29, 27, 1.6, '#c0392b');
  }));
  canvasTex(scene, 'zrapide', P, P, ctx => person(ctx, '#6e5a4a', '#b7c29a', c => {
    circle(c, 29, 21, 1.8, '#ff3b2f'); circle(c, 29, 27, 1.8, '#ff3b2f');
    c.strokeStyle = '#3a2a20'; c.lineWidth = 2; c.beginPath(); c.moveTo(14, 14); c.lineTo(20, 18); c.stroke();
  }));
  canvasTex(scene, 'zcostaud', 64, 64, ctx => {
    ctx.save(); ctx.translate(8, 8); ctx.scale(1, 1);
    person(ctx, '#3f4a35', '#8ea47a', c => { circle(c, 29, 21, 2, '#c0392b'); circle(c, 29, 27, 2, '#c0392b'); });
    ctx.restore();
  });
  canvasTex(scene, 'pillard', P, P, ctx => person(ctx, '#3a3a3a', '#d9b08c', c => {
    c.fillStyle = '#b3261e'; c.beginPath(); c.arc(25, 24, 8, Math.PI * 0.6, Math.PI * 1.4); c.fill();
    c.fillStyle = '#777'; c.fillRect(32, 34, 10, 3); // couteau
  }));
  canvasTex(scene, 'tireur', P, P, ctx => person(ctx, '#4a3b2a', '#d9b08c', c => {
    c.fillStyle = '#b3261e'; c.beginPath(); c.arc(25, 24, 8, Math.PI * 0.6, Math.PI * 1.4); c.fill();
    c.fillStyle = '#222'; c.fillRect(30, 22, 16, 4); // fusil
  }));
  canvasTex(scene, 'visiteur', P, P, ctx => person(ctx, '#7a5230', '#e0b48c', c => {
    circle(c, 24, 24, 11, '#3b2a1a', 'rgba(0,0,0,0.5)', 2); circle(c, 24, 24, 6, '#5a4028'); // chapeau
  }));

  // Ressources
  canvasTex(scene, 'arbre', 80, 80, ctx => {
    shadow(ctx, 44, 48, 30, 22);
    ctx.fillStyle = '#5b3a1e'; ctx.fillRect(36, 36, 8, 8);
    circle(ctx, 40, 38, 30, '#2f5d2a', 'rgba(0,0,0,0.35)', 3);
    circle(ctx, 32, 30, 15, '#3d7535'); circle(ctx, 50, 42, 13, '#386b31'); circle(ctx, 36, 48, 10, '#356530');
    circle(ctx, 30, 27, 6, 'rgba(255,255,255,0.08)');
  });
  canvasTex(scene, 'souche', 40, 40, ctx => { circle(ctx, 20, 20, 9, '#6b4423', '#3d2512', 2); circle(ctx, 20, 20, 4, '#8a5a30'); });
  canvasTex(scene, 'rocher', 56, 56, ctx => {
    shadow(ctx, 30, 34, 22, 14);
    ctx.fillStyle = '#7d7f80'; ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(10, 30); ctx.lineTo(18, 12); ctx.lineTo(36, 8); ctx.lineTo(48, 22); ctx.lineTo(44, 42); ctx.lineTo(22, 46); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#9a9c9d'; ctx.beginPath(); ctx.moveTo(20, 14); ctx.lineTo(35, 11); ctx.lineTo(30, 24); ctx.closePath(); ctx.fill();
  });
  canvasTex(scene, 'tasferraille', 56, 56, ctx => {
    shadow(ctx, 28, 34, 22, 13);
    const r = rnd(7);
    for (let i = 0; i < 9; i++) {
      ctx.save(); ctx.translate(14 + r() * 28, 14 + r() * 26); ctx.rotate(r() * 3);
      ctx.fillStyle = ['#8a5a3a', '#a0673f', '#6e6e6e', '#7d4b2a'][i % 4]; ctx.fillRect(-9, -3, 18, 6);
      ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.strokeRect(-9, -3, 18, 6); ctx.restore();
    }
  });
  canvasTex(scene, 'buisson', 40, 40, ctx => {
    circle(ctx, 20, 20, 14, '#2e6b34', 'rgba(0,0,0,0.3)', 2);
    [[14, 15], [24, 13], [26, 24], [15, 25], [20, 20]].forEach(([x, y]) => circle(ctx, x, y, 2.6, '#4b3bb8'));
  });
  canvasTex(scene, 'buissonvide', 40, 40, ctx => circle(ctx, 20, 20, 13, '#3a5f35', 'rgba(0,0,0,0.3)', 2));
  canvasTex(scene, 'champi', 28, 28, ctx => {
    circle(ctx, 10, 12, 6, '#c96f3a', '#5a2d14', 1.5); circle(ctx, 18, 17, 5, '#d98a4a', '#5a2d14', 1.5);
    circle(ctx, 9, 11, 1.3, '#fff3'); circle(ctx, 17, 16, 1.2, '#fff3');
  });
  canvasTex(scene, 'herbes', 32, 32, ctx => {
    ctx.strokeStyle = '#8fae4a'; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
    for (let i = 0; i < 7; i++) { const a = -Math.PI / 2 + (i - 3) * 0.3; ctx.beginPath(); ctx.moveTo(16, 26); ctx.lineTo(16 + Math.cos(a) * 14, 26 + Math.sin(a) * 18); ctx.stroke(); }
  });
  canvasTex(scene, 'flaque', 64, 40, ctx => {
    ctx.fillStyle = '#3d5a6b'; ctx.beginPath(); ctx.ellipse(32, 20, 28, 15, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.15)'; ctx.beginPath(); ctx.ellipse(24, 15, 10, 4, 0, 0, Math.PI * 2); ctx.fill();
  });
  canvasTex(scene, 'caisse', 36, 36, ctx => {
    shadow(ctx, 19, 22, 16, 10);
    ctx.fillStyle = '#9a6b3c'; ctx.fillRect(4, 4, 28, 28); ctx.strokeStyle = '#4e3218'; ctx.lineWidth = 3; ctx.strokeRect(4, 4, 28, 28);
    ctx.beginPath(); ctx.moveTo(4, 4); ctx.lineTo(32, 32); ctx.moveTo(32, 4); ctx.lineTo(4, 32); ctx.lineWidth = 2; ctx.stroke();
  });
  canvasTex(scene, 'caisseouverte', 36, 36, ctx => {
    ctx.fillStyle = '#5e4126'; ctx.fillRect(4, 4, 28, 28); ctx.strokeStyle = '#3a2512'; ctx.lineWidth = 3; ctx.strokeRect(4, 4, 28, 28);
  });
  canvasTex(scene, 'sac', 32, 32, ctx => {
    shadow(ctx, 16, 22, 12, 7);
    circle(ctx, 16, 18, 11, '#8a6a3a', '#3d2a12', 2); ctx.fillStyle = '#3d2a12'; ctx.fillRect(13, 5, 6, 5);
    ctx.fillStyle = '#ffd34d'; ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('!', 16, 23);
  });
  canvasTex(scene, 'sortie', 64, 64, ctx => {
    circle(ctx, 32, 32, 28, 'rgba(80,200,120,0.25)', 'rgba(120,230,150,0.9)', 3);
    ctx.fillStyle = 'rgba(160,255,190,0.95)'; ctx.beginPath(); ctx.moveTo(32, 14); ctx.lineTo(46, 32); ctx.lineTo(37, 32); ctx.lineTo(37, 48); ctx.lineTo(27, 48); ctx.lineTo(27, 32); ctx.lineTo(18, 32); ctx.closePath(); ctx.fill();
  });
  canvasTex(scene, 'balle', 8, 8, ctx => circle(ctx, 4, 4, 3, '#ffe08a'));
  canvasTex(scene, 'pointes', 40, 40, ctx => {
    ctx.fillStyle = 'rgba(60,40,30,0.6)'; ctx.fillRect(4, 4, 32, 32);
    ctx.fillStyle = '#b9b9b9';
    for (let x = 0; x < 3; x++) for (let y = 0; y < 3; y++) { ctx.beginPath(); const cx = 10 + x * 10, cy = 10 + y * 10; ctx.moveTo(cx, cy - 5); ctx.lineTo(cx + 4, cy + 4); ctx.lineTo(cx - 4, cy + 4); ctx.closePath(); ctx.fill(); }
  });
  canvasTex(scene, 'mur_maison', 32, 32, ctx => {
    ctx.fillStyle = '#8b7d6b'; ctx.fillRect(0, 0, 32, 32); ctx.strokeStyle = '#5c5246'; ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, 30, 30); ctx.beginPath(); ctx.moveTo(0, 16); ctx.lineTo(32, 16); ctx.moveTo(16, 0); ctx.lineTo(16, 16); ctx.moveTo(8, 16); ctx.lineTo(8, 32); ctx.moveTo(24, 16); ctx.lineTo(24, 32); ctx.stroke();
  });
  canvasTex(scene, 'mur_raid', 32, 32, ctx => {
    ctx.fillStyle = '#5a4a3a'; ctx.fillRect(0, 0, 32, 32);
    ctx.strokeStyle = '#2e241a'; ctx.lineWidth = 2; for (let x = 0; x < 32; x += 8) { ctx.beginPath(); ctx.moveTo(x + 4, 0); ctx.lineTo(x + 4, 32); ctx.stroke(); }
    ctx.fillStyle = '#9a9a9a'; ctx.fillRect(0, 12, 32, 3);
  });
  canvasTex(scene, 'porte_raid', 64, 32, ctx => {
    ctx.fillStyle = '#6d4c2c'; ctx.fillRect(0, 0, 64, 32); ctx.strokeStyle = '#2e1d0d'; ctx.lineWidth = 3; ctx.strokeRect(1, 1, 62, 30);
    ctx.fillStyle = '#888'; ctx.fillRect(6, 6, 52, 4); ctx.fillRect(6, 22, 52, 4);
  });
  canvasTex(scene, 'sol_maison', 32, 32, ctx => {
    ctx.fillStyle = '#6b5a44'; ctx.fillRect(0, 0, 32, 32); ctx.strokeStyle = 'rgba(0,0,0,0.2)'; ctx.lineWidth = 1;
    for (let y = 0; y < 32; y += 8) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(32, y); ctx.stroke(); }
  });
  canvasTex(scene, 'voiture', 90, 48, ctx => {
    shadow(ctx, 47, 28, 42, 20);
    ctx.fillStyle = '#6a2e2a'; ctx.fillRect(4, 6, 82, 36); ctx.fillStyle = '#4a4f55'; ctx.fillRect(26, 10, 36, 28);
    ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 2; ctx.strokeRect(4, 6, 82, 36);
    ctx.fillStyle = '#8a3a2a'; ctx.fillRect(66, 8, 8, 6);
  });

  // Constructions (cases de 48 px)
  const B = 48;
  canvasTex(scene, 'b_mur_bois', B, B, ctx => {
    ctx.fillStyle = '#8b5a2b'; ctx.fillRect(0, 0, B, B); ctx.strokeStyle = '#4a2e12'; ctx.lineWidth = 2;
    for (let x = 0; x <= B; x += 12) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, B); ctx.stroke(); }
    ctx.strokeRect(1, 1, B - 2, B - 2); ctx.fillStyle = '#5a3a1a'; ctx.fillRect(0, 10, B, 4); ctx.fillRect(0, 34, B, 4);
  });
  canvasTex(scene, 'b_portail', B, B, ctx => {
    ctx.fillStyle = 'rgba(70,45,20,0.35)'; ctx.fillRect(0, 0, B, B);
    ctx.fillStyle = '#9a6b3a'; for (let x = 4; x < B; x += 10) ctx.fillRect(x, 2, 5, B - 4);
    ctx.fillStyle = '#5a3a1a'; ctx.fillRect(0, 8, B, 4); ctx.fillRect(0, 36, B, 4);
    ctx.strokeStyle = '#3a2410'; ctx.lineWidth = 2; ctx.strokeRect(1, 1, B - 2, B - 2);
  });
  canvasTex(scene, 'b_mur_pierre', B, B, ctx => {
    ctx.fillStyle = '#8a8c8e'; ctx.fillRect(0, 0, B, B); ctx.strokeStyle = '#4c4e50'; ctx.lineWidth = 2;
    for (let y = 0; y < B; y += 12) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(B, y); ctx.stroke();
      const off = (y / 12) % 2 ? 12 : 0; for (let x = off; x < B; x += 24) { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + 12); ctx.stroke(); } }
    ctx.strokeRect(1, 1, B - 2, B - 2);
  });
  canvasTex(scene, 'b_feu', B, B, ctx => {
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; circle(ctx, 24 + Math.cos(a) * 15, 24 + Math.sin(a) * 15, 5, '#777', '#444', 1.5); }
    circle(ctx, 24, 24, 10, '#e8651a'); circle(ctx, 24, 24, 6, '#ffb030'); circle(ctx, 24, 24, 3, '#fff1a0');
  });
  canvasTex(scene, 'b_coffre', B, B, ctx => {
    shadow(ctx, 25, 30, 20, 12);
    ctx.fillStyle = '#7a4f24'; ctx.fillRect(6, 10, 36, 28); ctx.strokeStyle = '#3a2410'; ctx.lineWidth = 3; ctx.strokeRect(6, 10, 36, 28);
    ctx.fillStyle = '#c9a227'; ctx.fillRect(21, 20, 6, 8); ctx.fillStyle = '#5a3a1a'; ctx.fillRect(6, 18, 36, 3);
  });
  canvasTex(scene, 'b_etabli', B, B, ctx => {
    shadow(ctx, 25, 30, 22, 12);
    ctx.fillStyle = '#a0703c'; ctx.fillRect(3, 10, 42, 26); ctx.strokeStyle = '#4a2e12'; ctx.lineWidth = 3; ctx.strokeRect(3, 10, 42, 26);
    ctx.fillStyle = '#777'; ctx.fillRect(9, 16, 14, 4); ctx.fillRect(28, 22, 4, 10); ctx.fillStyle = '#555'; ctx.fillRect(26, 18, 10, 5);
  });
  canvasTex(scene, 'b_collecteur', B, B, ctx => {
    shadow(ctx, 25, 30, 18, 12); circle(ctx, 24, 24, 16, '#5b7f95', '#2d4757', 3); circle(ctx, 24, 24, 10, '#7fb3d1');
  });
  canvasTex(scene, 'b_radio', B, B, ctx => {
    shadow(ctx, 25, 32, 18, 10);
    ctx.fillStyle = '#4b5320'; ctx.fillRect(8, 14, 32, 24); ctx.strokeStyle = '#22260e'; ctx.lineWidth = 3; ctx.strokeRect(8, 14, 32, 24);
    circle(ctx, 18, 26, 5, '#222'); ctx.fillStyle = '#9fd36b'; ctx.fillRect(27, 20, 9, 5);
    ctx.strokeStyle = '#ccc'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(34, 14); ctx.lineTo(42, 2); ctx.stroke();
  });
  canvasTex(scene, 'b_piege', B, B, ctx => {
    ctx.fillStyle = 'rgba(70,50,30,0.55)'; ctx.fillRect(4, 4, 40, 40); ctx.fillStyle = '#c4c4c4';
    for (let x = 0; x < 3; x++) for (let y = 0; y < 3; y++) { const cx = 12 + x * 12, cy = 12 + y * 12; ctx.beginPath(); ctx.moveTo(cx, cy - 6); ctx.lineTo(cx + 5, cy + 5); ctx.lineTo(cx - 5, cy + 5); ctx.closePath(); ctx.fill(); }
  });
  canvasTex(scene, 'b_chantier', B, B, ctx => {
    ctx.fillStyle = 'rgba(200,160,60,0.25)'; ctx.fillRect(0, 0, B, B);
    ctx.strokeStyle = '#d9a63a'; ctx.lineWidth = 3; ctx.setLineDash([6, 4]); ctx.strokeRect(3, 3, B - 6, B - 6); ctx.setLineDash([]);
    ctx.beginPath(); ctx.moveTo(6, 6); ctx.lineTo(42, 42); ctx.moveTo(42, 6); ctx.lineTo(6, 42); ctx.stroke();
  });
  canvasTex(scene, 'ghost', B, B, ctx => { ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.fillRect(0, 0, B, B); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.strokeRect(1, 1, B - 2, B - 2); });

  // Sols
  const grounds = {
    gBase: ['#5e7444', '#556b3d', '#66804a'],
    gForet: ['#3f5f33', '#38552d', '#486a3a'],
    gCarriere: ['#8a8170', '#7d7564', '#958c7a'],
    gVillage: ['#6c7350', '#636a49', '#767d58'],
    gRaid: ['#6b6a4c', '#625f44', '#757356'],
  };
  for (const [key, cols] of Object.entries(grounds)) {
    canvasTex(scene, key, 256, 256, (ctx, w, h) => {
      ctx.fillStyle = cols[0]; ctx.fillRect(0, 0, w, h);
      const r = rnd(key.length * 99);
      for (let i = 0; i < 900; i++) { ctx.fillStyle = cols[1 + (i % 2)]; const s = 2 + r() * 5; ctx.fillRect(r() * w, r() * h, s, s); }
      for (let i = 0; i < 40; i++) { ctx.fillStyle = 'rgba(0,0,0,0.06)'; circle(ctx, r() * w, r() * h, 6 + r() * 16, 'rgba(0,0,0,0.05)'); }
    });
  }

  // Masque de nuit : clair au centre, sombre autour
  canvasTex(scene, 'nuit', 512, 512, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, w / 2);
    g.addColorStop(0, 'rgba(5,10,30,0)'); g.addColorStop(0.1, 'rgba(5,10,30,0.15)'); g.addColorStop(0.3, 'rgba(5,10,30,0.8)'); g.addColorStop(1, 'rgba(5,10,30,0.9)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  });
}
