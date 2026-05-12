import { Storage } from '../../shared/storage';
import { SFX } from '../../shared/audio';
import { Music } from '../../shared/music';
import { settings } from '../../shared/settings';
import { createSettingsUI } from '../../shared/settings-ui';
import { checkAchievement } from '../../shared/unlockables';

// ═══════════════════════════════════════════════════════════════════
// LAYOUT — rectangular cells so cars look elongated, not square
// ═══════════════════════════════════════════════════════════════════
const GW = 420;
const GH = 760;
const COLS = 8;
const ROWS = 10;
const CW = 42;   // cell width
const CH = 52;    // cell height (taller → elongated cars)
const CARW = 38;  // car pixel width
const CARH = 48;  // car pixel height
const CPAD = 2;   // tiny gap between car and cell edge
const LOT_X = (GW - COLS * CW) / 2;
const LOT_Y = 200;

const ROAD_Y = 82;
const ROAD_H = 48;
const Q_Y = 138;
const Q_H = 52;
const Q_SLOTS = 7;
const Q_SW = (GW - 40) / Q_SLOTS;
const Q_X = 20;

// ═══════════════════════════════════════════════════════════════════
// ROUNDED RECT HELPER
// ═══════════════════════════════════════════════════════════════════
function rr(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  r = Math.min(r, w / 2, h / 2);
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

// ═══════════════════════════════════════════════════════════════════
// COLORS — saturated, vivid palette
// ═══════════════════════════════════════════════════════════════════
interface Pal { body: string; hi: string; lo: string; glass: string }
const PAL: Record<string, Pal> = {
  red:    { body: '#ef4444', hi: '#fca5a5', lo: '#b91c1c', glass: '#7f1d1d' },
  blue:   { body: '#3b82f6', hi: '#93c5fd', lo: '#1d4ed8', glass: '#1e3a5f' },
  green:  { body: '#22c55e', hi: '#86efac', lo: '#15803d', glass: '#14532d' },
  yellow: { body: '#eab308', hi: '#fde047', lo: '#a16207', glass: '#713f12' },
  purple: { body: '#8b5cf6', hi: '#c4b5fd', lo: '#6d28d9', glass: '#3b0764' },
  orange: { body: '#f97316', hi: '#fdba74', lo: '#c2410c', glass: '#7c2d12' },
  pink:   { body: '#ec4899', hi: '#f9a8d4', lo: '#be185d', glass: '#831843' },
  teal:   { body: '#14b8a6', hi: '#5eead4', lo: '#0f766e', glass: '#134e4a' },
};
const CK = Object.keys(PAL);
const COL = {
  lot:   '#b5b9be',
  road:  '#6e747a',
  edge:  '#e6bc1b',
  queue: '#a0a6ab',
  grass: '#5da34e',
  sky:   '#87b4d4',
};

// ═══════════════════════════════════════════════════════════════════
// TYPES
// ═══════════════════════════════════════════════════════════════════
type Mode = 'campaign' | 'endless';
type Diff = 'easy' | 'normal' | 'hard';
type Scene = 'menu' | 'play' | 'win' | 'lose';

interface Car {
  id: number; row: number; col: number; color: string; size: number;
  px: number; py: number;
  st: 'lot' | 'rise' | 'queue' | 'exit' | 'gone';
  qs: number; qtx: number; spd: number; shake: number;
}

interface Puff { x: number; y: number; vx: number; vy: number; r: number; life: number; max: number }
interface Conf { x: number; y: number; vx: number; vy: number; s: number; life: number; max: number; c: string }
interface LevelDef { cars: { row: number; col: number; color: string; size: number }[] }

const rng = (a: number, b: number) => a + Math.random() * (b - a);
const rngI = (a: number, b: number) => Math.floor(a + Math.random() * (b - a + 1));

// ═══════════════════════════════════════════════════════════════════
// LEVEL GENERATION — dense packing
// ═══════════════════════════════════════════════════════════════════
function genLevel(n: number, cc: number, bc: number): LevelDef {
  const cols = CK.slice(0, Math.min(cc, 8));
  const occ = new Set<string>();
  const cars: LevelDef['cars'] = [];
  for (let i = 0; i < n; i++) {
    for (let a = 0; a < 500; a++) {
      const sz = Math.random() < bc ? 2 : 1;
      const r = rngI(0, ROWS - sz);
      const c = rngI(0, COLS - 1);
      const k1 = `${r},${c}`;
      const k2 = sz === 2 ? `${r + 1},${c}` : null;
      if (!occ.has(k1) && (!k2 || !occ.has(k2))) {
        occ.add(k1); if (k2) occ.add(k2);
        cars.push({ row: r, col: c, color: cols[i % cols.length], size: sz });
        break;
      }
    }
  }
  return { cars };
}

function makeLevels(): LevelDef[] {
  const cfg: [number, number, number][] = [
    [55,3,0],[58,3,0],[60,4,.05],[62,4,.05],[64,5,.08],
    [65,5,.1],[66,5,.1],[67,6,.12],[68,6,.12],[69,6,.15],
    [70,6,.15],[71,7,.18],[72,7,.18],[73,7,.2],[74,7,.2],
    [75,8,.2],[75,8,.22],[76,8,.22],[76,8,.25],[77,8,.25],
    [77,8,.25],[78,8,.28],[78,8,.28],[78,8,.3],[79,8,.3],
    [79,8,.3],[80,8,.32],[80,8,.32],[80,8,.35],[80,8,.35],
  ];
  return cfg.map(([n, c, b]) => genLevel(n, c, b));
}
const LEVELS = makeLevels();

// ═══════════════════════════════════════════════════════════════════
// DRAW CAR — tapered body, gradient, prominent windshield, arrow
// ═══════════════════════════════════════════════════════════════════
function drawCar(
  c: CanvasRenderingContext2D,
  x: number, y: number, w: number, h: number,
  p: Pal, arrow = true
) {
  // ── Soft drop shadow ──
  c.fillStyle = 'rgba(0,0,0,0.2)';
  rr(c, x + 1.5, y + 2.5, w, h, 7);
  c.fill();

  // ── Tapered body path (narrower at front/rear, wider in middle) ──
  const tF = 3;  // front taper inset
  const tR = 2;  // rear taper inset
  c.beginPath();
  c.moveTo(x + tF + 5, y);
  c.quadraticCurveTo(x + w / 2, y - 0.5, x + w - tF - 5, y);
  c.arcTo(x + w - tF, y, x + w - tF, y + 5, 5);
  c.lineTo(x + w - 1, y + h * 0.12);
  c.lineTo(x + w, y + h * 0.18);
  c.lineTo(x + w, y + h * 0.82);
  c.lineTo(x + w - 1, y + h * 0.88);
  c.lineTo(x + w - tR, y + h - 5);
  c.arcTo(x + w - tR, y + h, x + w - tR - 5, y + h, 5);
  c.quadraticCurveTo(x + w / 2, y + h + 0.5, x + tR + 5, y + h);
  c.arcTo(x + tR, y + h, x + tR, y + h - 5, 5);
  c.lineTo(x + 1, y + h * 0.88);
  c.lineTo(x, y + h * 0.82);
  c.lineTo(x, y + h * 0.18);
  c.lineTo(x + 1, y + h * 0.12);
  c.lineTo(x + tF, y + 5);
  c.arcTo(x + tF, y, x + tF + 5, y, 5);
  c.closePath();

  // Body gradient (lighter top → darker bottom)
  const bg = c.createLinearGradient(x, y, x, y + h);
  bg.addColorStop(0, p.hi);
  bg.addColorStop(0.25, p.body);
  bg.addColorStop(0.7, p.body);
  bg.addColorStop(1, p.lo);
  c.fillStyle = bg;
  c.fill();

  // Body outline
  c.strokeStyle = p.lo;
  c.lineWidth = 1.2;
  c.stroke();

  // ── Side edge shading (3D depth) ──
  c.save();
  rr(c, x, y, w, h, 7); c.clip();
  const lg = c.createLinearGradient(x, 0, x + 5, 0);
  lg.addColorStop(0, p.lo + '88');
  lg.addColorStop(1, 'transparent');
  c.fillStyle = lg;
  c.fillRect(x, y, 5, h);
  const rg = c.createLinearGradient(x + w, 0, x + w - 5, 0);
  rg.addColorStop(0, p.lo + '88');
  rg.addColorStop(1, 'transparent');
  c.fillStyle = rg;
  c.fillRect(x + w - 5, y, 5, h);
  c.restore();

  // ── Windshield (LARGE & prominent) ──
  const wsY = y + h * 0.14;
  const wsH = h * 0.2;
  const wsIn = w * 0.12;
  c.fillStyle = p.glass;
  rr(c, x + wsIn, wsY, w - wsIn * 2, wsH, 4);
  c.fill();
  c.strokeStyle = p.lo + '66';
  c.lineWidth = 0.6;
  c.stroke();
  // Glare (bright diagonal streak)
  c.save();
  rr(c, x + wsIn, wsY, w - wsIn * 2, wsH, 4);
  c.clip();
  c.fillStyle = 'rgba(255,255,255,0.35)';
  c.beginPath();
  c.moveTo(x + wsIn, wsY + wsH * 0.4);
  c.lineTo(x + wsIn + (w - wsIn * 2) * 0.35, wsY);
  c.lineTo(x + wsIn + (w - wsIn * 2) * 0.55, wsY);
  c.lineTo(x + wsIn, wsY + wsH * 0.8);
  c.closePath();
  c.fill();
  c.restore();

  // ── Roof / cabin (lighter) ──
  const rfY = y + h * 0.36;
  const rfH = h * 0.26;
  const rfIn = w * 0.08;
  c.fillStyle = p.hi + 'cc';
  rr(c, x + rfIn, rfY, w - rfIn * 2, rfH, 4);
  c.fill();
  c.strokeStyle = p.lo + '33';
  c.lineWidth = 0.5;
  c.stroke();

  // ── Direction arrow on roof ──
  if (arrow) {
    const ax = x + w / 2;
    const ay = rfY + rfH * 0.48;
    const as = Math.min(6, w * 0.16);
    c.fillStyle = 'rgba(255,255,255,0.9)';
    c.beginPath();
    c.moveTo(ax, ay - as * 1.1);
    c.lineTo(ax + as * 0.75, ay + as * 0.4);
    c.lineTo(ax - as * 0.75, ay + as * 0.4);
    c.closePath();
    c.fill();
    c.strokeStyle = 'rgba(0,0,0,0.15)';
    c.lineWidth = 0.5;
    c.stroke();
  }

  // ── Rear window ──
  const rwY = y + h * 0.64;
  const rwH = h * 0.14;
  const rwIn = w * 0.15;
  c.fillStyle = p.glass;
  rr(c, x + rwIn, rwY, w - rwIn * 2, rwH, 3);
  c.fill();
  // Subtle glare
  c.fillStyle = 'rgba(255,255,255,0.15)';
  c.fillRect(x + rwIn + 2, rwY + 1, (w - rwIn * 2) * 0.3, rwH - 2);

  // ── Headlights (front = top) ──
  c.fillStyle = '#fef3c7';
  c.beginPath(); c.arc(x + 6, y + 4, 2.5, 0, Math.PI * 2); c.fill();
  c.beginPath(); c.arc(x + w - 6, y + 4, 2.5, 0, Math.PI * 2); c.fill();
  // Glow
  c.fillStyle = 'rgba(254,243,199,0.3)';
  c.beginPath(); c.arc(x + 6, y + 4, 4.5, 0, Math.PI * 2); c.fill();
  c.beginPath(); c.arc(x + w - 6, y + 4, 4.5, 0, Math.PI * 2); c.fill();

  // ── Taillights ──
  c.fillStyle = '#ef4444';
  rr(c, x + 4, y + h - 5, 5, 3, 1.5); c.fill();
  rr(c, x + w - 9, y + h - 5, 5, 3, 1.5); c.fill();

  // ── Wheel wells (dark semicircles on sides) ──
  c.fillStyle = '#1e293b';
  // Front-left
  c.beginPath(); c.arc(x, y + h * 0.22, 3.5, -Math.PI / 2, Math.PI / 2); c.fill();
  // Front-right
  c.beginPath(); c.arc(x + w, y + h * 0.22, 3.5, Math.PI / 2, -Math.PI / 2); c.fill();
  // Rear-left
  c.beginPath(); c.arc(x, y + h * 0.78, 3.5, -Math.PI / 2, Math.PI / 2); c.fill();
  // Rear-right
  c.beginPath(); c.arc(x + w, y + h * 0.78, 3.5, Math.PI / 2, -Math.PI / 2); c.fill();

  // ── Side mirrors ──
  c.fillStyle = p.lo;
  rr(c, x - 3, y + h * 0.28, 4, 3.5, 1.5); c.fill();
  rr(c, x + w - 1, y + h * 0.28, 4, 3.5, 1.5); c.fill();
}

// ═══════════════════════════════════════════════════════════════════
// DRAW PERSON — actual standing figure with head, torso, legs
// ═══════════════════════════════════════════════════════════════════
function drawPerson(c: CanvasRenderingContext2D, x: number, y: number, shirtColor: string) {
  // Legs (dark jeans)
  c.fillStyle = '#475569';
  c.fillRect(x - 2.5, y + 5, 2, 4);
  c.fillRect(x + 0.5, y + 5, 2, 4);

  // Torso / shirt
  c.fillStyle = shirtColor;
  rr(c, x - 3, y - 1, 6, 7, 2);
  c.fill();

  // Head (skin)
  c.fillStyle = '#fcd5b0';
  c.beginPath(); c.arc(x, y - 4.5, 3.5, 0, Math.PI * 2); c.fill();

  // Hair
  c.fillStyle = '#78350f';
  c.beginPath(); c.arc(x, y - 6, 3, Math.PI * 1.1, Math.PI * 1.9); c.fill();

  // Eyes (tiny dots)
  c.fillStyle = '#1e293b';
  c.fillRect(x - 1.5, y - 5, 1, 1);
  c.fillRect(x + 0.5, y - 5, 1, 1);
}

// ═══════════════════════════════════════════════════════════════════
// GAME CLASS
// ═══════════════════════════════════════════════════════════════════
class Game {
  private cv: HTMLCanvasElement;
  private c: CanvasRenderingContext2D;
  private scene: Scene = 'menu';
  private mode: Mode = 'campaign';
  private diff: Diff = 'normal';
  private level = 0;

  private cars: Car[] = [];
  private grid: (number | null)[][] = [];
  private nid = 0;

  private score = 0;
  private carsLeft = 0;
  private total = 0;
  private combo = 0;
  private comboT = 0;
  private maxC = 0;
  private miss = 0;
  private timer = 0;

  private queue: Car[] = [];
  private drainT = 0;
  private puffs: Puff[] = [];
  private confetti: Conf[] = [];

  private people: { x: number; c: string; on: boolean }[] = [];

  private hs = 0;
  private stars: number[] = [];
  private eW = 0;
  private eC = 0;

  private menuEl: HTMLDivElement | null = null;
  private ovEl: HTMLDivElement | null = null;
  private pt = 0;
  private menuCars: { x: number; y: number; vx: number; c: string }[] = [];

  constructor() {
    this.cv = document.createElement('canvas');
    this.cv.width = GW;
    this.cv.height = GH;
    this.c = this.cv.getContext('2d')!;

    // Dark body with subtle pattern → canvas feels like a phone screen
    document.body.style.cssText = `margin:0;overflow:hidden;
      background:#0f1117;
      background-image:radial-gradient(circle at 50% 50%, #181c25 0%, #0f1117 100%);`;
    document.body.appendChild(this.cv);
    this.fit();
    window.addEventListener('resize', () => this.fit());

    this.load();
    this.initInput();
    createSettingsUI('car-escape', { sections: ['audio', 'visual'] });

    for (let i = 0; i < 10; i++) {
      this.menuCars.push({
        x: rng(-100, GW + 100), y: rng(GH * 0.3, GH * 0.8),
        vx: rng(25, 65) * (Math.random() > 0.5 ? 1 : -1),
        c: CK[rngI(0, 7)],
      });
    }

    this.buildMenu();
    Music.playMood('default', 'car-escape');
    this.pt = performance.now();
    requestAnimationFrame(t => this.tick(t));
  }

  private fit() {
    const s = Math.min(window.innerWidth / GW, window.innerHeight / GH) * 0.96;
    this.cv.style.cssText = `
      position:fixed;left:50%;top:50%;
      transform:translate(-50%,-50%) scale(${s});transform-origin:center;
      cursor:pointer;border-radius:18px;
      box-shadow:0 0 80px rgba(0,0,0,0.7),0 0 20px rgba(0,0,0,0.5);
    `;
  }

  private load() {
    this.hs = Storage.getHighScore('car-escape');
    this.stars = Storage.get<number[]>('ce_stars', []);
    this.diff = Storage.get<Diff>('ce_diff', 'normal');
    this.mode = Storage.get<Mode>('ce_mode', 'campaign');
  }
  private save() {
    Storage.set('ce_stars', this.stars);
    Storage.set('ce_diff', this.diff);
    Storage.set('ce_mode', this.mode);
  }

  // ── Input ─────────────────────────────────────────────────────
  private initInput() {
    this.cv.addEventListener('pointerdown', e => {
      e.preventDefault();
      if (this.scene !== 'play') return;
      const r = this.cv.getBoundingClientRect();
      const x = (e.clientX - r.left) * (GW / r.width);
      const y = (e.clientY - r.top) * (GH / r.height);
      this.tap(x, y);
    });
  }

  private tap(x: number, y: number) {
    for (const car of this.cars) {
      if (car.st !== 'lot') continue;
      const ch = car.size === 2 ? CH * 2 - CPAD * 2 : CARH;
      if (x >= car.px && x <= car.px + CARW && y >= car.py && y <= car.py + ch) {
        this.tryDrive(car);
        return;
      }
    }
  }

  private tryDrive(car: Car) {
    for (let r = car.row - 1; r >= 0; r--) {
      const v = this.grid[r]?.[car.col];
      if (v !== null && v !== undefined && v !== car.id) {
        car.shake = 0.3;
        SFX.carBlocked();
        this.miss++;
        return;
      }
    }
    for (let r = 0; r < ROWS; r++) {
      if (this.grid[r]?.[car.col] === car.id) this.grid[r][car.col] = null;
    }
    car.st = 'rise';
    car.spd = 450 + rng(0, 200);
    SFX.carStart();
    this.comboT = 2;
    this.combo++;
    if (this.combo > 1) SFX.ceCombo();
    if (this.combo > this.maxC) this.maxC = this.combo;
    checkAchievement('ce_combo5', this.maxC >= 5);
  }

  // ── Level ─────────────────────────────────────────────────────
  private loadLevel(def: LevelDef) {
    this.cars = []; this.queue = []; this.puffs = []; this.confetti = [];
    this.nid = 0; this.drainT = 0;
    this.grid = Array.from({ length: ROWS }, () => Array(COLS).fill(null));

    for (const d of def.cars) {
      const id = this.nid++;
      this.cars.push({
        id, row: d.row, col: d.col, color: d.color, size: d.size,
        px: LOT_X + d.col * CW + CPAD,
        py: LOT_Y + d.row * CH + CPAD,
        st: 'lot', qs: -1, qtx: 0, spd: 0, shake: 0,
      });
      this.grid[d.row][d.col] = id;
      if (d.size === 2 && d.row + 1 < ROWS) this.grid[d.row + 1][d.col] = id;
    }
    this.total = this.cars.length;
    this.carsLeft = this.total;

    // People row
    this.people = [];
    const maxPeople = Math.min(this.total, 30);
    const sp = Math.min(13, (GW - 100) / maxPeople);
    const sx = (GW - maxPeople * sp) / 2;
    for (let i = 0; i < maxPeople; i++) {
      this.people.push({
        x: sx + i * sp + sp / 2,
        c: PAL[this.cars[i % this.cars.length].color]?.body || '#888',
        on: true,
      });
    }
  }

  // ── Menu ──────────────────────────────────────────────────────
  private buildMenu() {
    if (this.menuEl) this.menuEl.remove();
    const el = document.createElement('div');
    el.id = 'ce-menu';
    const maxU = Math.max(1, this.stars.filter(s => s > 0).length + 1);
    const totS = this.stars.reduce((a, b) => a + b, 0);
    const clrd = this.stars.filter(s => s > 0).length;

    el.innerHTML = `
<style>
  @keyframes ceGl { 0%,100%{text-shadow:0 0 20px rgba(46,204,113,.5)} 50%{text-shadow:0 0 40px rgba(46,204,113,.8)} }
  @keyframes cePl { 0%,100%{transform:scale(1)} 50%{transform:scale(1.03)} }
  @keyframes ceFd { from{opacity:0;transform:translateY(12px)} to{opacity:1;transform:translateY(0)} }

  #ce-menu {
    position:fixed;inset:0;z-index:90;display:flex;align-items:center;justify-content:center;
    font-family:'SF Pro Display','Segoe UI',system-ui,sans-serif;pointer-events:none;
    background:radial-gradient(ellipse at 50% 40%,#1a2030,#0f1117 70%);
  }
  .ceg {
    pointer-events:auto;width:min(380px,92vw);
    background:rgba(15,18,26,0.94);backdrop-filter:blur(20px);
    border:1px solid rgba(255,255,255,.06);border-radius:24px;overflow:hidden;
    box-shadow:0 24px 64px rgba(0,0,0,.6),0 0 100px rgba(46,204,113,.04),inset 0 1px 0 rgba(255,255,255,.04);
    animation:ceFd .35s ease;
  }
  .ceh { padding:28px 20px 16px;text-align:center;background:linear-gradient(180deg,rgba(46,204,113,.08),transparent); }
  .ceh svg { display:block;margin:0 auto 8px;filter:drop-shadow(0 4px 12px rgba(0,0,0,.4)); }
  .cet { font-size:26px;font-weight:900;letter-spacing:5px;
    background:linear-gradient(135deg,#22c55e,#86efac,#eab308);
    -webkit-background-clip:text;-webkit-text-fill-color:transparent;
    animation:ceGl 3s ease-in-out infinite; }
  .ces { font-size:8px;letter-spacing:6px;color:rgba(255,255,255,.25);margin-top:2px; }
  .ceb { padding:6px 20px 22px; }
  .cel { font-size:8px;font-weight:700;letter-spacing:3px;color:rgba(255,255,255,.2);margin:12px 0 6px;text-transform:uppercase; }
  .cesw { display:flex;background:rgba(255,255,255,.04);border-radius:12px;padding:3px;gap:2px; }
  .cesw button { flex:1;padding:9px 0;border-radius:10px;border:none;cursor:pointer;font-family:inherit;
    font-size:11px;font-weight:700;letter-spacing:.5px;color:rgba(255,255,255,.3);background:transparent;transition:all .2s; }
  .cesw button.on { color:#fff;background:rgba(46,204,113,.2);box-shadow:0 0 16px rgba(46,204,113,.1); }
  .cedr { display:flex;gap:6px; }
  .cedr button { flex:1;padding:10px 4px;border-radius:12px;border:1.5px solid rgba(255,255,255,.05);
    background:rgba(255,255,255,.02);cursor:pointer;font-family:inherit;text-align:center;
    display:flex;flex-direction:column;align-items:center;gap:2px;transition:all .2s; }
  .cedr .di { font-size:16px; }
  .cedr .dn { font-size:9px;font-weight:700;letter-spacing:1px;color:rgba(255,255,255,.4); }
  .cedr button.oe { border-color:rgba(34,197,94,.4);background:rgba(34,197,94,.08); }
  .cedr button.oe .dn { color:#22c55e; }
  .cedr button.on { border-color:rgba(59,130,246,.4);background:rgba(59,130,246,.08); }
  .cedr button.on .dn { color:#3b82f6; }
  .cedr button.oh { border-color:rgba(239,68,68,.4);background:rgba(239,68,68,.08); }
  .cedr button.oh .dn { color:#ef4444; }
  .celv { display:flex;gap:3px;overflow-x:auto;padding:4px 0;scrollbar-width:none; }
  .celv::-webkit-scrollbar { display:none; }
  .celvi { flex:0 0 34px;height:40px;border-radius:7px;border:1.5px solid rgba(255,255,255,.05);
    background:rgba(255,255,255,.02);cursor:pointer;font-family:inherit;
    display:flex;flex-direction:column;align-items:center;justify-content:center;transition:all .15s; }
  .celvi:hover:not(.lk) { border-color:rgba(46,204,113,.25); }
  .celvi .ln { font-size:10px;font-weight:800;color:rgba(255,255,255,.5); }
  .celvi .ls { font-size:6px;color:#eab308;margin-top:1px; }
  .celvi.lk { opacity:.25;cursor:default; }
  .celvi.cu { border-color:#22c55e;background:rgba(34,197,94,.12); }
  .celvi.cu .ln { color:#22c55e; }
  .cego { width:100%;padding:15px 0;border-radius:14px;border:none;cursor:pointer;font-family:inherit;
    font-size:18px;font-weight:900;letter-spacing:5px;color:#fff;
    background:linear-gradient(135deg,#16a34a,#22c55e);margin-top:16px;
    box-shadow:0 4px 24px rgba(34,197,94,.3);animation:cePl 2.5s ease-in-out infinite;transition:all .15s; }
  .cego:hover { box-shadow:0 6px 32px rgba(34,197,94,.45); }
  .cego:active { transform:scale(.97); }
  .ceft { display:flex;justify-content:space-between;align-items:center;margin-top:12px; }
  .ceft span { font-size:8px;color:rgba(255,255,255,.15); }
  .cebk { background:rgba(255,255,255,.05);border:none;color:rgba(255,255,255,.3);border-radius:7px;
    padding:6px 12px;cursor:pointer;font-family:inherit;font-size:9px;font-weight:600;transition:all .2s; }
  .cebk:hover { background:rgba(255,255,255,.08);color:rgba(255,255,255,.5); }
  .cest { text-align:center;font-size:9px;color:rgba(255,255,255,.2);margin-top:6px; }
</style>
<div class="ceg">
  <div class="ceh">
    <svg width="56" height="70" viewBox="0 0 56 70" fill="none">
      <rect x="5" y="5" width="46" height="62" rx="10" fill="rgba(0,0,0,.25)"/>
      <defs><linearGradient id="cg" x1="3" y1="0" x2="3" y2="64"><stop stop-color="#86efac"/><stop offset=".5" stop-color="#22c55e"/><stop offset="1" stop-color="#15803d"/></linearGradient></defs>
      <rect x="3" y="2" width="50" height="64" rx="10" fill="url(#cg)"/>
      <rect x="3" y="2" width="5" height="64" rx="3" fill="#15803d" opacity=".5"/>
      <rect x="48" y="2" width="5" height="64" rx="3" fill="#15803d" opacity=".5"/>
      <rect x="9" y="10" width="38" height="14" rx="4" fill="#14532d"/>
      <polygon points="28,30 34,40 22,40" fill="white" opacity=".85"/>
      <rect x="8" y="28" width="40" height="14" rx="4" fill="#86efac" opacity=".6"/>
      <rect x="11" y="44" width="34" height="10" rx="3" fill="#14532d"/>
      <rect x="13" y="45" width="10" height="6" rx="1" fill="rgba(255,255,255,.12)"/>
      <circle cx="11" cy="7" r="3" fill="#fef3c7"/><circle cx="11" cy="7" r="4.5" fill="#fef3c7" opacity=".25"/>
      <circle cx="45" cy="7" r="3" fill="#fef3c7"/><circle cx="45" cy="7" r="4.5" fill="#fef3c7" opacity=".25"/>
      <rect x="7" y="59" width="6" height="3" rx="1.5" fill="#ef4444"/>
      <rect x="43" y="59" width="6" height="3" rx="1.5" fill="#ef4444"/>
      <circle cx="2" cy="18" r="3" fill="#1e293b"/><circle cx="54" cy="18" r="3" fill="#1e293b"/>
      <circle cx="2" cy="50" r="3" fill="#1e293b"/><circle cx="54" cy="50" r="3" fill="#1e293b"/>
      <rect x="0" y="17" width="4" height="4" rx="1.5" fill="#15803d"/>
      <rect x="52" y="17" width="4" height="4" rx="1.5" fill="#15803d"/>
      <rect x="3" y="2" width="50" height="64" rx="10" stroke="#15803d" stroke-width="1.2" fill="none"/>
    </svg>
    <div class="cet">CAR ESCAPE</div>
    <div class="ces">PARKING JAM PUZZLE</div>
  </div>
  <div class="ceb">
    <div class="cel">MODE</div>
    <div class="cesw">
      <button data-m="campaign" class="${this.mode === 'campaign' ? 'on' : ''}">CAMPAIGN</button>
      <button data-m="endless" class="${this.mode === 'endless' ? 'on' : ''}">ENDLESS</button>
    </div>
    <div class="cel">DIFFICULTY</div>
    <div class="cedr">
      <button data-d="easy" class="${this.diff === 'easy' ? 'oe' : ''}"><span class="di">😊</span><span class="dn">EASY</span></button>
      <button data-d="normal" class="${this.diff === 'normal' ? 'on' : ''}"><span class="di">⚡</span><span class="dn">NORMAL</span></button>
      <button data-d="hard" class="${this.diff === 'hard' ? 'oh' : ''}"><span class="di">🔥</span><span class="dn">HARD</span></button>
    </div>
    <div class="cel">LEVELS</div>
    <div class="celv">${LEVELS.map((_, i) => {
      const s = this.stars[i] || 0;
      const ok = i < maxU;
      const cu = i === Math.min(maxU - 1, LEVELS.length - 1);
      return `<button class="celvi${ok ? '' : ' lk'}${cu ? ' cu' : ''}" data-l="${i}" ${ok ? '' : 'disabled'}>
        <span class="ln">${i + 1}</span><span class="ls">${s > 0 ? '★'.repeat(s) + '☆'.repeat(3 - s) : ok ? '···' : '🔒'}</span>
      </button>`;
    }).join('')}</div>
    <button class="cego">START</button>
    <div class="cest">Best: ${this.hs.toLocaleString()} · ${clrd}/${LEVELS.length} · ${totS}★</div>
    <div class="ceft"><span>${totS} stars</span><button class="cebk">← Hub</button></div>
  </div>
</div>`;
    document.body.appendChild(el);
    this.menuEl = el;

    el.querySelectorAll<HTMLButtonElement>('.cesw button').forEach(b => b.addEventListener('click', () => {
      this.mode = b.dataset.m as Mode;
      el.querySelectorAll('.cesw button').forEach(x => x.classList.remove('on'));
      b.classList.add('on');
      this.save(); SFX.uiClick();
    }));

    const dm: Record<string, string> = { easy: 'oe', normal: 'on', hard: 'oh' };
    el.querySelectorAll<HTMLButtonElement>('.cedr button').forEach(b => b.addEventListener('click', () => {
      this.diff = b.dataset.d as Diff;
      el.querySelectorAll('.cedr button').forEach(x => { x.className = ''; });
      b.classList.add(dm[this.diff]);
      this.save(); SFX.uiClick();
    }));

    el.querySelectorAll<HTMLButtonElement>('.celvi').forEach(b => b.addEventListener('click', () => {
      const lv = parseInt(b.dataset.l!);
      if (lv < maxU) { this.level = lv; this.start(); SFX.uiClick(); }
    }));

    el.querySelector('.cego')!.addEventListener('click', () => { this.start(); SFX.uiClick(); });
    el.querySelector('.cebk')!.addEventListener('click', () => { window.location.href = '/'; });
    el.querySelector('.celvi.cu')?.scrollIntoView({ inline: 'center', behavior: 'smooth' });
  }

  // ── Start ─────────────────────────────────────────────────────
  private start() {
    if (this.menuEl) this.menuEl.style.display = 'none';
    this.killOv();
    this.scene = 'play';
    this.score = 0; this.combo = 0; this.comboT = 0; this.maxC = 0; this.miss = 0;
    this.puffs = []; this.confetti = [];
    this.timer = this.diff === 'hard' ? 120 : 0;
    if (this.mode === 'campaign') {
      if (this.level >= LEVELS.length) this.level = 0;
      this.loadLevel(LEVELS[this.level]);
    } else { this.eW = 0; this.eC = 0; this.genE(); }
  }

  private genE() {
    const n = Math.min(55 + this.eW * 4, 80);
    const cc = Math.min(3 + this.eW, 8);
    const bc = Math.min(.05 + this.eW * .025, .35);
    this.loadLevel(genLevel(n, cc, bc));
  }

  // ── Overlays ──────────────────────────────────────────────────
  private showOv(h: string) {
    this.killOv();
    const el = document.createElement('div');
    el.id = 'ce-ov';
    el.style.cssText = `position:fixed;inset:0;z-index:100;display:flex;align-items:center;justify-content:center;
      background:rgba(0,0,0,.55);font-family:'SF Pro Display','Segoe UI',system-ui,sans-serif;`;
    el.innerHTML = h;
    document.body.appendChild(el);
    this.ovEl = el;
  }
  private killOv() { if (this.ovEl) { this.ovEl.remove(); this.ovEl = null; } }

  private onWin() {
    this.scene = 'win'; SFX.ceLevelClear();
    let st = 1;
    if (this.miss === 0) st = 3; else if (this.miss <= 3) st = 2;
    const pts = this.total * 80 + this.maxC * 50 + (st === 3 ? 500 : st === 2 ? 200 : 0);
    this.score += pts;
    if (this.mode === 'campaign') {
      if (!this.stars[this.level] || st > this.stars[this.level]) this.stars[this.level] = st;
      this.save();
      checkAchievement('ce_clear10', this.stars.filter(s => s > 0).length >= 10);
      checkAchievement('ce_clear30', this.stars.filter(s => s > 0).length >= 30);
    }
    Storage.setHighScore('car-escape', this.score);
    for (let i = 0; i < 50; i++)
      this.confetti.push({ x: GW / 2 + rng(-80, 80), y: GH * .35, vx: rng(-180, 180), vy: rng(-350, -80),
        s: rng(3, 6), life: rng(1.5, 2.5), max: 2.5, c: PAL[CK[rngI(0, 7)]].body });

    const ss = '★'.repeat(st) + '☆'.repeat(3 - st);
    const nx = (this.mode === 'campaign' && this.level < LEVELS.length - 1) || this.mode === 'endless';
    this.showOv(`<div style="text-align:center;max-width:300px;padding:28px;background:rgba(15,18,26,.94);
      backdrop-filter:blur(20px);border-radius:22px;border:1px solid rgba(255,255,255,.06);
      box-shadow:0 20px 60px rgba(0,0,0,.5)">
      <div style="font-size:40px;margin-bottom:6px">🎉</div>
      <div style="font-size:20px;font-weight:900;color:#22c55e;margin-bottom:4px">CLEARED!</div>
      <div style="font-size:32px;color:#eab308;margin-bottom:8px">${ss}</div>
      <div style="font-size:14px;font-weight:700;color:#fff;margin-bottom:2px">+${pts}</div>
      <div style="font-size:10px;color:rgba(255,255,255,.35);margin-bottom:18px">Combo: ${this.maxC}x · Miss: ${this.miss}</div>
      ${nx ? `<button id="ce-nx" style="padding:12px 40px;border-radius:12px;border:none;cursor:pointer;
        background:linear-gradient(135deg,#16a34a,#22c55e);color:#fff;font-size:14px;font-weight:800;
        letter-spacing:2px;font-family:inherit;box-shadow:0 4px 20px rgba(34,197,94,.3)">NEXT →</button><br>` : ''}
      <button id="ce-mn" style="padding:7px 18px;border-radius:8px;border:none;cursor:pointer;margin-top:8px;
        background:rgba(255,255,255,.06);color:rgba(255,255,255,.4);font-size:10px;font-family:inherit;font-weight:600">MENU</button>
    </div>`);
    this.ovEl?.querySelector('#ce-nx')?.addEventListener('click', () => {
      this.killOv();
      if (this.mode === 'campaign') { this.level++; this.start(); }
      else { this.eW++; this.miss = 0; this.combo = 0; this.genE(); this.scene = 'play'; }
    });
    this.ovEl?.querySelector('#ce-mn')?.addEventListener('click', () => { this.killOv(); this.toMenu(); });
  }

  private onLose() {
    this.scene = 'lose'; SFX.ceGameOver();
    Storage.setHighScore('car-escape', this.score);
    if (this.mode === 'endless') checkAchievement('ce_endless100', this.eC >= 100);
    this.showOv(`<div style="text-align:center;max-width:300px;padding:28px;background:rgba(15,18,26,.94);
      backdrop-filter:blur(20px);border-radius:22px;border:1px solid rgba(255,255,255,.06);
      box-shadow:0 20px 60px rgba(0,0,0,.5)">
      <div style="font-size:40px;margin-bottom:6px">⏰</div>
      <div style="font-size:20px;font-weight:900;color:#ef4444;margin-bottom:4px">TIME'S UP!</div>
      <div style="font-size:14px;font-weight:700;color:#fff;margin-bottom:2px">Score: ${this.score}</div>
      <div style="font-size:10px;color:rgba(255,255,255,.35);margin-bottom:18px">Cleared: ${this.total - this.carsLeft}</div>
      <button id="ce-rt" style="padding:12px 40px;border-radius:12px;border:none;cursor:pointer;
        background:linear-gradient(135deg,#dc2626,#ef4444);color:#fff;font-size:14px;font-weight:800;
        letter-spacing:2px;font-family:inherit;box-shadow:0 4px 20px rgba(239,68,68,.3)">RETRY</button><br>
      <button id="ce-mn2" style="padding:7px 18px;border-radius:8px;border:none;cursor:pointer;margin-top:8px;
        background:rgba(255,255,255,.06);color:rgba(255,255,255,.4);font-size:10px;font-family:inherit;font-weight:600">MENU</button>
    </div>`);
    this.ovEl?.querySelector('#ce-rt')?.addEventListener('click', () => { this.killOv(); this.start(); });
    this.ovEl?.querySelector('#ce-mn2')?.addEventListener('click', () => { this.killOv(); this.toMenu(); });
  }

  private toMenu() { this.scene = 'menu'; this.killOv(); this.buildMenu(); if (this.menuEl) this.menuEl.style.display = 'flex'; }

  // ── Loop ──────────────────────────────────────────────────────
  private tick(t: number) {
    const dt = Math.min((t - this.pt) / 1000, .05);
    this.pt = t;
    this.update(dt);
    this.draw();
    requestAnimationFrame(t2 => this.tick(t2));
  }

  private update(dt: number) {
    for (let i = this.puffs.length - 1; i >= 0; i--) {
      const p = this.puffs[i];
      p.x += p.vx * dt; p.y += p.vy * dt; p.vy -= 15 * dt; p.r += dt * 5;
      p.life -= dt; if (p.life <= 0) this.puffs.splice(i, 1);
    }
    for (let i = this.confetti.length - 1; i >= 0; i--) {
      const p = this.confetti[i];
      p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 280 * dt;
      p.life -= dt; if (p.life <= 0) this.confetti.splice(i, 1);
    }
    if (this.scene === 'menu') {
      for (const mc of this.menuCars) {
        mc.x += mc.vx * dt;
        if (mc.vx > 0 && mc.x > GW + 60) mc.x = -50;
        if (mc.vx < 0 && mc.x < -60) mc.x = GW + 50;
      }
    }
    if (this.scene !== 'play') return;

    if (this.comboT > 0) { this.comboT -= dt; if (this.comboT <= 0) this.combo = 0; }
    if (this.timer > 0) { this.timer -= dt; if (this.timer <= 0) { this.timer = 0; this.onLose(); return; } }
    for (const car of this.cars) { if (car.shake > 0) car.shake = Math.max(0, car.shake - dt); }

    for (const car of this.cars) {
      if (car.st === 'rise') {
        car.py -= car.spd * dt;
        if (Math.random() < .45) {
          this.puffs.push({ x: car.px + CARW / 2 + rng(-6, 6),
            y: car.py + (car.size === 2 ? CH * 2 : CARH) + 2,
            vx: rng(-6, 6), vy: rng(8, 25), r: rng(2, 4), life: .45, max: .45 });
        }
        if (car.py <= Q_Y + 6) {
          car.py = Q_Y + 6;
          car.st = 'queue';
          car.qs = this.queue.length;
          car.qtx = Q_X + car.qs * Q_SW + (Q_SW - CARW) / 2;
          this.queue.push(car);
          SFX.carExit();
          const ap = this.people.filter(p => p.on);
          if (ap.length > 0) ap[ap.length - 1].on = false;
        }
      }
      if (car.st === 'queue') { car.px += (car.qtx - car.px) * Math.min(1, dt * 10); }
      if (car.st === 'exit') {
        car.px += 500 * dt;
        if (Math.random() < .25) {
          this.puffs.push({ x: car.px - 3, y: car.py + CARH / 2 + rng(-3, 3),
            vx: rng(-20, -4), vy: rng(-5, 5), r: rng(2, 4), life: .3, max: .3 });
        }
        if (car.px > GW + 60) { car.st = 'gone'; this.carsLeft--; this.eC++; this.score += 50 + this.combo * 20; }
      }
    }

    const idle = this.cars.filter(c => c.st === 'lot').length;
    if (this.queue.length >= Q_SLOTS || (idle === 0 && this.queue.length > 0)) {
      this.drainT += dt;
      if (this.drainT >= .3) { for (const qc of this.queue) qc.st = 'exit'; this.queue = []; this.drainT = 0; }
    }
    this.cars = this.cars.filter(c => c.st !== 'gone');
    if (this.cars.length === 0) {
      if (this.mode === 'endless') { this.eW++; this.miss = 0; this.genE(); }
      else this.onWin();
    }
  }

  // ── Render ────────────────────────────────────────────────────
  private draw() {
    const c = this.c;

    if (this.scene === 'menu') {
      // Dark animated background
      const g = c.createLinearGradient(0, 0, 0, GH);
      g.addColorStop(0, '#141820');
      g.addColorStop(.5, '#1a2030');
      g.addColorStop(1, '#101418');
      c.fillStyle = g;
      c.fillRect(0, 0, GW, GH);
      c.strokeStyle = 'rgba(255,255,255,.03)';
      c.lineWidth = 1;
      c.setLineDash([10, 8]);
      for (let y = 40; y < GH; y += 80) { c.beginPath(); c.moveTo(0, y); c.lineTo(GW, y); c.stroke(); }
      c.setLineDash([]);
      for (const mc of this.menuCars) {
        c.globalAlpha = .25;
        drawCar(c, mc.x, mc.y, 30, 38, PAL[mc.c] || PAL.red, true);
      }
      c.globalAlpha = 1;
      return;
    }

    // ── Sky gradient ──
    const sg = c.createLinearGradient(0, 0, 0, ROAD_Y);
    sg.addColorStop(0, COL.sky);
    sg.addColorStop(1, COL.grass);
    c.fillStyle = sg;
    c.fillRect(0, 0, GW, ROAD_Y);

    // ── Grass ──
    c.fillStyle = COL.grass;
    c.fillRect(0, ROAD_Y - 16, GW, 16);

    // ── Building ──
    c.fillStyle = '#d4a0a0';
    rr(c, 8, 8, 48, 48, 5); c.fill();
    c.fillStyle = '#b91c1c';
    c.fillRect(8, 8, 48, 12);
    c.fillStyle = '#87ceeb';
    c.fillRect(16, 26, 12, 12); c.fillRect(36, 26, 12, 12);
    c.fillStyle = '#92400e';
    rr(c, 22, 42, 16, 14, 2); c.fill();

    // ── Trees ──
    for (const tx of [80, 135, 195, 260, 325, 385]) {
      c.fillStyle = '#5c3d0e';
      c.fillRect(tx - 2, ROAD_Y - 30, 4, 16);
      c.fillStyle = '#15803d';
      c.beginPath(); c.arc(tx, ROAD_Y - 34, 11, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#22c55e';
      c.beginPath(); c.arc(tx - 4, ROAD_Y - 30, 8, 0, Math.PI * 2); c.fill();
      c.beginPath(); c.arc(tx + 4, ROAD_Y - 31, 7, 0, Math.PI * 2); c.fill();
    }

    // ── Passengers ──
    for (const p of this.people) { if (p.on) drawPerson(c, p.x, 50, p.c); }

    // ── Signpost ──
    c.fillStyle = '#5c3d0e';
    c.fillRect(GW / 2 - 1.5, 10, 3, 22);
    c.fillStyle = '#92400e';
    rr(c, GW / 2 - 28, 6, 56, 18, 4); c.fill();
    c.fillStyle = '#fff';
    c.font = 'bold 11px system-ui';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(`${this.carsLeft} Left`, GW / 2, 15);

    // ── Road ──
    c.fillStyle = COL.road;
    c.fillRect(0, ROAD_Y, GW, ROAD_H);
    c.fillStyle = COL.edge;
    c.fillRect(0, ROAD_Y, GW, 2.5);
    c.fillRect(0, ROAD_Y + ROAD_H - 2.5, GW, 2.5);
    c.strokeStyle = '#fff';
    c.lineWidth = 1.5;
    c.setLineDash([12, 8]);
    c.beginPath(); c.moveTo(0, ROAD_Y + ROAD_H / 2); c.lineTo(GW, ROAD_Y + ROAD_H / 2); c.stroke();
    c.setLineDash([]);
    // Crosswalk
    for (let i = 0; i < 5; i++) {
      c.fillStyle = '#fff';
      c.fillRect(GW * .6 + i * 14, ROAD_Y + 5, 8, ROAD_H - 10);
    }
    c.fillStyle = 'rgba(255,255,255,.4)';
    c.font = 'bold 11px system-ui';
    c.textAlign = 'right';
    c.fillText('EXIT →', GW - 8, ROAD_Y + ROAD_H / 2);

    // ── Queue ──
    c.fillStyle = COL.queue;
    c.fillRect(0, Q_Y, GW, Q_H);
    c.strokeStyle = '#8a9098';
    c.lineWidth = 1;
    c.setLineDash([5, 3]);
    for (let i = 0; i < Q_SLOTS; i++) {
      rr(c, Q_X + i * Q_SW + 3, Q_Y + 5, Q_SW - 6, Q_H - 10, 5);
      c.stroke();
    }
    c.setLineDash([]);
    c.fillStyle = '#7a8188';
    c.fillRect(0, Q_Y + Q_H, GW, 2);

    // Queue cars + exiting
    for (const car of [...this.queue, ...this.cars.filter(cc => cc.st === 'exit')]) {
      if (car.st === 'gone') continue;
      drawCar(c, car.px, car.py, CARW, CARH, PAL[car.color] || PAL.red, false);
    }

    // ── Parking lot (CLEAN concrete, zero lines) ──
    c.fillStyle = COL.lot;
    c.fillRect(0, LOT_Y - 6, GW, GH - LOT_Y + 6);
    // Subtle lot edge shadow
    const ls = c.createLinearGradient(0, LOT_Y - 6, 0, LOT_Y + 6);
    ls.addColorStop(0, 'rgba(0,0,0,.12)');
    ls.addColorStop(1, 'transparent');
    c.fillStyle = ls;
    c.fillRect(0, LOT_Y - 6, GW, 12);

    // ── Lot cars ──
    for (const car of this.cars) {
      if (car.st !== 'lot' && car.st !== 'rise') continue;
      const p = PAL[car.color] || PAL.red;
      let dx = car.px, dy = car.py;
      const ch = car.size === 2 ? CH * 2 - CPAD * 2 : CARH;
      if (car.shake > 0) dx += Math.sin(car.shake * 50) * 3;
      drawCar(c, dx, dy, CARW, ch, p, true);

      if (car.st === 'lot' && this.pathOk(car)) {
        const pulse = .3 + .25 * Math.sin(performance.now() / 250);
        c.strokeStyle = `rgba(34,197,94,${pulse})`;
        c.lineWidth = 2;
        rr(c, dx - 2, dy - 2, CARW + 4, ch + 4, 9);
        c.stroke();
      }
    }

    // ── Puffs ──
    for (const p of this.puffs) {
      c.fillStyle = `rgba(220,225,230,${(p.life / p.max) * .65})`;
      c.beginPath(); c.arc(p.x, p.y, p.r, 0, Math.PI * 2); c.fill();
    }
    // ── Confetti ──
    for (const p of this.confetti) {
      c.globalAlpha = p.life / p.max;
      c.fillStyle = p.c;
      c.fillRect(p.x - p.s / 2, p.y - p.s / 2, p.s, p.s);
    }
    c.globalAlpha = 1;

    // ── HUD (between queue and lot) ──
    const hy = Q_Y + Q_H + 5;
    c.fillStyle = 'rgba(30,41,59,.85)';
    rr(c, GW / 2 - 50, hy, 100, 22, 6); c.fill();
    c.fillStyle = '#fff';
    c.font = 'bold 11px system-ui';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(this.mode === 'campaign' ? `LEVEL ${this.level + 1}` : `WAVE ${this.eW + 1}`, GW / 2, hy + 11);

    c.fillStyle = 'rgba(30,41,59,.85)';
    rr(c, GW - 68, hy, 58, 22, 6); c.fill();
    c.fillStyle = '#eab308';
    c.font = 'bold 10px system-ui';
    c.fillText(`${this.score}`, GW - 39, hy + 11);

    if (this.combo > 1) {
      c.font = 'bold 18px system-ui';
      c.fillStyle = '#f97316';
      c.textAlign = 'center';
      c.fillText(`${this.combo}x COMBO!`, GW / 2, LOT_Y - 10);
    }
    if (this.diff === 'hard' && this.timer > 0) {
      c.fillStyle = this.timer < 20 ? 'rgba(239,68,68,.85)' : 'rgba(30,41,59,.85)';
      rr(c, 10, hy, 54, 22, 6); c.fill();
      c.fillStyle = '#fff';
      c.font = 'bold 10px system-ui';
      c.textAlign = 'center';
      c.fillText(`⏱${Math.ceil(this.timer)}`, 37, hy + 11);
    }
  }

  private pathOk(car: Car): boolean {
    for (let r = car.row - 1; r >= 0; r--) {
      const v = this.grid[r]?.[car.col];
      if (v !== null && v !== undefined && v !== car.id) return false;
    }
    return true;
  }
}

new Game();
