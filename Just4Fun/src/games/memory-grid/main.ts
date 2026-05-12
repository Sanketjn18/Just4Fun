import { Storage } from '../../shared/storage';
import { SFX } from '../../shared/audio';
import { Music } from '../../shared/music';
import { settings } from '../../shared/settings';
import { createSettingsUI } from '../../shared/settings-ui';
import { checkAchievement } from '../../shared/unlockables';

// ── Constants ────────────────────────────────────────────────────────
const GW = 520;
const GH = 720;
const GRID_AREA = 410;
const TILE_PAD = 8;
const GRID_TOP = 160;
const TILE_COLORS = ['#22d3ee', '#e879f9', '#fde047'];
const TILE_DARK = '#252540';
const TILE_BORDER = '#3d3d5c';
const TILE_INNER = '#1e1e36';
const BG = '#0a0a16';

// ── Types ────────────────────────────────────────────────────────────
type Mode = 'classic' | 'timed' | 'zen';
type Difficulty = 'easy' | 'normal' | 'hard';
type Phase = 'menu' | 'getReady' | 'revealing' | 'memorize' | 'hiding' | 'input' | 'correct' | 'wrong' | 'gameOver';

interface Particle {
  x: number; y: number; vx: number; vy: number;
  life: number; maxLife: number; color: string; size: number;
}

interface DiffCfg {
  lives: number;
  viewMult: number;
  label: string;
  color: string;
}

const DIFFS: Record<Difficulty, DiffCfg> = {
  easy:   { lives: 5, viewMult: 1.4, label: 'Easy',   color: '#22c55e' },
  normal: { lives: 3, viewMult: 1.0, label: 'Normal', color: '#3b82f6' },
  hard:   { lives: 2, viewMult: 0.65, label: 'Hard',  color: '#ef4444' },
};

// ── Helpers ──────────────────────────────────────────────────────────
function clamp(v: number, lo: number, hi: number) { return v < lo ? lo : v > hi ? hi : v; }
function rand(lo: number, hi: number) { return lo + Math.random() * (hi - lo); }
function randInt(lo: number, hi: number) { return Math.floor(rand(lo, hi + 1)); }
function hexRgba(hex: string, a: number): string {
  const r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r},${g},${b},${a})`;
}
function shuffleArray<T>(arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i--) { const j = randInt(0, i); [arr[i], arr[j]] = [arr[j], arr[i]]; }
  return arr;
}

function getRoundCfg(round: number): { gridSize: number; tileCount: number } {
  if (round <= 2) return { gridSize: 3, tileCount: 3 };
  if (round <= 4) return { gridSize: 4, tileCount: 4 };
  if (round <= 6) return { gridSize: 4, tileCount: 5 };
  if (round <= 8) return { gridSize: 5, tileCount: 6 };
  if (round <= 10) return { gridSize: 5, tileCount: 7 };
  if (round <= 13) return { gridSize: 5, tileCount: 8 };
  if (round <= 16) return { gridSize: 6, tileCount: 9 };
  if (round <= 20) return { gridSize: 6, tileCount: 10 };
  return { gridSize: 6, tileCount: Math.min(15, 10 + Math.floor((round - 20) / 3)) };
}

function getViewTime(tileCount: number, diff: Difficulty, speedMod: boolean): number {
  const base = 1.8 + tileCount * 0.18;
  const time = base * DIFFS[diff].viewMult;
  return speedMod ? time * 0.55 : time;
}

function getTileSize(gridSize: number): number {
  return Math.floor((GRID_AREA - (gridSize - 1) * TILE_PAD) / gridSize);
}

function shiftPattern(pattern: Map<string, number>, gridSize: number): Map<string, number> {
  const transforms = ['rotCW', 'mirrorH', 'shiftR', 'shiftD'];
  const t = transforms[randInt(0, transforms.length - 1)];
  const out = new Map<string, number>();
  for (const [key, color] of pattern) {
    const [r, c] = key.split(',').map(Number);
    let nr: number, nc: number;
    switch (t) {
      case 'rotCW':  nr = c; nc = gridSize - 1 - r; break;
      case 'mirrorH': nr = r; nc = gridSize - 1 - c; break;
      case 'shiftR': nr = r; nc = (c + 1) % gridSize; break;
      default:       nr = (r + 1) % gridSize; nc = c; break;
    }
    out.set(`${nr},${nc}`, color);
  }
  return out;
}

// ── Main Game Class ──────────────────────────────────────────────────
class MemoryGridGame {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;

  // State
  private phase: Phase = 'menu';
  private mode: Mode = 'classic';
  private diff: Difficulty = 'normal';

  // Challenge modifiers
  private modSpeed = false;
  private modShift = false;
  private modColor = false;
  private unlockedMods: Set<string> = new Set();

  // Round
  private round = 1;
  private gridSize = 3;
  private tileCount = 3;
  private tileSize = 120;

  // Pattern & selection — value = colorIndex (0,1,2)
  private pattern = new Map<string, number>();
  private selected = new Map<string, number>();
  private revealOrder: string[] = [];
  private revealIdx = 0;

  // Timers
  private phaseTimer = 0;
  private viewTime = 2;
  private revealInterval = 0.12;

  // Gameplay
  private lives = 3;
  private score = 0;
  private combo = 0;
  private bestCombo = 0;
  private timedClock = 60;
  private shiftApplied = false;

  // Visuals
  private particles: Particle[] = [];
  private shakeTimer = 0;
  private shakeAmt = 0;
  private bgStars: { x: number; y: number; s: number; b: number }[] = [];
  private tileAnims = new Map<string, { scale: number; glow: number }>();

  // Menu demo animation
  private demoGrid = 4;
  private demoTiles = new Map<string, { color: string; t: number; dur: number }>();
  private demoTimer = 0;
  private demoWave = 0;

  // Persistence
  private highScore = 0;
  private highRound = 0;
  private timedBest = 0;

  // UI
  private menuEl: HTMLDivElement | null = null;
  private overlayEl: HTMLDivElement | null = null;
  private settingsUI: ReturnType<typeof createSettingsUI> | null = null;
  private lastTime = 0;

  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = GW;
    this.canvas.height = GH;
    this.ctx = this.canvas.getContext('2d')!;
    this.canvas.style.cssText = `position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);image-rendering:pixelated;cursor:default;`;
    document.body.appendChild(this.canvas);
    this.resize();
    window.addEventListener('resize', () => this.resize());

    this.loadProgress();
    this.initStars();
    this.initInput();
    this.settingsUI = createSettingsUI('memory-grid', { sections: ['audio', 'visual'] });
    this.buildMenu();

    Music.playMood('default', 'memory-grid');
    this.lastTime = performance.now();
    requestAnimationFrame(t => this.loop(t));
  }

  private resize(): void {
    const scale = Math.min(window.innerWidth / GW, window.innerHeight / GH) * 0.98;
    this.canvas.style.width = `${GW * scale}px`;
    this.canvas.style.height = `${GH * scale}px`;
  }

  private initStars(): void {
    this.bgStars = [];
    for (let i = 0; i < 50; i++) this.bgStars.push({ x: rand(0, GW), y: rand(0, GH), s: rand(0.5, 1.8), b: rand(0.15, 0.5) });
  }

  // ── Persistence ─────────────────────────────────────────────────
  private loadProgress(): void {
    this.diff = (Storage.get<string>('mg_diff', 'normal') as Difficulty) || 'normal';
    this.mode = (Storage.get<string>('mg_mode', 'classic') as Mode) || 'classic';
    this.highScore = Storage.getHighScore('memory-grid');
    this.highRound = Storage.get<number>('mg_highRound', 0);
    this.timedBest = Storage.get<number>('mg_timedBest', 0);
    const mods = Storage.get<string[]>('mg_mods', []);
    this.unlockedMods = new Set(mods);
    this.modSpeed = false; this.modShift = false; this.modColor = false;
  }
  private saveProgress(): void {
    Storage.set('mg_diff', this.diff);
    Storage.set('mg_mode', this.mode);
    Storage.set('mg_highRound', this.highRound);
    Storage.set('mg_timedBest', this.timedBest);
    Storage.set('mg_mods', Array.from(this.unlockedMods));
  }
  private unlockMod(mod: string): void {
    if (!this.unlockedMods.has(mod)) {
      this.unlockedMods.add(mod);
      this.saveProgress();
    }
  }

  // ── Input ───────────────────────────────────────────────────────
  private initInput(): void {
    const handleClick = (clientX: number, clientY: number) => {
      if (this.phase !== 'input') return;
      const tile = this.getTileAt(clientX, clientY);
      if (!tile) return;
      const key = `${tile.row},${tile.col}`;

      if (this.modColor) {
        const cur = this.selected.get(key);
        const maxColors = this.round >= 10 ? 3 : 2;
        if (cur === undefined) {
          this.selected.set(key, 0);
          SFX.tileSelect();
        } else if (cur < maxColors - 1) {
          this.selected.set(key, cur + 1);
          SFX.tileSelect();
        } else {
          this.selected.delete(key);
        }
      } else {
        if (this.selected.has(key)) {
          this.selected.delete(key);
        } else {
          this.selected.set(key, 0);
          SFX.tileSelect();
        }
      }

      if (this.selected.size === this.tileCount) {
        this.checkAnswer();
      }
    };

    this.canvas.addEventListener('click', e => {
      handleClick(e.clientX, e.clientY);
    });
    this.canvas.addEventListener('touchstart', e => {
      e.preventDefault();
      if (e.touches.length > 0) handleClick(e.touches[0].clientX, e.touches[0].clientY);
    }, { passive: false });
  }

  private getTileAt(clientX: number, clientY: number): { row: number; col: number } | null {
    const rect = this.canvas.getBoundingClientRect();
    const x = (clientX - rect.left) / rect.width * GW;
    const y = (clientY - rect.top) / rect.height * GH;
    const ts = this.tileSize;
    const gridPx = this.gridSize * ts + (this.gridSize - 1) * TILE_PAD;
    const gx = (GW - gridPx) / 2;
    const gy = GRID_TOP;
    const col = Math.floor((x - gx) / (ts + TILE_PAD));
    const row = Math.floor((y - gy) / (ts + TILE_PAD));
    if (row < 0 || row >= this.gridSize || col < 0 || col >= this.gridSize) return null;
    const tx = gx + col * (ts + TILE_PAD);
    const ty = gy + row * (ts + TILE_PAD);
    if (x >= tx && x <= tx + ts && y >= ty && y <= ty + ts) return { row, col };
    return null;
  }

  // ── Menu ────────────────────────────────────────────────────────
  private buildMenu(): void {
    if (this.menuEl) this.menuEl.remove();
    const el = document.createElement('div');
    el.id = 'mg-menu';

    const hasSpeed = this.unlockedMods.has('speed');
    const hasShift = this.unlockedMods.has('shift');
    const hasColor = this.unlockedMods.has('color');

    el.innerHTML = `
