import { load, save, S } from './state.js';
import { WorldScene } from './world.js';
import { initControls, refreshHud, toast } from './ui.js';
import { fmtDuration } from './state.js';

const info = load();
const dpr = Math.min(window.devicePixelRatio || 1, 2);

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: window.innerWidth * dpr,
  height: window.innerHeight * dpr,
  backgroundColor: '#1c2414',
  physics: { default: 'arcade', arcade: { debug: false } },
  scale: { mode: Phaser.Scale.NONE },
  render: { antialias: true, roundPixels: false },
  input: { keyboard: false, mouse: false, touch: false },
  scene: [WorldScene],
});
game.registry.set('dpr', dpr);

function fitCanvas() {
  const w = window.innerWidth, h = window.innerHeight;
  game.scale.resize(w * dpr, h * dpr);
  game.canvas.style.width = w + 'px';
  game.canvas.style.height = h + 'px';
  const sc = game.scene.getScene('World');
  if (sc && sc.cameras && sc.cameras.main) sc.applyZoom();
}
game.events.once('ready', fitCanvas);
window.addEventListener('resize', () => setTimeout(fitCanvas, 50));
window.addEventListener('orientationchange', () => setTimeout(fitCanvas, 250));

initControls();

// Sauvegarde quand on quitte ou met l'appli en arrière-plan
document.addEventListener('visibilitychange', () => { if (document.hidden && !window.__noSave) save(); });
window.addEventListener('pagehide', () => { if (!window.__noSave) save(); });

// Empêche le zoom et le défilement de Safari pendant le jeu
document.addEventListener('touchmove', e => { if (!e.target.closest('.sheet-body, textarea')) e.preventDefault(); }, { passive: false });
document.addEventListener('gesturestart', e => e.preventDefault());

if (!info.fresh && info.awayMs > 60 * 1000) {
  setTimeout(() => toast(`Bon retour ! Tu étais parti ${fmtDuration(info.awayMs * (S.debug ? 60 : 1))}.`, 3000), 800);
}
setInterval(refreshHud, 1000);
window.__game = game; window.__S = () => S;