<style>
  @keyframes mgFade { from{opacity:0;transform:translateY(4px)} to{opacity:1;transform:translateY(0)} }
  @keyframes mgFlicker { 0%,100%{opacity:1} 92%{opacity:1} 93%{opacity:0.7} 94%{opacity:1} }
  @keyframes mgPulseGlow { 0%,100%{box-shadow:0 0 12px rgba(34,211,238,0.15),inset 0 0 30px rgba(34,211,238,0.03)}
    50%{box-shadow:0 0 30px rgba(34,211,238,0.25),inset 0 0 40px rgba(34,211,238,0.05)} }

  #mg-menu { position:fixed;inset:0;z-index:50;display:flex;align-items:center;justify-content:center;
    font-family:'Courier New',monospace;color:#c8d6e5;overflow-y:auto;
    background:radial-gradient(ellipse at center,rgba(10,10,22,0.5),rgba(4,4,12,0.7)); }
  #mg-menu::after { content:'';position:fixed;inset:0;pointer-events:none;
    background:repeating-linear-gradient(transparent,transparent 2px,rgba(0,0,0,0.04) 2px,rgba(0,0,0,0.04) 3px); }

  /* ── Main card — looks like a big game tile ── */
  .mg-card { width:min(460px,94vw);position:relative;padding:0;overflow:hidden;
    background:#1a1a30;border-radius:4px;
    border-top:3px solid #3d3d6a;border-left:3px solid #3d3d6a;
    border-bottom:3px solid #0e0e1e;border-right:3px solid #0e0e1e;
    box-shadow:0 0 40px rgba(0,0,0,0.8),0 0 20px rgba(34,211,238,0.08);
    animation:mgPulseGlow 4s ease-in-out infinite; }
  .mg-inner { padding:28px 22px;position:relative; }
  .mg-card::before { content:'';position:absolute;inset:3px;
    border-top:2px solid #2a2a4a;border-left:2px solid #2a2a4a;
    border-bottom:2px solid #121224;border-right:2px solid #121224;
    border-radius:2px;pointer-events:none; }

  /* ── Title ── */
  .mg-title { text-align:center;font-size:28px;font-weight:900;letter-spacing:6px;
    color:#22d3ee;text-shadow:0 0 20px rgba(34,211,238,0.7),0 0 50px rgba(34,211,238,0.25),0 2px 0 #0c5c6e;
    margin-bottom:2px;animation:mgFlicker 6s ease-in-out infinite; }
  .mg-sub { text-align:center;font-size:10px;color:#5eead4;letter-spacing:6px;margin-bottom:16px;
    text-shadow:0 0 6px rgba(94,234,212,0.3); }
  .mg-sep { height:2px;background:linear-gradient(90deg,transparent,#3d3d6a 20%,#3d3d6a 80%,transparent);
    margin:0 -22px 14px;position:relative; }
  .mg-sep::after { content:'';position:absolute;top:2px;left:0;right:0;height:1px;
    background:linear-gradient(90deg,transparent,#0e0e1e 20%,#0e0e1e 80%,transparent); }

  /* ── Tabs — retro pixel buttons ── */
  .mg-tabs { display:flex;gap:4px;margin-bottom:14px; }
  .mg-tab { flex:1;padding:8px 0;text-align:center;font-size:10px;letter-spacing:2px;cursor:pointer;
    font-family:inherit;color:#4a5568;background:#1e1e36;
    border-top:2px solid #2d2d4e;border-left:2px solid #2d2d4e;
    border-bottom:2px solid #111124;border-right:2px solid #111124;
    transition:all 0.15s; }
  .mg-tab:hover { color:#67e8f9;background:#222244; }
  .mg-tab.active { color:#22d3ee;background:#252548;
    text-shadow:0 0 8px rgba(34,211,238,0.6);
    border-top:2px solid #3a6a7a;border-left:2px solid #3a6a7a;
    border-bottom:2px solid #0a2a33;border-right:2px solid #0a2a33; }
  .mg-panel { display:none;animation:mgFade 0.2s ease; }
  .mg-panel.active { display:block; }

  /* ── Mode buttons — game tile style ── */
  .mg-mode-row { display:flex;gap:6px;margin-bottom:8px; }
  .mg-mode { flex:1;padding:14px 6px;cursor:pointer;font-family:inherit;
    display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px;
    background:#1e1e36;color:#6b7a8e;
    border-top:2px solid #2d2d4e;border-left:2px solid #2d2d4e;
    border-bottom:2px solid #111124;border-right:2px solid #111124;
    transition:all 0.15s;border-radius:2px; }
  .mg-mode:hover { background:#222244;color:#8e9eb0; }
  .mg-mode.sel { background:#1a2a3a;color:#e2e8f0;
    border-top:2px solid #22d3ee;border-left:2px solid #22d3ee;
    border-bottom:2px solid #0a5060;border-right:2px solid #0a5060;
    box-shadow:0 0 16px rgba(34,211,238,0.15),inset 0 0 20px rgba(34,211,238,0.06); }
  .mg-mode .mi { font-size:24px;line-height:1; }
  .mg-mode .mn { font-size:11px;font-weight:700;letter-spacing:2px; }
  .mg-mode .md { font-size:8px;color:#4a5568;text-align:center;line-height:1.4; }
  .mg-mode.sel .md { color:#6b8a9e; }

  /* ── Difficulty — colored tile buttons ── */
  .mg-diff-row { display:flex;gap:6px;margin:8px 0; }
  .mg-diff { flex:1;padding:12px 6px;cursor:pointer;font-family:inherit;text-align:center;
    display:flex;flex-direction:column;align-items:center;gap:4px;
    background:#1e1e36;color:#6b7a8e;border-radius:2px;
    border-top:2px solid #2d2d4e;border-left:2px solid #2d2d4e;
    border-bottom:2px solid #111124;border-right:2px solid #111124;
    transition:all 0.15s; }
  .mg-diff:hover { background:#222244; }
  .mg-diff.sel { color:#fff; }
  .mg-diff .di { font-size:20px; }
  .mg-diff .dn { font-size:10px;font-weight:700;letter-spacing:2px; }
  .mg-diff .ds { font-size:8px;color:#4a5568;line-height:1.4; }

  /* ── Modifiers — locked/unlocked tile buttons ── */
  .mg-mods { margin:10px 0; }
  .mg-mods-title { font-size:9px;color:#4a5568;letter-spacing:3px;margin-bottom:8px; }
  .mg-mod-row { display:flex;gap:6px; }
  .mg-mod { flex:1;padding:10px 4px;cursor:default;font-family:inherit;text-align:center;
    font-size:10px;color:#333a4e;border-radius:2px;
    background:#181830;
    border-top:2px solid #252545;border-left:2px solid #252545;
    border-bottom:2px solid #0e0e20;border-right:2px solid #0e0e20;
    transition:all 0.15s; }
  .mg-mod.unlocked { color:#6b7a8e;cursor:pointer; }
  .mg-mod.unlocked:hover { background:#222244;color:#8e9eb0; }
  .mg-mod.active { color:#22d3ee;background:#1a2a3a;
    border-top:2px solid #22d3ee;border-left:2px solid #22d3ee;
    border-bottom:2px solid #0a5060;border-right:2px solid #0a5060;
    box-shadow:0 0 12px rgba(34,211,238,0.12),inset 0 0 15px rgba(34,211,238,0.05); }
  .mg-mod .mod-i { font-size:18px;display:block;margin-bottom:3px; }
  .mg-mod .mod-n { font-weight:700;letter-spacing:1px; }
  .mg-mod .mod-h { font-size:7px;color:#3d4556;margin-top:2px; }

  /* ── Play button — big arcade tile ── */
  .mg-play { width:100%;padding:16px 0;cursor:pointer;border-radius:2px;
    font-family:inherit;font-size:18px;font-weight:900;letter-spacing:8px;color:#fff;
    background:linear-gradient(180deg,#0e8a9e,#0a6a7c);
    border-top:3px solid #22d3ee;border-left:3px solid #22d3ee;
    border-bottom:3px solid #064a55;border-right:3px solid #064a55;
    box-shadow:0 0 20px rgba(34,211,238,0.2);
    text-shadow:0 0 10px rgba(255,255,255,0.5),0 1px 0 #064a55;
    transition:all 0.1s;margin-top:16px; }
  .mg-play:hover { background:linear-gradient(180deg,#10a0b6,#0c7a8e);
    box-shadow:0 0 35px rgba(34,211,238,0.35); }
  .mg-play:active { border-top:3px solid #064a55;border-left:3px solid #064a55;
    border-bottom:3px solid #22d3ee;border-right:3px solid #22d3ee;
    transform:translateY(2px); }

  /* ── Bottom section ── */
  .mg-hint { text-align:center;font-size:9px;color:#4a5568;margin-top:12px;letter-spacing:2px; }
  .mg-stats { font-size:9px;color:#3d5060;text-align:center;margin-top:6px;letter-spacing:1px;
    text-shadow:0 0 6px rgba(34,211,238,0.15); }
  .mg-bot { display:flex;justify-content:space-between;align-items:center;margin-top:10px;font-size:10px;color:#4a5568; }
  .mg-back { background:#1e1e36;color:#6b7a8e;cursor:pointer;font-family:inherit;font-size:10px;
    letter-spacing:1px;border-radius:2px;padding:7px 14px;
    border-top:2px solid #2d2d4e;border-left:2px solid #2d2d4e;
    border-bottom:2px solid #111124;border-right:2px solid #111124;
    transition:all 0.15s; }
  .mg-back:hover { color:#22d3ee;background:#222244;
    border-top-color:#3a6a7a;border-left-color:#3a6a7a; }
  .mg-back:active { border-top:2px solid #111124;border-left:2px solid #111124;
    border-bottom:2px solid #2d2d4e;border-right:2px solid #2d2d4e;transform:translateY(1px); }
</style>
<div class="mg-card"><div class="mg-inner">
  <div class="mg-title">MEMORY GRID</div>
  <div class="mg-sub">PATTERN RECALL</div>
  <div class="mg-sep"></div>
  <div class="mg-tabs">
    <button class="mg-tab active" data-tab="mode">MODE</button>
    <button class="mg-tab" data-tab="diff">DIFFICULTY</button>
    <button class="mg-tab" data-tab="mods">MODIFIERS</button>
  </div>

  <div class="mg-panel active" data-panel="mode">
    <div class="mg-mode-row">
      <button class="mg-mode ${this.mode === 'classic' ? 'sel' : ''}" data-mode="classic">
        <span class="mi">🧠</span><span class="mn">CLASSIC</span>
        <span class="md">Lives system<br>How far can you go?</span>
      </button>
      <button class="mg-mode ${this.mode === 'timed' ? 'sel' : ''}" data-mode="timed">
        <span class="mi">⏱️</span><span class="mn">TIMED</span>
        <span class="md">60 seconds<br>Solve as many as<br>you can</span>
      </button>
      <button class="mg-mode ${this.mode === 'zen' ? 'sel' : ''}" data-mode="zen">
        <span class="mi">🧘</span><span class="mn">ZEN</span>
        <span class="md">No pressure<br>Practice & improve</span>
      </button>
    </div>
  </div>

  <div class="mg-panel" data-panel="diff">
    <div class="mg-diff-row">
      <button class="mg-diff ${this.diff === 'easy' ? 'sel' : ''}" data-diff="easy"
        style="${this.diff === 'easy' ? 'border-top-color:#22c55e;border-left-color:#22c55e;border-bottom-color:#0a4a1e;border-right-color:#0a4a1e;background:#1a2a1e;box-shadow:0 0 12px rgba(34,197,94,0.12),inset 0 0 15px rgba(34,197,94,0.05)' : ''}">
        <span class="di">😌</span><span class="dn">EASY</span>
        <span class="ds">5 lives · More view time</span>
      </button>
      <button class="mg-diff ${this.diff === 'normal' ? 'sel' : ''}" data-diff="normal"
        style="${this.diff === 'normal' ? 'border-top-color:#3b82f6;border-left-color:#3b82f6;border-bottom-color:#1a3060;border-right-color:#1a3060;background:#1a2240;box-shadow:0 0 12px rgba(59,130,246,0.12),inset 0 0 15px rgba(59,130,246,0.05)' : ''}">
        <span class="di">⚡</span><span class="dn">NORMAL</span>
        <span class="ds">3 lives · Standard timing</span>
      </button>
      <button class="mg-diff ${this.diff === 'hard' ? 'sel' : ''}" data-diff="hard"
        style="${this.diff === 'hard' ? 'border-top-color:#ef4444;border-left-color:#ef4444;border-bottom-color:#601a1a;border-right-color:#601a1a;background:#2a1a1a;box-shadow:0 0 12px rgba(239,68,68,0.12),inset 0 0 15px rgba(239,68,68,0.05)' : ''}">
        <span class="di">💀</span><span class="dn">HARD</span>
        <span class="ds">2 lives · Blink and miss it</span>
      </button>
    </div>
  </div>

  <div class="mg-panel" data-panel="mods">
    <div class="mg-mods">
      <div class="mg-mods-title">CHALLENGE MODIFIERS</div>
      <div class="mg-mod-row">
        <button class="mg-mod ${hasSpeed ? 'unlocked' : ''} ${this.modSpeed ? 'active' : ''}" data-mod="speed">
          <span class="mod-i">${hasSpeed ? '⚡' : '🔒'}</span>
          <span class="mod-n">SPEED</span>
          <span class="mod-h">${hasSpeed ? 'Less view time' : 'Reach round 5'}</span>
        </button>
        <button class="mg-mod ${hasShift ? 'unlocked' : ''} ${this.modShift ? 'active' : ''}" data-mod="shift">
          <span class="mod-i">${hasShift ? '🔀' : '🔒'}</span>
          <span class="mod-n">SHIFT</span>
          <span class="mod-h">${hasShift ? 'Grid transforms' : 'Reach round 10'}</span>
        </button>
        <button class="mg-mod ${hasColor ? 'unlocked' : ''} ${this.modColor ? 'active' : ''}" data-mod="color">
          <span class="mod-i">${hasColor ? '🎨' : '🔒'}</span>
          <span class="mod-n">COLOR</span>
          <span class="mod-h">${hasColor ? 'Remember colors too' : 'Reach round 15'}</span>
        </button>
      </div>
    </div>
  </div>

  <button class="mg-play">P L A Y</button>
  <div class="mg-hint">Click / Tap tiles to recall the pattern</div>
  <div class="mg-stats">Best Score: ${this.highScore.toLocaleString()} · Best Round: ${this.highRound} · Timed Best: ${this.timedBest}</div>
  <div class="mg-sep" style="margin-top:10px;margin-bottom:8px"></div>
  <div class="mg-bot">
    <span>Round ${this.highRound} reached</span>
    <button class="mg-back">← Back to Hub</button>
  </div>
</div></div>`;
    document.body.appendChild(el);
    this.menuEl = el;

    // Tabs
    el.querySelectorAll<HTMLButtonElement>('.mg-tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        el.querySelectorAll('.mg-tab').forEach(t => t.classList.remove('active'));
        el.querySelectorAll('.mg-panel').forEach(p => p.classList.remove('active'));
        tab.classList.add('active');
        el.querySelector(`.mg-panel[data-panel="${tab.dataset.tab}"]`)?.classList.add('active');
        SFX.uiClick();
      });
    });

    // Mode
    el.querySelectorAll<HTMLButtonElement>('.mg-mode').forEach(btn => {
      btn.addEventListener('click', () => {
        this.mode = btn.dataset.mode as Mode;
        el.querySelectorAll('.mg-mode').forEach(b => b.classList.remove('sel'));
        btn.classList.add('sel');
        SFX.uiClick();
      });
    });

    // Difficulty
    const diffColors: Record<string, { hi: string; lo: string; bg: string }> = {
      easy:   { hi: '#22c55e', lo: '#0a4a1e', bg: '#1a2a1e' },
      normal: { hi: '#3b82f6', lo: '#1a3060', bg: '#1a2240' },
      hard:   { hi: '#ef4444', lo: '#601a1a', bg: '#2a1a1a' },
    };
    el.querySelectorAll<HTMLButtonElement>('.mg-diff').forEach(btn => {
      btn.addEventListener('click', () => {
        this.diff = btn.dataset.diff as Difficulty;
        el.querySelectorAll<HTMLButtonElement>('.mg-diff').forEach(b => {
          b.classList.remove('sel');
          b.style.cssText = '';
        });
        btn.classList.add('sel');
        const dc = diffColors[this.diff];
        btn.style.borderTopColor = dc.hi;
        btn.style.borderLeftColor = dc.hi;
        btn.style.borderBottomColor = dc.lo;
        btn.style.borderRightColor = dc.lo;
        btn.style.background = dc.bg;
        btn.style.boxShadow = `0 0 12px ${hexRgba(dc.hi, 0.12)},inset 0 0 15px ${hexRgba(dc.hi, 0.05)}`;
        this.saveProgress();
        SFX.uiClick();
      });
    });

    // Modifiers
    el.querySelectorAll<HTMLButtonElement>('.mg-mod').forEach(btn => {
      btn.addEventListener('click', () => {
        const mod = btn.dataset.mod!;
        if (!this.unlockedMods.has(mod)) return;
        const prop = mod === 'speed' ? 'modSpeed' : mod === 'shift' ? 'modShift' : 'modColor';
        (this as any)[prop] = !(this as any)[prop];
        btn.classList.toggle('active', (this as any)[prop]);
        SFX.uiClick();
      });
    });

    el.querySelector('.mg-play')!.addEventListener('click', () => { this.startGame(); SFX.uiClick(); });
    el.querySelector('.mg-back')!.addEventListener('click', () => { window.location.href = '/'; });
  }

  // ── Start game ──────────────────────────────────────────────────
  private startGame(): void {
    if (this.menuEl) this.menuEl.style.display = 'none';
    this.removeOverlay();

    this.round = 1;
    this.score = 0;
    this.combo = 0;
    this.bestCombo = 0;
    this.lives = this.mode === 'zen' ? 999 : DIFFS[this.diff].lives;
    this.timedClock = 60;
    this.particles = [];

    Storage.incrementGamesPlayed('memory-grid');
    this.beginRound();
  }

  private beginRound(): void {
    const cfg = getRoundCfg(this.round);
    this.gridSize = cfg.gridSize;
    this.tileCount = cfg.tileCount;
    this.tileSize = getTileSize(this.gridSize);
    this.viewTime = getViewTime(this.tileCount, this.diff, this.modSpeed);

    this.generatePattern();
    this.selected.clear();
    this.tileAnims.clear();
    this.shiftApplied = false;

    this.phase = 'getReady';
    this.phaseTimer = 0;
  }

  private generatePattern(): void {
    this.pattern.clear();
    const allCells: string[] = [];
    for (let r = 0; r < this.gridSize; r++)
      for (let c = 0; c < this.gridSize; c++)
        allCells.push(`${r},${c}`);

    shuffleArray(allCells);
    const chosen = allCells.slice(0, this.tileCount);
    const numColors = this.modColor ? (this.round >= 10 ? 3 : 2) : 1;
    for (const key of chosen) {
      this.pattern.set(key, numColors > 1 ? randInt(0, numColors - 1) : 0);
    }
    this.revealOrder = shuffleArray([...chosen]);
    this.revealIdx = 0;
  }

  // ── Check answer ────────────────────────────────────────────────
  private checkAnswer(): void {
    let correct = true;
    for (const [key, color] of this.pattern) {
      const sel = this.selected.get(key);
      if (sel === undefined || (this.modColor && sel !== color)) { correct = false; break; }
    }
    if (correct && this.selected.size === this.pattern.size) {
      // Also check no extra tiles selected
      for (const key of this.selected.keys()) {
        if (!this.pattern.has(key)) { correct = false; break; }
      }
    }

    if (correct) {
      this.phase = 'correct';
      this.phaseTimer = 0;
      this.combo++;
      if (this.combo > this.bestCombo) this.bestCombo = this.combo;
      const pts = this.tileCount * 10 + this.combo * 5 + (this.modSpeed ? 15 : 0) + (this.modShift ? 20 : 0) + (this.modColor ? 25 : 0);
      this.score += pts;
      SFX.patternComplete();

      // Spawn celebration particles
      const gridPx = this.gridSize * this.tileSize + (this.gridSize - 1) * TILE_PAD;
      const gx = (GW - gridPx) / 2;
      for (const key of this.pattern.keys()) {
        const [r, c] = key.split(',').map(Number);
        const tx = gx + c * (this.tileSize + TILE_PAD) + this.tileSize / 2;
        const ty = GRID_TOP + r * (this.tileSize + TILE_PAD) + this.tileSize / 2;
        this.spawnParticles(tx, ty, TILE_COLORS[this.pattern.get(key) || 0], 6);
      }

      // Check achievements & unlock modifiers
      if (this.mode === 'classic') {
        if (this.round >= 5) this.unlockMod('speed');
        if (this.round >= 10) this.unlockMod('shift');
        if (this.round >= 15) this.unlockMod('color');
        checkAchievement('mg_round10', this.round >= 10);
        checkAchievement('mg_round25', this.round >= 25);
        if (this.modSpeed && this.modShift && this.modColor) checkAchievement('mg_allmod', true);
      }
    } else {
      this.phase = 'wrong';
      this.phaseTimer = 0;
      this.combo = 0;
      this.lives--;
      this.shakeTimer = 0.3;
      this.shakeAmt = 6;
      SFX.tileWrong();

      if (this.mode === 'timed') this.timedClock = Math.max(0, this.timedClock - 5);
    }
  }

  // ── Overlay (game over, etc.) ───────────────────────────────────
  private showOverlay(html: string): void {
    this.removeOverlay();
    const el = document.createElement('div');
    el.id = 'mg-overlay';
    el.style.cssText = `position:fixed;inset:0;z-index:60;display:flex;align-items:center;justify-content:center;
      background:radial-gradient(ellipse at center,rgba(10,10,22,0.92),rgba(2,2,8,0.97));
      font-family:'Courier New',monospace;color:#e2e8f0;
      background-image:repeating-linear-gradient(transparent,transparent 2px,rgba(0,0,0,0.04) 2px,rgba(0,0,0,0.04) 3px);`;
    el.innerHTML = html;
    document.body.appendChild(el);
    this.overlayEl = el;
  }
  private removeOverlay(): void {
    if (this.overlayEl) { this.overlayEl.remove(); this.overlayEl = null; }
  }

  private onGameOver(): void {
    this.phase = 'gameOver';
    SFX.mgGameOver();

    const isNewHigh = Storage.setHighScore('memory-grid', this.score);
    if (this.mode === 'classic' && this.round > this.highRound) {
      this.highRound = this.round;
    }
    if (this.mode === 'timed' && this.score > this.timedBest) {
      this.timedBest = this.score;
      checkAchievement('mg_timed30', this.timedBest >= 30);
    }
    this.saveProgress();

    this.showOverlay(`<div style="text-align:center;max-width:380px;padding:28px 24px;
      background:#1a1a30;border-radius:2px;
      border-top:3px solid #5a2a2a;border-left:3px solid #5a2a2a;
      border-bottom:3px solid #1a0a0a;border-right:3px solid #1a0a0a;
      box-shadow:0 0 40px rgba(0,0,0,0.8),0 0 20px rgba(239,68,68,0.1)">
      <div style="font-size:28px;font-weight:900;color:#ef4444;letter-spacing:6px;margin-bottom:14px;
        text-shadow:0 0 25px rgba(239,68,68,0.6),0 2px 0 #7a1a1a">GAME OVER</div>
      <div style="height:2px;background:linear-gradient(90deg,transparent,#3d3d6a 20%,#3d3d6a 80%,transparent);margin-bottom:14px"></div>
      <div style="font-size:20px;color:#e2e8f0;margin-bottom:6px;text-shadow:0 0 8px rgba(255,255,255,0.2)">
        Score: ${this.score.toLocaleString()}</div>
      <div style="font-size:12px;color:#22d3ee;margin-bottom:6px;letter-spacing:1px;
        text-shadow:0 0 8px rgba(34,211,238,0.3)">Round ${this.round} · ${this.bestCombo}x best combo</div>
      ${isNewHigh ? `<div style="font-size:13px;color:#fde047;margin-bottom:10px;letter-spacing:3px;
        text-shadow:0 0 12px rgba(253,224,71,0.5)">★ NEW HIGH SCORE ★</div>` : ''}
      <div style="font-size:10px;color:#4a5568;margin-bottom:20px;letter-spacing:1px">
        Best: ${Storage.getHighScore('memory-grid').toLocaleString()}</div>
      <button id="mg-retry" style="padding:14px 36px;cursor:pointer;border-radius:2px;
        background:linear-gradient(180deg,#0e8a9e,#0a6a7c);
        border-top:3px solid #22d3ee;border-left:3px solid #22d3ee;
        border-bottom:3px solid #064a55;border-right:3px solid #064a55;
        color:#fff;font-size:15px;font-weight:900;letter-spacing:6px;font-family:inherit;margin:4px;
        box-shadow:0 0 14px rgba(34,211,238,0.2);
        text-shadow:0 0 8px rgba(255,255,255,0.4)">R E T R Y</button>
      <br>
      <button id="mg-quit" style="padding:8px 20px;cursor:pointer;border-radius:2px;margin-top:6px;
        background:#1e1e36;color:#6b7a8e;font-family:inherit;font-size:10px;letter-spacing:2px;
        border-top:2px solid #2d2d4e;border-left:2px solid #2d2d4e;
        border-bottom:2px solid #111124;border-right:2px solid #111124">MENU</button>
    </div>`);

    this.overlayEl!.querySelector('#mg-retry')!.addEventListener('click', () => {
      this.removeOverlay(); this.startGame();
    });
    this.overlayEl!.querySelector('#mg-quit')!.addEventListener('click', () => {
      this.removeOverlay(); this.quitToMenu();
    });
  }

  private quitToMenu(): void {
    this.phase = 'menu';
    this.removeOverlay();
    this.buildMenu();
    if (this.menuEl) this.menuEl.style.display = 'flex';
  }

  // ── Particles ───────────────────────────────────────────────────
  private spawnParticles(x: number, y: number, color: string, count: number): void {
    for (let i = 0; i < count; i++) {
      this.particles.push({
        x, y, vx: rand(-120, 120), vy: rand(-160, 40),
        life: rand(0.4, 0.9), maxLife: 0.9, color, size: rand(2, 5),
      });
    }
  }

  // ── Main loop ───────────────────────────────────────────────────
  private loop(now: number): void {
    const raw = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(raw, 0.05);
    this.update(dt);
    this.render();
    requestAnimationFrame(t => this.loop(t));
  }

  // ── Update ──────────────────────────────────────────────────────
  private update(dt: number): void {
    // Particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 200 * dt; p.life -= dt;
      if (p.life <= 0) this.particles.splice(i, 1);
    }
    if (this.shakeTimer > 0) this.shakeTimer -= dt;

    // Drive menu demo animation
    if (this.phase === 'menu') {
      this.updateMenuDemo(dt);
      return;
    }
    if (this.phase === 'gameOver') return;

    // Timed mode clock
    if (this.mode === 'timed' && (this.phase === 'input' || this.phase === 'revealing' || this.phase === 'memorize' || this.phase === 'hiding')) {
      this.timedClock -= dt;
      if (this.timedClock <= 0) {
        this.timedClock = 0;
        this.onGameOver();
        return;
      }
    }

    this.phaseTimer += dt;

    switch (this.phase) {
      case 'getReady':
        if (this.phaseTimer >= 0.7) {
          this.phase = 'revealing';
          this.phaseTimer = 0;
          this.revealIdx = 0;
        }
        break;

      case 'revealing': {
        const target = Math.floor(this.phaseTimer / this.revealInterval);
        while (this.revealIdx < target && this.revealIdx < this.revealOrder.length) {
          SFX.tileReveal();
          this.revealIdx++;
        }
        if (this.revealIdx >= this.revealOrder.length) {
          this.phase = 'memorize';
          this.phaseTimer = 0;
        }
        break;
      }

      case 'memorize':
        if (this.phaseTimer >= this.viewTime) {
          // Apply shift modifier
          if (this.modShift && !this.shiftApplied) {
            this.pattern = shiftPattern(this.pattern, this.gridSize);
            this.shiftApplied = true;
          }
          this.phase = 'hiding';
          this.phaseTimer = 0;
        }
        break;

      case 'hiding':
        if (this.phaseTimer >= 0.35) {
          this.phase = 'input';
          this.phaseTimer = 0;
        }
        break;

      case 'correct':
        if (this.phaseTimer >= 0.8) {
          this.round++;
          this.beginRound();
        }
        break;

      case 'wrong':
        if (this.phaseTimer >= 1.0) {
          if (this.lives <= 0 && this.mode !== 'zen') {
            this.onGameOver();
          } else {
            this.beginRound();
          }
        }
        break;
    }
  }

  // ── Render ──────────────────────────────────────────────────────
  private render(): void {
    const c = this.ctx;
    const sx = this.shakeTimer > 0 ? rand(-this.shakeAmt, this.shakeAmt) : 0;
    const sy = this.shakeTimer > 0 ? rand(-this.shakeAmt, this.shakeAmt) : 0;
    c.save();
    c.translate(sx, sy);

    // Background with subtle gradient
    const bgGrad = c.createLinearGradient(0, 0, 0, GH);
    bgGrad.addColorStop(0, '#0d0d1a');
    bgGrad.addColorStop(0.5, BG);
    bgGrad.addColorStop(1, '#0d0d1a');
    c.fillStyle = bgGrad;
    c.fillRect(-10, -10, GW + 20, GH + 20);

    // Stars — pixel dots
    for (const s of this.bgStars) {
      const twinkle = s.b * (0.4 + 0.6 * Math.sin(performance.now() / 1000 + s.x * 0.3 + s.y * 0.7));
      c.fillStyle = `rgba(120,180,220,${twinkle})`;
      c.fillRect(s.x, s.y, s.s, s.s);
    }

    // Grid lines — retro CRT style
    c.strokeStyle = 'rgba(34,211,238,0.025)';
    c.lineWidth = 1;
    for (let x = 0; x < GW; x += 40) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, GH); c.stroke(); }
    for (let y = 0; y < GH; y += 40) { c.beginPath(); c.moveTo(0, y); c.lineTo(GW, y); c.stroke(); }

    if (this.phase === 'menu') {
      this.renderMenuDemo(c);
      c.fillStyle = 'rgba(0,0,0,0.06)';
      for (let y = 0; y < GH; y += 3) c.fillRect(0, y, GW, 1);
      c.restore();
      return;
    }

    // HUD
    this.renderHUD(c);

    // Grid
    this.renderGrid(c);

    // Particles
    for (const p of this.particles) {
      const alpha = p.life / p.maxLife;
      c.fillStyle = hexRgba(p.color, alpha);
      c.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }

    // Phase messages
    this.renderPhaseMsg(c);

    // CRT scanlines
    c.fillStyle = 'rgba(0,0,0,0.07)';
    for (let y = 0; y < GH; y += 3) c.fillRect(0, y, GW, 1);

    // Vignette
    const vig = c.createRadialGradient(GW / 2, GH / 2, GW * 0.32, GW / 2, GH / 2, GW * 0.85);
    vig.addColorStop(0, 'transparent');
    vig.addColorStop(1, 'rgba(0,0,0,0.3)');
    c.fillStyle = vig;
    c.fillRect(0, 0, GW, GH);

    c.restore();
  }

  private renderHUD(c: CanvasRenderingContext2D): void {
    c.textBaseline = 'middle';

    // HUD bar background
    c.fillStyle = 'rgba(0,0,0,0.4)';
    c.fillRect(0, 0, GW, 80);
    c.fillStyle = 'rgba(34,211,238,0.06)';
    c.fillRect(0, 78, GW, 2);

    // Score
    c.textAlign = 'center';
    c.font = 'bold 32px "Courier New"';
    c.fillStyle = '#22d3ee';
    c.shadowColor = 'rgba(34,211,238,0.7)';
    c.shadowBlur = 14;
    c.fillText(this.score.toLocaleString(), GW / 2, 28);
    c.shadowBlur = 0;

    // Round label
    c.font = 'bold 13px "Courier New"';
    c.fillStyle = '#5eead4';
    c.letterSpacing = '3px';
    c.fillText(`R O U N D  ${this.round}`, GW / 2, 56);
    c.letterSpacing = '0px';

    // Lives (classic/zen)
    if (this.mode !== 'timed') {
      c.textAlign = 'left';
      if (this.mode === 'zen') {
        c.font = 'bold 20px "Courier New"';
        c.fillStyle = '#a78bfa';
        c.fillText('∞', 18, 28);
      } else {
        for (let i = 0; i < Math.min(this.lives, 10); i++) {
          const hx = 18 + i * 18;
          c.fillStyle = '#ef4444';
          c.shadowColor = 'rgba(239,68,68,0.5)';
          c.shadowBlur = 6;
          c.beginPath();
          const sz = 6;
          c.moveTo(hx, 24);
          c.bezierCurveTo(hx, 21, hx - sz, 18, hx - sz, 21);
          c.bezierCurveTo(hx - sz, 25, hx, 28, hx, 30);
          c.bezierCurveTo(hx, 28, hx + sz, 25, hx + sz, 21);
          c.bezierCurveTo(hx + sz, 18, hx, 21, hx, 24);
          c.fill();
          c.shadowBlur = 0;
        }
      }
    }

    // Timer (timed mode)
    if (this.mode === 'timed') {
      c.textAlign = 'left';
      c.font = 'bold 18px "Courier New"';
      const urgent = this.timedClock <= 10;
      c.fillStyle = urgent ? '#ef4444' : '#94a3b8';
      if (urgent) { c.shadowColor = 'rgba(239,68,68,0.6)'; c.shadowBlur = 10; }
      c.fillText(`${this.timedClock.toFixed(1)}s`, 18, 28);
      c.shadowBlur = 0;
      // Timer bar under HUD
      const tPct = Math.max(0, this.timedClock / 60);
      c.fillStyle = urgent ? '#ef4444' : '#22d3ee';
      c.fillRect(0, 78, GW * tPct, 2);
    }

    // Combo
    if (this.combo > 1) {
      c.textAlign = 'right';
      c.font = 'bold 15px "Courier New"';
      c.fillStyle = '#fde047';
      c.shadowColor = 'rgba(253,224,71,0.6)';
      c.shadowBlur = 10;
      c.fillText(`${this.combo}x COMBO`, GW - 18, 28);
      c.shadowBlur = 0;
    }

    // Active modifiers
    const mods: string[] = [];
    if (this.modSpeed) mods.push('⚡SPD');
    if (this.modShift) mods.push('🔀SHF');
    if (this.modColor) mods.push('🎨CLR');
    if (mods.length > 0) {
      c.textAlign = 'right';
      c.font = 'bold 10px "Courier New"';
      c.fillStyle = '#64748b';
      c.fillText(mods.join(' · '), GW - 18, 56);
    }

    // View time bar during memorize
    if (this.phase === 'memorize') {
      const pct = 1 - this.phaseTimer / this.viewTime;
      const barW = 240;
      const barX = (GW - barW) / 2;
      const barY = GRID_TOP - 24;
      c.fillStyle = 'rgba(255,255,255,0.08)';
      c.beginPath();
      c.roundRect(barX, barY, barW, 6, 3);
      c.fill();
      c.fillStyle = pct > 0.3 ? '#22d3ee' : '#ef4444';
      c.beginPath();
      c.roundRect(barX, barY, barW * pct, 6, 3);
      c.fill();
    }

    // Tile count hint during input
    if (this.phase === 'input') {
      c.textAlign = 'center';
      c.font = 'bold 12px "Courier New"';
      c.fillStyle = '#4b6178';
      const txt = `Select ${this.tileCount} tiles · ${this.selected.size}/${this.tileCount} chosen`;
      c.fillText(txt, GW / 2, GH - 28);
      // Progress dots
      const dotY = GH - 14;
      const dotSpacing = 10;
      const totalW = this.tileCount * dotSpacing;
      for (let i = 0; i < this.tileCount; i++) {
        const dx = GW / 2 - totalW / 2 + i * dotSpacing + dotSpacing / 2;
        c.fillStyle = i < this.selected.size ? '#22d3ee' : 'rgba(255,255,255,0.12)';
        c.beginPath();
        c.arc(dx, dotY, 3, 0, Math.PI * 2);
        c.fill();
      }
    }
  }

  private renderGrid(c: CanvasRenderingContext2D): void {
    const ts = this.tileSize;
    const gridPx = this.gridSize * ts + (this.gridSize - 1) * TILE_PAD;
    const gx = (GW - gridPx) / 2;
    const gy = GRID_TOP;

    const showingPattern = this.phase === 'revealing' || this.phase === 'memorize';
    const hidingAlpha = this.phase === 'hiding' ? 1 - this.phaseTimer / 0.35 : 1;
    const showCorrect = this.phase === 'correct' || this.phase === 'wrong';

    // Grid backdrop — subtle recessed area
    c.fillStyle = 'rgba(0,0,0,0.25)';
    c.beginPath();
    c.roundRect(gx - 12, gy - 12, gridPx + 24, gridPx + 24, 14);
    c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.04)';
    c.lineWidth = 1;
    c.beginPath();
    c.roundRect(gx - 12, gy - 12, gridPx + 24, gridPx + 24, 14);
    c.stroke();

    for (let r = 0; r < this.gridSize; r++) {
      for (let col = 0; col < this.gridSize; col++) {
        const key = `${r},${col}`;
        const tx = gx + col * (ts + TILE_PAD);
        const ty = gy + r * (ts + TILE_PAD);

        const isPattern = this.pattern.has(key);
        const isSelected = this.selected.has(key);
        const isRevealed = this.phase === 'revealing'
          ? this.revealOrder.indexOf(key) < this.revealIdx
          : showingPattern;

        let lit = false;

        // Base tile — raised 3D bevel look
        c.fillStyle = TILE_DARK;
        c.beginPath();
        c.roundRect(tx, ty, ts, ts, 5);
        c.fill();

        // Inner fill — slightly darker to create depth
        c.fillStyle = TILE_INNER;
        c.beginPath();
        c.roundRect(tx + 3, ty + 3, ts - 6, ts - 6, 3);
        c.fill();

        // Bevel highlight top-left
        c.fillStyle = 'rgba(255,255,255,0.08)';
        c.fillRect(tx + 3, ty + 3, ts - 6, 2);
        c.fillRect(tx + 3, ty + 3, 2, ts - 6);

        // Bevel shadow bottom-right
        c.fillStyle = 'rgba(0,0,0,0.2)';
        c.fillRect(tx + 3, ty + ts - 5, ts - 6, 2);
        c.fillRect(tx + ts - 5, ty + 3, 2, ts - 6);

        // Border
        c.strokeStyle = TILE_BORDER;
        c.lineWidth = 1.5;
        c.beginPath();
        c.roundRect(tx, ty, ts, ts, 5);
        c.stroke();

        // Pattern highlight (showing phase)
        if (isPattern && isRevealed && (this.phase === 'revealing' || this.phase === 'memorize')) {
          const colorIdx = this.pattern.get(key) || 0;
          const tileColor = this.modColor ? TILE_COLORS[colorIdx] : TILE_COLORS[0];
          lit = true;

          // Outer glow
          c.shadowColor = tileColor;
          c.shadowBlur = 20;
          c.fillStyle = tileColor;
          c.beginPath();
          c.roundRect(tx + 2, ty + 2, ts - 4, ts - 4, 4);
          c.fill();
          c.shadowBlur = 0;

          // Inner lighter core
          c.fillStyle = hexRgba('#ffffff', 0.25);
          c.beginPath();
          c.roundRect(tx + ts * 0.2, ty + ts * 0.2, ts * 0.6, ts * 0.6, 3);
          c.fill();

          // Top highlight
          c.fillStyle = 'rgba(255,255,255,0.35)';
          c.fillRect(tx + 5, ty + 4, ts - 10, 3);

          // Border glow
          c.strokeStyle = hexRgba(tileColor, 0.8);
          c.lineWidth = 2;
          c.beginPath();
          c.roundRect(tx + 1, ty + 1, ts - 2, ts - 2, 5);
          c.stroke();
        }

        // Hiding fade
        if (isPattern && this.phase === 'hiding') {
          const colorIdx = this.pattern.get(key) || 0;
          const tileColor = this.modColor ? TILE_COLORS[colorIdx] : TILE_COLORS[0];
          c.fillStyle = hexRgba(tileColor, hidingAlpha * 0.9);
          c.beginPath();
          c.roundRect(tx + 2, ty + 2, ts - 4, ts - 4, 4);
          c.fill();
        }

        // Player selection (input phase)
        if (isSelected && this.phase === 'input') {
          const colorIdx = this.selected.get(key) || 0;
          const selColor = this.modColor ? TILE_COLORS[colorIdx] : TILE_COLORS[0];
          lit = true;

          c.shadowColor = selColor;
          c.shadowBlur = 14;
          c.fillStyle = hexRgba(selColor, 0.8);
          c.beginPath();
          c.roundRect(tx + 2, ty + 2, ts - 4, ts - 4, 4);
          c.fill();
          c.shadowBlur = 0;

          // Top highlight
          c.fillStyle = 'rgba(255,255,255,0.25)';
          c.fillRect(tx + 5, ty + 4, ts - 10, 3);

          c.strokeStyle = selColor;
          c.lineWidth = 2.5;
          c.beginPath();
          c.roundRect(tx + 1, ty + 1, ts - 2, ts - 2, 5);
          c.stroke();
        }

        // Feedback (correct/wrong phase)
        if (showCorrect) {
          if (isPattern) {
            const ok = isSelected && (!this.modColor || this.selected.get(key) === this.pattern.get(key));
            const feedColor = this.phase === 'correct' ? '#22c55e' : (ok ? '#22c55e' : '#ef4444');
            c.shadowColor = feedColor;
            c.shadowBlur = 12;
            c.fillStyle = hexRgba(feedColor, 0.85);
            c.beginPath();
            c.roundRect(tx + 2, ty + 2, ts - 4, ts - 4, 4);
            c.fill();
            c.shadowBlur = 0;
            c.fillStyle = 'rgba(255,255,255,0.2)';
            c.fillRect(tx + 5, ty + 4, ts - 10, 3);
          }
          if (isSelected && !isPattern && this.phase === 'wrong') {
            c.fillStyle = hexRgba('#ef4444', 0.7);
            c.beginPath();
            c.roundRect(tx + 2, ty + 2, ts - 4, ts - 4, 4);
            c.fill();
            c.strokeStyle = '#fff';
            c.lineWidth = 2.5;
            const m = ts * 0.3, n = ts * 0.7;
            c.beginPath();
            c.moveTo(tx + m, ty + m); c.lineTo(tx + n, ty + n);
            c.moveTo(tx + n, ty + m); c.lineTo(tx + m, ty + n);
            c.stroke();
          }
        }

        // Idle tile subtle pulse to show interactivity during input
        if (!lit && this.phase === 'input') {
          const pulse = 0.02 + 0.015 * Math.sin(performance.now() / 800 + r * 2 + col * 3);
          c.fillStyle = `rgba(6,182,212,${pulse})`;
          c.beginPath();
          c.roundRect(tx + 3, ty + 3, ts - 6, ts - 6, 3);
          c.fill();
        }
      }
    }
  }

  // ── Menu demo animation ─────────────────────────────────────────
  private updateMenuDemo(dt: number): void {
    this.demoTimer += dt;

    // Fade out existing tiles
    for (const [key, tile] of this.demoTiles) {
      tile.t += dt;
      if (tile.t > tile.dur) this.demoTiles.delete(key);
    }

    // Spawn new lit tiles in waves
    if (this.demoTimer >= 1.2) {
      this.demoTimer = 0;
      this.demoWave++;
      const gs = this.demoGrid;
      const count = randInt(3, Math.min(6, gs * gs - 1));
      const pool: string[] = [];
      for (let r = 0; r < gs; r++) for (let col = 0; col < gs; col++) pool.push(`${r},${col}`);
      shuffleArray(pool);
      const colors = ['#22d3ee', '#e879f9', '#fde047', '#22c55e', '#a78bfa'];
      for (let i = 0; i < count; i++) {
        this.demoTiles.set(pool[i], {
          color: colors[Math.floor(Math.random() * colors.length)],
          t: -i * 0.08,
          dur: 0.7 + Math.random() * 0.4,
        });
      }
      // Occasionally change grid size
      if (this.demoWave % 4 === 0) {
        this.demoGrid = [3, 4, 5][Math.floor(Math.random() * 3)];
      }
    }
  }

  private renderMenuDemo(c: CanvasRenderingContext2D): void {
    const gs = this.demoGrid;
    const ts = Math.min(Math.floor((GRID_AREA - (gs - 1) * TILE_PAD) / gs), 120);
    const gridPx = gs * ts + (gs - 1) * TILE_PAD;
    const gx = (GW - gridPx) / 2;
    const gy = GRID_TOP + (GRID_AREA - gridPx) / 2;

    // Grid backdrop
    c.fillStyle = 'rgba(0,0,0,0.18)';
    c.beginPath();
    c.roundRect(gx - 14, gy - 14, gridPx + 28, gridPx + 28, 14);
    c.fill();
    c.strokeStyle = 'rgba(34,211,238,0.04)';
    c.lineWidth = 1;
    c.beginPath();
    c.roundRect(gx - 14, gy - 14, gridPx + 28, gridPx + 28, 14);
    c.stroke();

    for (let r = 0; r < gs; r++) {
      for (let col = 0; col < gs; col++) {
        const key = `${r},${col}`;
        const tx = gx + col * (ts + TILE_PAD);
        const ty = gy + r * (ts + TILE_PAD);

        // Base tile
        c.fillStyle = TILE_DARK;
        c.beginPath();
        c.roundRect(tx, ty, ts, ts, 5);
        c.fill();

        c.fillStyle = TILE_INNER;
        c.beginPath();
        c.roundRect(tx + 3, ty + 3, ts - 6, ts - 6, 3);
        c.fill();

        // Bevel
        c.fillStyle = 'rgba(255,255,255,0.06)';
        c.fillRect(tx + 3, ty + 3, ts - 6, 2);
        c.fillRect(tx + 3, ty + 3, 2, ts - 6);
        c.fillStyle = 'rgba(0,0,0,0.15)';
        c.fillRect(tx + 3, ty + ts - 5, ts - 6, 2);
        c.fillRect(tx + ts - 5, ty + 3, 2, ts - 6);

        c.strokeStyle = TILE_BORDER;
        c.lineWidth = 1.5;
        c.beginPath();
        c.roundRect(tx, ty, ts, ts, 5);
        c.stroke();

        // Lit tile animation
        const demo = this.demoTiles.get(key);
        if (demo && demo.t >= 0) {
          const progress = demo.t / demo.dur;
          const alpha = progress < 0.3
            ? progress / 0.3
            : 1 - (progress - 0.3) / 0.7;
          const a = Math.max(0, Math.min(1, alpha));

          c.shadowColor = demo.color;
          c.shadowBlur = 18 * a;
          c.fillStyle = hexRgba(demo.color, a * 0.85);
          c.beginPath();
          c.roundRect(tx + 2, ty + 2, ts - 4, ts - 4, 4);
          c.fill();
          c.shadowBlur = 0;

          if (a > 0.4) {
            c.fillStyle = `rgba(255,255,255,${a * 0.25})`;
            c.beginPath();
            c.roundRect(tx + ts * 0.2, ty + ts * 0.2, ts * 0.6, ts * 0.6, 3);
            c.fill();
            c.fillStyle = `rgba(255,255,255,${a * 0.3})`;
            c.fillRect(tx + 5, ty + 4, ts - 10, 3);
          }

          c.strokeStyle = hexRgba(demo.color, a * 0.6);
          c.lineWidth = 1.5;
          c.beginPath();
          c.roundRect(tx + 1, ty + 1, ts - 2, ts - 2, 5);
          c.stroke();
        } else {
          // Idle breathing
          const pulse = 0.015 + 0.01 * Math.sin(performance.now() / 1200 + r * 1.7 + col * 2.3);
          c.fillStyle = `rgba(34,211,238,${pulse})`;
          c.beginPath();
          c.roundRect(tx + 3, ty + 3, ts - 6, ts - 6, 3);
          c.fill();
        }
      }
    }

    // "MEMORY GRID" title above the demo grid (visible behind the transparent menu)
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = 'bold 11px "Courier New"';
    c.fillStyle = 'rgba(34,211,238,0.15)';
    c.fillText('▸ PATTERN RECALL ◂', GW / 2, gy + gridPx + 30);
  }

  private renderPhaseMsg(c: CanvasRenderingContext2D): void {
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    const msgY = GRID_TOP - 38;

    if (this.phase === 'getReady') {
      const alpha = Math.min(1, this.phaseTimer / 0.3);
      const bounce = 1 + 0.08 * Math.sin(this.phaseTimer * 8);
      c.save();
      c.translate(GW / 2, GH / 2 - 10);
      c.scale(bounce, bounce);
      c.globalAlpha = alpha;

      c.font = 'bold 36px "Courier New"';
      c.fillStyle = '#22d3ee';
      c.shadowColor = 'rgba(34,211,238,0.8)';
      c.shadowBlur = 20;
      c.fillText(`ROUND ${this.round}`, 0, 0);
      c.shadowBlur = 0;

      c.font = 'bold 13px "Courier New"';
      c.fillStyle = '#5eead4';
      const cfg = getRoundCfg(this.round);
      c.fillText(`${cfg.gridSize}×${cfg.gridSize} grid · ${cfg.tileCount} tiles`, 0, 34);
      c.globalAlpha = 1;
      c.restore();
    }

    if (this.phase === 'revealing' || this.phase === 'memorize') {
      const pulse = 0.85 + 0.15 * Math.sin(performance.now() / 300);
      c.font = 'bold 15px "Courier New"';
      c.fillStyle = `rgba(34,211,238,${pulse})`;
      c.shadowColor = 'rgba(34,211,238,0.5)';
      c.shadowBlur = 12;
      c.fillText('▸ M E M O R I Z E ◂', GW / 2, msgY);
      c.shadowBlur = 0;
    }

    if (this.phase === 'input') {
      c.font = 'bold 15px "Courier New"';
      c.fillStyle = '#fde047';
      c.shadowColor = 'rgba(253,224,71,0.4)';
      c.shadowBlur = 10;
      const msg = this.modShift && this.shiftApplied ? '🔀 SHIFTED — YOUR TURN' : '▸ Y O U R  T U R N ◂';
      c.fillText(msg, GW / 2, msgY);
      c.shadowBlur = 0;
    }

    if (this.phase === 'correct') {
      const scale = 1 + Math.sin(this.phaseTimer * 10) * 0.06;
      c.save();
      c.translate(GW / 2, GH / 2 - 10);
      c.scale(scale, scale);

      c.font = 'bold 34px "Courier New"';
      c.fillStyle = '#22c55e';
      c.shadowColor = 'rgba(34,197,94,0.8)';
      c.shadowBlur = 25;
      c.fillText('CORRECT!', 0, 0);
      c.shadowBlur = 0;

      c.font = 'bold 18px "Courier New"';
      c.fillStyle = '#fde047';
      c.shadowColor = 'rgba(253,224,71,0.5)';
      c.shadowBlur = 12;
      c.fillText(`+${this.tileCount * 10 + this.combo * 5}`, 0, 36);
      c.shadowBlur = 0;
      c.restore();
    }

    if (this.phase === 'wrong') {
      const shake = Math.sin(this.phaseTimer * 30) * 3 * Math.max(0, 1 - this.phaseTimer * 2);
      c.save();
      c.translate(shake, 0);
      c.font = 'bold 30px "Courier New"';
      c.fillStyle = '#ef4444';
      c.shadowColor = 'rgba(239,68,68,0.8)';
      c.shadowBlur = 20;
      c.fillText('WRONG!', GW / 2, GH / 2 - 10);
      c.shadowBlur = 0;
      if (this.lives > 0 && this.mode !== 'zen') {
        c.font = 'bold 13px "Courier New"';
        c.fillStyle = '#94a3b8';
        c.fillText(`${this.lives} ${this.lives === 1 ? 'life' : 'lives'} left`, GW / 2, GH / 2 + 22);
      }
      c.restore();
    }
  }
}

// ── Bootstrap ──────────────────────────────────────────────────────
new MemoryGridGame();
