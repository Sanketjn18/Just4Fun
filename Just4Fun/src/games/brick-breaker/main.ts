import { Storage } from '../../shared/storage';
import { SFX } from '../../shared/audio';
import { Music } from '../../shared/music';
import { settings } from '../../shared/settings';
import { createSettingsUI } from '../../shared/settings-ui';
import { checkAchievement } from '../../shared/unlockables';

// ── Constants ────────────────────────────────────────────────────────
const GW = 600;
const GH = 720;
const COLS = 10;
const ROWS = 12;
const BRICK_PAD = 3;
const BRICK_TOP = 60;
const BRICK_W = (GW - BRICK_PAD * (COLS + 1)) / COLS;
const BRICK_H = 16;
const PADDLE_H = 14;
const PADDLE_Y = GH - 44;
const BALL_R = 5;
const BASE_SPEED = 340;
const POWERUP_W = 24;
const POWERUP_H = 14;
const POWERUP_FALL = 120;
const LASER_W = 4;
const LASER_H = 14;
const LASER_SPEED = 600;
const SPAWN_Z = -200;

// ── Types ────────────────────────────────────────────────────────────
type BrickType = 0 | 1 | 2 | 3 | 4 | 5;
type PowerUpKind = 'multi' | 'wide' | 'laser' | 'slow' | 'fire' | 'life';
type GameMode = 'campaign' | 'endless';
type Difficulty = 'easy' | 'normal' | 'hard';
type Scene = 'menu' | 'playing' | 'paused' | 'levelComplete' | 'gameOver';

interface Brick {
  row: number; col: number;
  type: BrickType;
  hp: number; maxHp: number;
  color: string;
  x: number; y: number;
  alive: boolean;
  shake: number;
}

interface Ball {
  x: number; y: number;
  vx: number; vy: number;
  fire: boolean;
  stuck: boolean;
  trail: { x: number; y: number; a: number }[];
}

interface PowerUp {
  x: number; y: number;
  kind: PowerUpKind;
  vy: number;
}

interface Particle {
  x: number; y: number;
  vx: number; vy: number;
  life: number; maxLife: number;
  color: string; size: number;
}

interface Laser {
  x: number; y: number;
}

interface DiffCfg {
  ballSpeed: number;
  paddleW: number;
  lives: number;
  powerUpChance: number;
  label: string;
  color: string;
}

// ── Difficulty configs ───────────────────────────────────────────────
const DIFF: Record<Difficulty, DiffCfg> = {
  easy:   { ballSpeed: 280, paddleW: 90, lives: 5, powerUpChance: 0.35, label: 'Easy',   color: '#22c55e' },
  normal: { ballSpeed: 340, paddleW: 72, lives: 3, powerUpChance: 0.22, label: 'Normal', color: '#3b82f6' },
  hard:   { ballSpeed: 420, paddleW: 58, lives: 2, powerUpChance: 0.12, label: 'Hard',   color: '#ef4444' },
};

// ── Brick row colors ─────────────────────────────────────────────────
const ROW_COLORS = [
  '#ef4444', '#f97316', '#eab308', '#a3e635',
  '#22c55e', '#06b6d4', '#3b82f6', '#8b5cf6',
  '#a855f7', '#ec4899', '#f43f5e', '#fb923c',
];
const TOUGH_COLOR = '#94a3b8';
const INDESTRUCTIBLE_COLOR = '#475569';
const EXPLOSIVE_COLOR = '#ff6b35';
const GOLD_COLOR = '#fbbf24';

function brickColor(type: BrickType, row: number): string {
  if (type === 2) return TOUGH_COLOR;
  if (type === 3) return INDESTRUCTIBLE_COLOR;
  if (type === 4) return EXPLOSIVE_COLOR;
  if (type === 5) return GOLD_COLOR;
  return ROW_COLORS[row % ROW_COLORS.length];
}

function brickHp(type: BrickType): number {
  if (type === 2) return 2;
  if (type === 3) return 999;
  return 1;
}

// ── Power-up visuals ────────────────────────────────────────────────
const PU_META: Record<PowerUpKind, { label: string; color: string }> = {
  multi: { label: 'M', color: '#3b82f6' },
  wide:  { label: 'W', color: '#22c55e' },
  laser: { label: 'L', color: '#ef4444' },
  slow:  { label: 'S', color: '#a855f7' },
  fire:  { label: 'F', color: '#f97316' },
  life:  { label: '+', color: '#ec4899' },
};
const PU_KINDS: PowerUpKind[] = ['multi', 'wide', 'laser', 'slow', 'fire', 'life'];

// ── 25 Campaign levels ──────────────────────────────────────────────
// 0=empty, 1=normal, 2=tough, 3=indestructible, 4=explosive, 5=gold
interface LevelDef { name: string; grid: BrickType[][]; boss?: boolean; }

const LEVELS: LevelDef[] = [
  { name: 'First Steps', grid: [
    [1,1,1,1,1,1,1,1,1,1],
    [1,1,1,1,1,1,1,1,1,1],
    [1,1,1,1,1,1,1,1,1,1],
  ]},
  { name: 'Pyramid', grid: [
    [0,0,0,0,1,1,0,0,0,0],
    [0,0,0,1,1,1,1,0,0,0],
    [0,0,1,1,1,1,1,1,0,0],
    [0,1,1,1,1,1,1,1,1,0],
    [1,1,1,1,1,1,1,1,1,1],
  ]},
  { name: 'Checkerboard', grid: [
    [1,0,1,0,1,0,1,0,1,0],
    [0,1,0,1,0,1,0,1,0,1],
    [1,0,1,0,1,0,1,0,1,0],
    [0,1,0,1,0,1,0,1,0,1],
    [1,0,1,0,1,0,1,0,1,0],
    [0,1,0,1,0,1,0,1,0,1],
  ]},
  { name: 'Diamond', grid: [
    [0,0,0,0,1,1,0,0,0,0],
    [0,0,0,1,1,1,1,0,0,0],
    [0,0,1,1,5,5,1,1,0,0],
    [0,1,1,1,1,1,1,1,1,0],
    [0,0,1,1,5,5,1,1,0,0],
    [0,0,0,1,1,1,1,0,0,0],
    [0,0,0,0,1,1,0,0,0,0],
  ]},
  { name: 'Fortress', boss: true, grid: [
    [3,2,2,2,5,5,2,2,2,3],
    [0,0,0,0,0,0,0,0,0,0],
    [1,1,4,1,1,1,1,4,1,1],
    [1,1,1,1,5,5,1,1,1,1],
    [1,1,4,1,1,1,1,4,1,1],
    [0,0,0,0,0,0,0,0,0,0],
    [3,2,2,2,5,5,2,2,2,3],
  ]},
  { name: 'Rainbow', grid: [
    [1,1,1,1,1,1,1,1,1,1],
    [1,1,1,1,1,1,1,1,1,1],
    [1,1,1,1,1,1,1,1,1,1],
    [1,1,1,1,1,1,1,1,1,1],
    [1,1,1,1,1,1,1,1,1,1],
    [1,1,1,1,1,1,1,1,1,1],
  ]},
  { name: 'Invader', grid: [
    [0,0,1,0,0,0,0,1,0,0],
    [0,0,0,1,0,0,1,0,0,0],
    [0,0,1,1,1,1,1,1,0,0],
    [0,1,1,0,1,1,0,1,1,0],
    [1,1,1,1,1,1,1,1,1,1],
    [1,0,1,1,1,1,1,1,0,1],
    [1,0,1,0,0,0,0,1,0,1],
    [0,0,0,1,1,1,1,0,0,0],
  ]},
  { name: 'Heart', grid: [
    [0,1,1,0,0,0,0,1,1,0],
    [1,1,1,1,0,0,1,1,1,1],
    [1,1,1,1,1,1,1,1,1,1],
    [1,1,1,1,1,1,1,1,1,1],
    [0,1,1,1,1,1,1,1,1,0],
    [0,0,1,1,1,1,1,1,0,0],
    [0,0,0,1,1,1,1,0,0,0],
    [0,0,0,0,1,1,0,0,0,0],
  ]},
  { name: 'Zigzag', grid: [
    [1,1,0,0,0,0,0,0,1,1],
    [0,1,1,0,0,0,0,1,1,0],
    [0,0,1,1,0,0,1,1,0,0],
    [0,0,0,1,1,1,1,0,0,0],
    [0,0,1,1,0,0,1,1,0,0],
    [0,1,1,0,0,0,0,1,1,0],
    [1,1,0,0,0,0,0,0,1,1],
  ]},
  { name: 'Armored Core', boss: true, grid: [
    [3,0,2,2,5,5,2,2,0,3],
    [3,0,2,4,2,2,4,2,0,3],
    [0,0,0,0,0,0,0,0,0,0],
    [2,1,1,4,1,1,4,1,1,2],
    [2,1,1,1,1,1,1,1,1,2],
    [2,1,1,4,1,1,4,1,1,2],
    [0,0,0,0,0,0,0,0,0,0],
    [3,0,2,2,5,5,2,2,0,3],
  ]},
  { name: 'Tunnel', grid: [
    [1,1,0,0,0,0,0,0,1,1],
    [1,1,0,0,0,0,0,0,1,1],
    [1,1,0,0,5,5,0,0,1,1],
    [1,1,0,0,0,0,0,0,1,1],
    [1,1,0,0,0,0,0,0,1,1],
    [1,1,0,0,5,5,0,0,1,1],
    [1,1,0,0,0,0,0,0,1,1],
    [1,1,0,0,0,0,0,0,1,1],
  ]},
  { name: 'Smiley', grid: [
    [0,0,1,1,1,1,1,1,0,0],
    [0,1,1,1,1,1,1,1,1,0],
    [1,1,0,1,1,1,1,0,1,1],
    [1,1,1,1,1,1,1,1,1,1],
    [1,1,1,1,1,1,1,1,1,1],
    [1,0,1,1,1,1,1,1,0,1],
    [0,1,0,1,1,1,1,0,1,0],
    [0,0,1,1,1,1,1,1,0,0],
  ]},
  { name: 'Maze', grid: [
    [1,1,1,1,1,1,1,1,1,1],
    [0,0,0,0,0,0,0,0,0,1],
    [1,1,1,1,1,1,1,1,0,1],
    [1,0,0,0,0,0,0,0,0,1],
    [1,0,1,1,1,1,1,1,1,1],
    [1,0,0,0,0,0,0,0,0,0],
    [1,1,1,1,1,1,1,1,0,1],
    [0,0,0,0,0,0,0,0,0,1],
  ]},
  { name: 'Cross', grid: [
    [0,0,0,1,1,1,1,0,0,0],
    [0,0,0,1,5,5,1,0,0,0],
    [0,0,0,1,1,1,1,0,0,0],
    [1,1,1,1,1,1,1,1,1,1],
    [1,5,1,1,4,4,1,1,5,1],
    [1,1,1,1,1,1,1,1,1,1],
    [0,0,0,1,1,1,1,0,0,0],
    [0,0,0,1,5,5,1,0,0,0],
    [0,0,0,1,1,1,1,0,0,0],
  ]},
  { name: 'Shield Wall', boss: true, grid: [
    [3,3,3,3,3,3,3,3,3,3],
    [0,0,0,0,5,5,0,0,0,0],
    [2,2,2,0,0,0,0,2,2,2],
    [1,1,4,1,1,1,1,4,1,1],
    [1,1,1,1,1,1,1,1,1,1],
    [2,2,2,0,0,0,0,2,2,2],
    [0,0,0,0,5,5,0,0,0,0],
    [3,3,3,3,3,3,3,3,3,3],
  ]},
  { name: 'Arrow', grid: [
    [0,0,0,0,1,1,0,0,0,0],
    [0,0,0,1,1,1,1,0,0,0],
    [0,0,1,1,1,1,1,1,0,0],
    [0,1,1,1,1,1,1,1,1,0],
    [1,1,1,1,1,1,1,1,1,1],
    [0,0,0,1,1,1,1,0,0,0],
    [0,0,0,1,1,1,1,0,0,0],
    [0,0,0,1,1,1,1,0,0,0],
    [0,0,0,1,1,1,1,0,0,0],
  ]},
  { name: 'Star', grid: [
    [0,0,0,0,1,1,0,0,0,0],
    [0,0,0,0,1,1,0,0,0,0],
    [1,1,1,1,1,1,1,1,1,1],
    [0,1,1,1,1,1,1,1,1,0],
    [0,0,1,1,1,1,1,1,0,0],
    [0,1,1,0,1,1,0,1,1,0],
    [1,1,0,0,0,0,0,0,1,1],
  ]},
  { name: 'Scatter', grid: [
    [2,0,1,0,0,0,1,0,2,0],
    [0,0,0,2,0,2,0,0,0,0],
    [1,0,2,0,4,0,2,0,1,0],
    [0,2,0,0,0,0,0,2,0,0],
    [0,0,1,0,5,5,0,1,0,0],
    [2,0,0,2,0,0,2,0,0,2],
    [0,0,2,0,0,0,0,2,0,0],
    [1,0,0,0,2,2,0,0,0,1],
  ]},
  { name: 'Crown', grid: [
    [1,0,0,1,0,0,1,0,0,1],
    [1,1,0,1,1,1,1,0,1,1],
    [1,1,1,1,1,1,1,1,1,1],
    [1,1,1,1,5,5,1,1,1,1],
    [0,1,1,1,1,1,1,1,1,0],
    [0,0,1,1,1,1,1,1,0,0],
    [0,0,0,1,1,1,1,0,0,0],
  ]},
  { name: 'Bunker', boss: true, grid: [
    [3,0,0,3,0,0,3,0,0,3],
    [2,2,0,2,2,0,2,2,0,2],
    [1,4,0,1,4,0,1,4,0,1],
    [1,1,0,1,1,0,1,1,0,1],
    [5,1,0,5,1,0,5,1,0,5],
    [0,0,0,0,0,0,0,0,0,0],
    [2,2,2,2,2,2,2,2,2,2],
    [1,1,1,1,1,1,1,1,1,1],
  ]},
  { name: 'Helix', grid: [
    [1,1,0,0,0,0,0,0,1,1],
    [0,1,1,0,0,0,0,1,1,0],
    [0,0,1,1,0,0,1,1,0,0],
    [0,0,0,1,1,1,1,0,0,0],
    [0,0,1,1,0,0,1,1,0,0],
    [0,1,1,0,0,0,0,1,1,0],
    [1,1,0,0,0,0,0,0,1,1],
    [0,1,1,0,0,0,0,1,1,0],
    [0,0,1,1,5,5,1,1,0,0],
  ]},
  { name: 'Grid Lock', grid: [
    [3,1,1,3,1,1,3,1,1,3],
    [1,1,1,1,1,1,1,1,1,1],
    [1,1,4,1,1,1,1,4,1,1],
    [3,1,1,3,1,1,3,1,1,3],
    [1,1,1,1,1,1,1,1,1,1],
    [1,1,4,1,1,1,1,4,1,1],
    [3,1,1,3,1,1,3,1,1,3],
  ]},
  { name: 'Pac-Man', grid: [
    [0,0,1,1,1,1,1,1,0,0],
    [0,1,1,1,1,1,1,1,1,0],
    [1,1,1,1,1,0,0,0,0,0],
    [1,1,1,5,1,0,0,0,0,0],
    [1,1,1,1,1,0,0,0,0,0],
    [0,1,1,1,1,1,1,1,1,0],
    [0,0,1,1,1,1,1,1,0,0],
  ]},
  { name: 'Skull', grid: [
    [0,0,1,1,1,1,1,1,0,0],
    [0,1,1,1,1,1,1,1,1,0],
    [1,1,0,0,1,1,0,0,1,1],
    [1,1,0,0,1,1,0,0,1,1],
    [0,1,1,1,1,1,1,1,1,0],
    [0,0,1,0,1,1,0,1,0,0],
    [0,0,0,1,0,0,1,0,0,0],
  ]},
  { name: 'Final Stand', boss: true, grid: [
    [3,3,5,3,3,3,3,5,3,3],
    [2,4,2,2,2,2,2,2,4,2],
    [2,1,1,4,1,1,4,1,1,2],
    [0,1,1,1,5,5,1,1,1,0],
    [2,1,1,4,1,1,4,1,1,2],
    [2,4,2,2,2,2,2,2,4,2],
    [3,3,5,3,3,3,3,5,3,3],
    [0,0,0,2,4,4,2,0,0,0],
    [0,0,0,0,2,2,0,0,0,0],
  ]},
];

// ── Helpers ──────────────────────────────────────────────────────────
function clamp(v: number, lo: number, hi: number) { return v < lo ? lo : v > hi ? hi : v; }
function rand(lo: number, hi: number) { return lo + Math.random() * (hi - lo); }
function randInt(lo: number, hi: number) { return Math.floor(rand(lo, hi + 1)); }
function hexToRgba(hex: string, a: number): string {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r},${g},${b},${a})`;
}

// ── Main Game Class ──────────────────────────────────────────────────
class BrickBreakerGame {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;

  private scene: Scene = 'menu';
  private mode: GameMode = 'campaign';
  private diff: Difficulty = 'normal';
  private levelIdx = 0;

  private bricks: Brick[] = [];
  private balls: Ball[] = [];
  private powerUps: PowerUp[] = [];
  private particles: Particle[] = [];
  private lasers: Laser[] = [];

  private paddleX = GW / 2;
  private paddleTarget = GW / 2;
  private paddleW = 72;
  private lives = 3;
  private score = 0;
  private combo = 0;
  private comboTimer = 0;
  private powerUpCount = 0;

  // Active power-up timers (seconds remaining)
  private wideTimer = 0;
  private laserTimer = 0;
  private slowTimer = 0;
  private fireTimer = 0;
  private laserCooldown = 0;

  // Endless mode
  private endlessRowTimer = 0;
  private endlessSpeed = 1;
  private endlessRowCount = 0;

  // Visual
  private shakeTimer = 0;
  private shakeIntensity = 0;
  private flashTimer = 0;
  private flashColor = '#fff';
  private bgStars: { x: number; y: number; s: number; b: number }[] = [];

  // Input
  private keys = new Set<string>();
  private mouseActive = false;

  // Campaign progress
  private campaignStars: number[] = [];
  private highestLevel = 0;

  // Menu elements
  private menuEl: HTMLDivElement | null = null;
  private hudEl: HTMLDivElement | null = null;
  private pauseEl: HTMLDivElement | null = null;
  private levelCompleteEl: HTMLDivElement | null = null;
  private gameOverEl: HTMLDivElement | null = null;

  // Timing
  private lastTime = 0;
  private settingsUI: ReturnType<typeof createSettingsUI> | null = null;

  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = GW;
    this.canvas.height = GH;
    this.ctx = this.canvas.getContext('2d')!;
    this.canvas.style.cssText = `position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);image-rendering:pixelated;cursor:none;`;
    document.body.appendChild(this.canvas);
    this.resize();
    window.addEventListener('resize', () => this.resize());

    this.loadProgress();
    this.initStars();
    this.initInput();
    this.settingsUI = createSettingsUI('brick-breaker', { sections: ['audio', 'visual'] });
    this.buildMenu();

    Music.playMood('default', 'brick-breaker');
    this.lastTime = performance.now();
    requestAnimationFrame(t => this.loop(t));
  }

  // ── Canvas scaling ──────────────────────────────────────────────
  private resize(): void {
    const scale = Math.min(window.innerWidth / GW, window.innerHeight / GH) * 0.98;
    this.canvas.style.width = `${GW * scale}px`;
    this.canvas.style.height = `${GH * scale}px`;
  }

  // ── Star background ─────────────────────────────────────────────
  private initStars(): void {
    this.bgStars = [];
    for (let i = 0; i < 60; i++) {
      this.bgStars.push({ x: rand(0, GW), y: rand(0, GH), s: rand(0.5, 2), b: rand(0.2, 0.7) });
    }
  }

  // ── Persistence ─────────────────────────────────────────────────
  private loadProgress(): void {
    this.campaignStars = Storage.get<number[]>('bb_stars', new Array(25).fill(0));
    this.highestLevel = Storage.get<number>('bb_highest', 0);
    this.diff = (Storage.get<string>('bb_diff', 'normal') as Difficulty) || 'normal';
  }
  private saveProgress(): void {
    Storage.set('bb_stars', this.campaignStars);
    Storage.set('bb_highest', this.highestLevel);
    Storage.set('bb_diff', this.diff);
  }

  // ── Input ───────────────────────────────────────────────────────
  private initInput(): void {
    document.addEventListener('keydown', e => {
      this.keys.add(e.key);
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        this.handleAction();
      }
      if (e.key === 'Escape' || e.key === 'p') {
        if (this.scene === 'playing') this.pause();
        else if (this.scene === 'paused') this.resume();
      }
    });
    document.addEventListener('keyup', e => this.keys.delete(e.key));

    this.canvas.addEventListener('mousemove', e => {
      const rect = this.canvas.getBoundingClientRect();
      this.paddleTarget = (e.clientX - rect.left) / rect.width * GW;
      this.mouseActive = true;
    });
    this.canvas.addEventListener('click', () => this.handleAction());

    this.canvas.addEventListener('touchmove', e => {
      e.preventDefault();
      const rect = this.canvas.getBoundingClientRect();
      this.paddleTarget = (e.touches[0].clientX - rect.left) / rect.width * GW;
      this.mouseActive = true;
    }, { passive: false });
    this.canvas.addEventListener('touchstart', e => {
      e.preventDefault();
      const rect = this.canvas.getBoundingClientRect();
      this.paddleTarget = (e.touches[0].clientX - rect.left) / rect.width * GW;
      this.mouseActive = true;
      this.handleAction();
    }, { passive: false });
  }

  private handleAction(): void {
    if (this.scene === 'playing') {
      for (const b of this.balls) {
        if (b.stuck) {
          b.stuck = false;
          const angle = -Math.PI / 2 + rand(-0.3, 0.3);
          const sp = this.getBallSpeed();
          b.vx = Math.cos(angle) * sp;
          b.vy = Math.sin(angle) * sp;
        }
      }
    }
  }

  // ── Menu ────────────────────────────────────────────────────────
  private buildMenu(): void {
    if (this.menuEl) this.menuEl.remove();
    const el = document.createElement('div');
    el.id = 'bb-menu';
    el.innerHTML = `
<style>
  #bb-menu { position:fixed;inset:0;z-index:50;display:flex;align-items:center;justify-content:center;
    font-family:'Courier New',monospace;color:#e2e8f0;overflow-y:auto; }
  #bb-menu { background:radial-gradient(ellipse at center,rgba(15,20,30,0.85),rgba(5,5,12,0.95)); }
  .bb-card { width:min(440px,94vw);background:linear-gradient(145deg,#131d2a,#1a2438);
    border:2px solid rgba(249,115,22,0.25);border-radius:18px;padding:28px 24px;
    box-shadow:0 0 60px rgba(0,0,0,0.6),0 0 30px rgba(249,115,22,0.08),inset 0 1px 0 rgba(255,255,255,0.06);
    animation:bbPulse 3s ease-in-out infinite; }
  @keyframes bbPulse { 0%,100%{box-shadow:0 0 30px rgba(0,0,0,0.6),0 0 20px rgba(249,115,22,0.1),inset 0 1px 0 rgba(255,255,255,0.06)}
    50%{box-shadow:0 0 30px rgba(0,0,0,0.6),0 0 50px rgba(249,115,22,0.2),inset 0 1px 0 rgba(255,255,255,0.06)} }
  .bb-title { text-align:center;font-size:36px;font-weight:900;letter-spacing:6px;
    background:linear-gradient(90deg,#ef4444,#f97316,#eab308);-webkit-background-clip:text;
    -webkit-text-fill-color:transparent;text-shadow:none;margin-bottom:4px; }
  .bb-sub { text-align:center;font-size:13px;color:#94a3b8;letter-spacing:3px;margin-bottom:20px; }
  .bb-tabs { display:flex;gap:0;border-bottom:2px solid rgba(255,255,255,0.08);margin-bottom:16px;position:relative; }
  .bb-tab { flex:1;padding:10px 0;text-align:center;font-size:12px;letter-spacing:2px;cursor:pointer;
    color:#64748b;transition:color 0.2s;background:none;border:none;font-family:inherit; }
  .bb-tab.active { color:#f97316; }
  .bb-tab-ind { position:absolute;bottom:-2px;height:2px;background:#f97316;transition:left 0.3s,width 0.3s;border-radius:1px; }
  .bb-panel { display:none;animation:bbFadeIn 0.25s ease; }
  .bb-panel.active { display:block; }
  @keyframes bbFadeIn { from{opacity:0;transform:translateY(6px)} to{opacity:1;transform:translateY(0)} }

  .bb-mode-row { display:flex;gap:10px;margin-bottom:14px; }
  .bb-mode-btn { flex:1;padding:18px 12px;border-radius:10px;border:2px solid rgba(255,255,255,0.1);
    background:rgba(255,255,255,0.03);cursor:pointer;transition:all 0.2s;font-family:inherit;color:#94a3b8;
    display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px; }
  .bb-mode-btn:hover { border-color:rgba(255,255,255,0.2); }
  .bb-mode-btn.sel { border-color:#f97316;color:#fff;background:rgba(249,115,22,0.1); }
  .bb-mode-btn .m-icon { font-size:28px;line-height:1; }
  .bb-mode-btn .m-name { font-size:13px;font-weight:700;letter-spacing:1px; }
  .bb-mode-btn .m-desc { font-size:10px;color:#64748b;text-align:center;line-height:1.3; }

  .bb-lvl-grid { display:grid;grid-template-columns:repeat(5,1fr);gap:6px;margin:12px 0; }
  .bb-lvl { width:100%;aspect-ratio:1;border-radius:8px;border:2px solid rgba(255,255,255,0.08);
    background:rgba(255,255,255,0.03);display:flex;flex-direction:column;align-items:center;
    justify-content:center;cursor:pointer;transition:all 0.2s;font-family:inherit;color:#94a3b8;font-size:14px;font-weight:700; }
  .bb-lvl:hover:not(.locked) { border-color:rgba(249,115,22,0.5);background:rgba(249,115,22,0.08); }
  .bb-lvl.sel { border-color:#f97316;color:#fff;background:rgba(249,115,22,0.15); }
  .bb-lvl.locked { opacity:0.3;cursor:default; }
  .bb-lvl.boss { border-color:rgba(239,68,68,0.3); }
  .bb-lvl .stars { font-size:9px;margin-top:2px; }

  .bb-diff-row { display:flex;gap:8px;margin:10px 0; }
  .bb-diff { flex:1;padding:12px 8px;border-radius:10px;border:2px solid rgba(255,255,255,0.08);
    background:rgba(255,255,255,0.03);cursor:pointer;text-align:center;transition:all 0.2s;font-family:inherit;color:#94a3b8; }
  .bb-diff:hover { border-color:rgba(255,255,255,0.15); }
  .bb-diff.sel { color:#fff; }
  .bb-diff .d-icon { font-size:22px;display:block;margin-bottom:4px; }
  .bb-diff .d-name { font-size:12px;font-weight:700;letter-spacing:1px; }
  .bb-diff .d-stat { font-size:9px;color:#64748b;margin-top:4px;line-height:1.4; }

  .bb-play { width:100%;padding:14px 0;border-radius:12px;border:none;cursor:pointer;
    font-family:inherit;font-size:18px;font-weight:900;letter-spacing:4px;color:#fff;
    background:linear-gradient(90deg,#ef4444,#f97316);box-shadow:0 4px 20px rgba(249,115,22,0.3);
    transition:transform 0.15s,box-shadow 0.15s;margin-top:16px; }
  .bb-play:hover { transform:scale(1.02);box-shadow:0 6px 28px rgba(249,115,22,0.5); }
  .bb-bot-row { display:flex;justify-content:space-between;align-items:center;margin-top:12px;font-size:12px;color:#64748b; }
  .bb-back { background:none;border:1px solid rgba(255,255,255,0.1);color:#94a3b8;border-radius:8px;
    padding:8px 16px;cursor:pointer;font-family:inherit;font-size:12px;transition:all 0.2s; }
  .bb-back:hover { border-color:rgba(255,255,255,0.3);color:#fff; }
  .bb-hint { text-align:center;font-size:10px;color:#475569;margin-top:12px;letter-spacing:1px; }
</style>
<div class="bb-card">
  <div class="bb-title">BRICK BREAKER</div>
  <div class="bb-sub">CLASSIC ARCADE</div>
  <div class="bb-tabs">
    <button class="bb-tab active" data-tab="mode">MODE</button>
    <button class="bb-tab" data-tab="levels">LEVELS</button>
    <button class="bb-tab" data-tab="diff">DIFFICULTY</button>
    <div class="bb-tab-ind" style="left:0;width:33.33%"></div>
  </div>
  <div class="bb-panel active" data-panel="mode">
    <div class="bb-mode-row">
      <button class="bb-mode-btn ${this.mode === 'campaign' ? 'sel' : ''}" data-mode="campaign">
        <span class="m-icon">🏰</span><span class="m-name">CAMPAIGN</span>
        <span class="m-desc">25 unique levels</span>
      </button>
      <button class="bb-mode-btn ${this.mode === 'endless' ? 'sel' : ''}" data-mode="endless">
        <span class="m-icon">♾️</span><span class="m-name">ENDLESS</span>
        <span class="m-desc">Survive as long as you can</span>
      </button>
    </div>
  </div>
  <div class="bb-panel" data-panel="levels">
    <div class="bb-lvl-grid">
      ${LEVELS.map((lv, i) => {
        const locked = i > this.highestLevel;
        const stars = this.campaignStars[i] || 0;
        const sel = i === this.levelIdx;
        const boss = lv.boss ? ' boss' : '';
        return `<button class="bb-lvl${locked ? ' locked' : ''}${sel ? ' sel' : ''}${boss}" data-lvl="${i}" ${locked ? 'disabled' : ''}>
          ${locked ? '🔒' : i + 1}
          <span class="stars">${locked ? '' : '★'.repeat(stars) + '☆'.repeat(3 - stars)}</span>
        </button>`;
      }).join('')}
    </div>
  </div>
  <div class="bb-panel" data-panel="diff">
    <div class="bb-diff-row">
      <button class="bb-diff ${this.diff === 'easy' ? 'sel' : ''}" data-diff="easy" style="${this.diff === 'easy' ? 'border-color:#22c55e;background:rgba(34,197,94,0.1)' : ''}">
        <span class="d-icon">😌</span><span class="d-name">EASY</span>
        <span class="d-stat">5 lives · Wide paddle<br>Slow ball · More power-ups</span>
      </button>
      <button class="bb-diff ${this.diff === 'normal' ? 'sel' : ''}" data-diff="normal" style="${this.diff === 'normal' ? 'border-color:#3b82f6;background:rgba(59,130,246,0.1)' : ''}">
        <span class="d-icon">⚡</span><span class="d-name">NORMAL</span>
        <span class="d-stat">3 lives · Standard<br>Balanced gameplay</span>
      </button>
      <button class="bb-diff ${this.diff === 'hard' ? 'sel' : ''}" data-diff="hard" style="${this.diff === 'hard' ? 'border-color:#ef4444;background:rgba(239,68,68,0.1)' : ''}">
        <span class="d-icon">💀</span><span class="d-name">HARD</span>
        <span class="d-stat">2 lives · Narrow paddle<br>Fast ball · Rare power-ups</span>
      </button>
    </div>
  </div>
  <button class="bb-play">PLAY</button>
  <div class="bb-hint">← → or Mouse to move · Space to launch</div>
  <div class="bb-bot-row">
    <span>Best: ${Storage.getHighScore('brick-breaker').toLocaleString()}</span>
    <button class="bb-back">← Back to Hub</button>
  </div>
</div>`;
    document.body.appendChild(el);
    this.menuEl = el;

    // Tab switching
    el.querySelectorAll<HTMLButtonElement>('.bb-tab').forEach((tab, i) => {
      tab.addEventListener('click', () => {
        el.querySelectorAll('.bb-tab').forEach(t => t.classList.remove('active'));
        el.querySelectorAll('.bb-panel').forEach(p => p.classList.remove('active'));
        tab.classList.add('active');
        el.querySelector(`.bb-panel[data-panel="${tab.dataset.tab}"]`)?.classList.add('active');
        const ind = el.querySelector<HTMLDivElement>('.bb-tab-ind');
        if (ind) { ind.style.left = `${i * 33.33}%`; ind.style.width = '33.33%'; }
      });
    });

    // Mode
    el.querySelectorAll<HTMLButtonElement>('.bb-mode-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        this.mode = btn.dataset.mode as GameMode;
        el.querySelectorAll('.bb-mode-btn').forEach(b => b.classList.remove('sel'));
        btn.classList.add('sel');
        SFX.uiClick();
      });
    });

    // Level select
    el.querySelectorAll<HTMLButtonElement>('.bb-lvl').forEach(btn => {
      btn.addEventListener('click', () => {
        if (btn.classList.contains('locked')) return;
        this.levelIdx = parseInt(btn.dataset.lvl!, 10);
        el.querySelectorAll('.bb-lvl').forEach(b => b.classList.remove('sel'));
        btn.classList.add('sel');
        SFX.uiClick();
      });
    });

    // Difficulty
    el.querySelectorAll<HTMLButtonElement>('.bb-diff').forEach(btn => {
      btn.addEventListener('click', () => {
        this.diff = btn.dataset.diff as Difficulty;
        el.querySelectorAll('.bb-diff').forEach(b => {
          b.classList.remove('sel');
          (b as HTMLElement).style.borderColor = 'rgba(255,255,255,0.08)';
          (b as HTMLElement).style.background = 'rgba(255,255,255,0.03)';
        });
        btn.classList.add('sel');
        const cfg = DIFF[this.diff];
        btn.style.borderColor = cfg.color;
        btn.style.background = hexToRgba(cfg.color, 0.1);
        this.saveProgress();
        SFX.uiClick();
      });
    });

    // Play
    el.querySelector('.bb-play')!.addEventListener('click', () => {
      this.startGame();
      SFX.uiClick();
    });

    // Back
    el.querySelector('.bb-back')!.addEventListener('click', () => {
      window.location.href = '/';
    });
  }

  // ── HUD ─────────────────────────────────────────────────────────
  private buildHUD(): void {
    if (this.hudEl) this.hudEl.remove();
    const el = document.createElement('div');
    el.id = 'bb-hud';
    el.innerHTML = `
<style>
  #bb-hud { position:fixed;inset:0;z-index:20;pointer-events:none;font-family:'Courier New',monospace; }
  .hud-top { position:absolute;top:10px;left:0;right:0;display:flex;justify-content:space-between;align-items:center;padding:0 16px; }
  .hud-score { font-size:22px;font-weight:900;color:#fff;letter-spacing:2px;text-shadow:0 0 10px rgba(249,115,22,0.6); }
  .hud-lives { font-size:16px;color:#ef4444; }
  .hud-info { font-size:11px;color:#64748b;text-align:center; }
  .hud-combo { position:absolute;top:40px;left:50%;transform:translateX(-50%);font-size:16px;font-weight:900;
    color:#fbbf24;text-shadow:0 0 10px rgba(251,191,36,0.8);opacity:0;transition:opacity 0.2s; }
  .hud-msg { position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);font-size:24px;font-weight:900;
    color:#fff;text-shadow:0 0 20px rgba(249,115,22,0.8);opacity:0;transition:opacity 0.3s;text-align:center;
    background:rgba(0,0,0,0.4);padding:8px 20px;border-radius:10px;pointer-events:none; }
  .hud-pause { position:absolute;top:10px;right:60px;pointer-events:auto;background:none;border:1px solid rgba(255,255,255,0.15);
    color:#94a3b8;border-radius:6px;padding:4px 10px;cursor:pointer;font-family:inherit;font-size:11px; }
</style>
<div class="hud-top">
  <div class="hud-score" id="hud-score">0</div>
  <div class="hud-info" id="hud-info"></div>
  <div class="hud-lives" id="hud-lives"></div>
</div>
<div class="hud-combo" id="hud-combo"></div>
<div class="hud-msg" id="hud-msg"></div>
<button class="hud-pause" id="hud-pause">❚❚</button>`;
    document.body.appendChild(el);
    this.hudEl = el;
    el.querySelector('#hud-pause')!.addEventListener('click', () => {
      if (this.scene === 'playing') this.pause();
      else if (this.scene === 'paused') this.resume();
    });
  }

  private updateHUD(): void {
    const scoreEl = document.getElementById('hud-score');
    const livesEl = document.getElementById('hud-lives');
    const infoEl = document.getElementById('hud-info');
    const comboEl = document.getElementById('hud-combo');
    if (scoreEl) scoreEl.textContent = this.score.toLocaleString();
    if (livesEl) livesEl.textContent = '❤️'.repeat(Math.max(0, this.lives));
    if (infoEl) {
      if (this.mode === 'campaign') {
        infoEl.textContent = `Level ${this.levelIdx + 1} — ${LEVELS[this.levelIdx].name}`;
      } else {
        infoEl.textContent = `Endless — Wave ${this.endlessRowCount}`;
      }
    }
    if (comboEl) {
      if (this.combo > 1 && this.comboTimer > 0) {
        comboEl.textContent = `${this.combo}x COMBO!`;
        comboEl.style.opacity = '1';
      } else {
        comboEl.style.opacity = '0';
      }
    }
  }

  private showMsg(text: string, duration = 1500): void {
    const el = document.getElementById('hud-msg');
    if (!el) return;
    el.textContent = text;
    el.style.opacity = '1';
    setTimeout(() => { el.style.opacity = '0'; }, duration);
  }

  // ── Start game ──────────────────────────────────────────────────
  private startGame(): void {
    if (this.menuEl) { this.menuEl.style.display = 'none'; }
    this.removeLevelComplete();
    this.removeGameOver();

    const cfg = DIFF[this.diff];
    this.lives = cfg.lives;
    this.score = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.paddleW = cfg.paddleW;
    this.paddleX = GW / 2;
    this.paddleTarget = GW / 2;
    this.powerUpCount = 0;
    this.clearTimers();

    if (this.mode === 'campaign') {
      this.initLevel(this.levelIdx);
    } else {
      this.initEndless();
    }
    this.scene = 'playing';
    this.buildHUD();
    this.updateHUD();
    Storage.incrementGamesPlayed('brick-breaker');
  }

  private clearTimers(): void {
    this.wideTimer = 0; this.laserTimer = 0;
    this.slowTimer = 0; this.fireTimer = 0;
    this.laserCooldown = 0;
    this.endlessRowTimer = 0; this.endlessRowCount = 0; this.endlessSpeed = 1;
  }

  // ── Level init ──────────────────────────────────────────────────
  private initLevel(idx: number): void {
    const lv = LEVELS[clamp(idx, 0, LEVELS.length - 1)];
    this.bricks = [];
    this.balls = [];
    this.powerUps = [];
    this.particles = [];
    this.lasers = [];

    const gridH = lv.grid.length;
    const offsetY = BRICK_TOP + (ROWS - gridH) * (BRICK_H + BRICK_PAD) / 2;

    for (let r = 0; r < gridH; r++) {
      for (let c = 0; c < lv.grid[r].length; c++) {
        const type = lv.grid[r][c] as BrickType;
        if (type === 0) continue;
        const x = BRICK_PAD + c * (BRICK_W + BRICK_PAD);
        const y = offsetY + r * (BRICK_H + BRICK_PAD);
        this.bricks.push({
          row: r, col: c, type, hp: brickHp(type), maxHp: brickHp(type),
          color: brickColor(type, r), x, y, alive: true, shake: 0,
        });
      }
    }
    this.spawnBallOnPaddle();
  }

  // ── Endless init ────────────────────────────────────────────────
  private initEndless(): void {
    this.bricks = [];
    this.balls = [];
    this.powerUps = [];
    this.particles = [];
    this.lasers = [];
    this.endlessRowTimer = 0;
    this.endlessRowCount = 0;
    this.endlessSpeed = 1;

    for (let r = 0; r < 5; r++) {
      this.addEndlessRow(BRICK_TOP + r * (BRICK_H + BRICK_PAD));
    }
    this.spawnBallOnPaddle();
  }

  private addEndlessRow(yPos: number): void {
    this.endlessRowCount++;
    for (let c = 0; c < COLS; c++) {
      if (Math.random() < 0.25) continue;
      let type: BrickType = 1;
      const r2 = Math.random();
      if (this.endlessRowCount > 10 && r2 < 0.1) type = 2;
      if (this.endlessRowCount > 20 && r2 < 0.05) type = 4;
      if (r2 > 0.92) type = 5;
      const x = BRICK_PAD + c * (BRICK_W + BRICK_PAD);
      this.bricks.push({
        row: this.endlessRowCount, col: c, type, hp: brickHp(type), maxHp: brickHp(type),
        color: brickColor(type, this.endlessRowCount), x, y: yPos, alive: true, shake: 0,
      });
    }
  }

  private spawnBallOnPaddle(): void {
    this.balls = [{
      x: this.paddleX, y: PADDLE_Y - BALL_R - 1,
      vx: 0, vy: 0, fire: false, stuck: true, trail: [],
    }];
  }

  private getBallSpeed(): number {
    const base = DIFF[this.diff].ballSpeed;
    return this.slowTimer > 0 ? base * 0.55 : base;
  }

  // ── Pause / Resume ──────────────────────────────────────────────
  private pause(): void {
    this.scene = 'paused';
    if (!this.pauseEl) {
      const el = document.createElement('div');
      el.id = 'bb-pause';
      el.style.cssText = `position:fixed;inset:0;z-index:60;display:flex;align-items:center;justify-content:center;
        background:rgba(0,0,0,0.7);font-family:'Courier New',monospace;`;
      el.innerHTML = `<div style="text-align:center">
        <div style="font-size:32px;font-weight:900;color:#fff;letter-spacing:6px;margin-bottom:16px">PAUSED</div>
        <button id="bb-resume" style="padding:12px 32px;border-radius:10px;border:none;background:linear-gradient(90deg,#ef4444,#f97316);
          color:#fff;font-size:16px;font-weight:900;letter-spacing:3px;cursor:pointer;font-family:inherit;margin:4px">RESUME</button>
        <button id="bb-quit" style="padding:10px 24px;border-radius:10px;border:1px solid rgba(255,255,255,0.2);background:transparent;
          color:#94a3b8;font-size:13px;cursor:pointer;font-family:inherit;margin:4px;letter-spacing:2px">QUIT</button>
      </div>`;
      document.body.appendChild(el);
      this.pauseEl = el;
      el.querySelector('#bb-resume')!.addEventListener('click', () => this.resume());
      el.querySelector('#bb-quit')!.addEventListener('click', () => this.quitToMenu());
    }
    this.pauseEl.style.display = 'flex';
  }

  private resume(): void {
    this.scene = 'playing';
    if (this.pauseEl) this.pauseEl.style.display = 'none';
    this.lastTime = performance.now();
  }

  private quitToMenu(): void {
    this.scene = 'menu';
    if (this.pauseEl) { this.pauseEl.remove(); this.pauseEl = null; }
    if (this.hudEl) { this.hudEl.remove(); this.hudEl = null; }
    this.buildMenu();
    if (this.menuEl) this.menuEl.style.display = 'flex';
  }

  // ── Level complete ──────────────────────────────────────────────
  private onLevelComplete(): void {
    this.scene = 'levelComplete';
    SFX.levelClear();
    const stars = this.lives >= 3 ? 3 : this.lives >= 2 ? 2 : 1;
    if (this.mode === 'campaign') {
      this.campaignStars[this.levelIdx] = Math.max(this.campaignStars[this.levelIdx] || 0, stars);
      if (this.levelIdx + 1 > this.highestLevel) this.highestLevel = this.levelIdx + 1;
      this.saveProgress();
      const cleared = this.campaignStars.filter(s => s > 0).length;
      checkAchievement('bb_clear5', cleared >= 5);
      checkAchievement('bb_clear25', cleared >= 25);
    }

    this.removeLevelComplete();
    const el = document.createElement('div');
    el.id = 'bb-lvl-complete';
    el.style.cssText = `position:fixed;inset:0;z-index:60;display:flex;align-items:center;justify-content:center;
      background:rgba(0,0,0,0.7);font-family:'Courier New',monospace;`;
    const isLast = this.levelIdx >= LEVELS.length - 1;
    el.innerHTML = `<div style="text-align:center">
      <div style="font-size:14px;color:#f97316;letter-spacing:4px;margin-bottom:6px">LEVEL CLEARED</div>
      <div style="font-size:28px;font-weight:900;color:#fff;margin-bottom:8px">${LEVELS[this.levelIdx]?.name || 'Endless'}</div>
      <div style="font-size:36px;margin-bottom:12px">${'⭐'.repeat(stars)}${'☆'.repeat(3 - stars)}</div>
      <div style="font-size:18px;color:#94a3b8;margin-bottom:16px">Score: ${this.score.toLocaleString()}</div>
      ${!isLast && this.mode === 'campaign' ? `<button id="bb-next" style="padding:12px 32px;border-radius:10px;border:none;background:linear-gradient(90deg,#ef4444,#f97316);
        color:#fff;font-size:16px;font-weight:900;letter-spacing:3px;cursor:pointer;font-family:inherit;margin:4px">NEXT LEVEL</button>` : ''}
      <button id="bb-menu-btn" style="padding:10px 24px;border-radius:10px;border:1px solid rgba(255,255,255,0.2);background:transparent;
        color:#94a3b8;font-size:13px;cursor:pointer;font-family:inherit;margin:4px;letter-spacing:2px">MENU</button>
    </div>`;
    document.body.appendChild(el);
    this.levelCompleteEl = el;

    el.querySelector('#bb-next')?.addEventListener('click', () => {
      this.levelIdx++;
      this.removeLevelComplete();
      this.clearTimers();
      this.initLevel(this.levelIdx);
      this.scene = 'playing';
    });
    el.querySelector('#bb-menu-btn')!.addEventListener('click', () => {
      this.removeLevelComplete();
      this.quitToMenu();
    });
  }
  private removeLevelComplete(): void {
    if (this.levelCompleteEl) { this.levelCompleteEl.remove(); this.levelCompleteEl = null; }
  }

  // ── Game over ───────────────────────────────────────────────────
  private onGameOver(): void {
    this.scene = 'gameOver';
    SFX.bbGameOver();
    Storage.setHighScore('brick-breaker', this.score);
    const progress = Storage.getProgress('brick-breaker');
    if (this.score > progress.highScore) {
      Storage.updateProgress('brick-breaker', { highScore: this.score });
    }
    checkAchievement('bb_endless5k', this.mode === 'endless' && this.score >= 5000);
    checkAchievement('bb_powerup20', this.powerUpCount >= 20);

    this.removeGameOver();
    const el = document.createElement('div');
    el.id = 'bb-gameover';
    el.style.cssText = `position:fixed;inset:0;z-index:60;display:flex;align-items:center;justify-content:center;
      background:rgba(0,0,0,0.8);font-family:'Courier New',monospace;`;
    el.innerHTML = `<div style="text-align:center">
      <div style="font-size:32px;font-weight:900;color:#ef4444;letter-spacing:6px;margin-bottom:12px">GAME OVER</div>
      <div style="font-size:20px;color:#fff;margin-bottom:4px">Score: ${this.score.toLocaleString()}</div>
      <div style="font-size:13px;color:#64748b;margin-bottom:20px">Best: ${Storage.getHighScore('brick-breaker').toLocaleString()}</div>
      <button id="bb-retry" style="padding:12px 32px;border-radius:10px;border:none;background:linear-gradient(90deg,#ef4444,#f97316);
        color:#fff;font-size:16px;font-weight:900;letter-spacing:3px;cursor:pointer;font-family:inherit;margin:4px">RETRY</button>
      <button id="bb-menu-btn2" style="padding:10px 24px;border-radius:10px;border:1px solid rgba(255,255,255,0.2);background:transparent;
        color:#94a3b8;font-size:13px;cursor:pointer;font-family:inherit;margin:4px;letter-spacing:2px">MENU</button>
    </div>`;
    document.body.appendChild(el);
    this.gameOverEl = el;

    el.querySelector('#bb-retry')!.addEventListener('click', () => {
      this.removeGameOver();
      this.startGame();
    });
    el.querySelector('#bb-menu-btn2')!.addEventListener('click', () => {
      this.removeGameOver();
      this.quitToMenu();
    });
  }
  private removeGameOver(): void {
    if (this.gameOverEl) { this.gameOverEl.remove(); this.gameOverEl = null; }
  }

  // ── Main loop ───────────────────────────────────────────────────
  private loop(now: number): void {
    const raw = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(raw, 0.05);
    if (this.scene === 'playing') this.update(dt);
    this.render();
    requestAnimationFrame(t => this.loop(t));
  }

  // ── Update ──────────────────────────────────────────────────────
  private update(dt: number): void {
    // Paddle movement — keyboard always works, mouse overrides target on move
    const paddleSpeed = 800;
    if (this.keys.has('ArrowLeft') || this.keys.has('a')) this.paddleTarget = this.paddleX - paddleSpeed * dt;
    if (this.keys.has('ArrowRight') || this.keys.has('d')) this.paddleTarget = this.paddleX + paddleSpeed * dt;
    const pw = this.wideTimer > 0 ? this.paddleW * 1.5 : this.paddleW;
    this.paddleTarget = clamp(this.paddleTarget, pw / 2, GW - pw / 2);
    this.paddleX += (this.paddleTarget - this.paddleX) * Math.min(1, dt * 20);
    this.paddleX = clamp(this.paddleX, pw / 2, GW - pw / 2);

    // Timers
    if (this.wideTimer > 0) this.wideTimer -= dt;
    if (this.laserTimer > 0) this.laserTimer -= dt;
    if (this.slowTimer > 0) this.slowTimer -= dt;
    if (this.fireTimer > 0) this.fireTimer -= dt;
    if (this.comboTimer > 0) { this.comboTimer -= dt; if (this.comboTimer <= 0) this.combo = 0; }
    if (this.shakeTimer > 0) this.shakeTimer -= dt;
    if (this.flashTimer > 0) this.flashTimer -= dt;
    if (this.laserCooldown > 0) this.laserCooldown -= dt;

    // Laser auto-fire
    if (this.laserTimer > 0 && this.laserCooldown <= 0) {
      this.laserCooldown = 0.18;
      this.lasers.push({ x: this.paddleX - 10, y: PADDLE_Y });
      this.lasers.push({ x: this.paddleX + 10, y: PADDLE_Y });
      SFX.laserShoot();
    }

    // Update balls
    const speed = this.getBallSpeed();
    for (let i = this.balls.length - 1; i >= 0; i--) {
      const b = this.balls[i];
      if (b.stuck) {
        b.x = this.paddleX;
        b.y = PADDLE_Y - BALL_R - 1;
        continue;
      }

      // Trail
      b.trail.unshift({ x: b.x, y: b.y, a: 1 });
      if (b.trail.length > 8) b.trail.pop();
      for (const t of b.trail) t.a *= 0.8;

      // Normalize speed
      const mag = Math.sqrt(b.vx * b.vx + b.vy * b.vy);
      if (mag > 0) { b.vx = (b.vx / mag) * speed; b.vy = (b.vy / mag) * speed; }

      b.x += b.vx * dt;
      b.y += b.vy * dt;

      // Wall collision
      if (b.x - BALL_R < 0) { b.x = BALL_R; b.vx = Math.abs(b.vx); SFX.wallBounce(); }
      if (b.x + BALL_R > GW) { b.x = GW - BALL_R; b.vx = -Math.abs(b.vx); SFX.wallBounce(); }
      if (b.y - BALL_R < 0) { b.y = BALL_R; b.vy = Math.abs(b.vy); SFX.wallBounce(); }

      // Bottom — lose ball
      if (b.y > GH + BALL_R) {
        this.balls.splice(i, 1);
        continue;
      }

      // Paddle collision
      const pl = this.paddleX - pw / 2;
      const pr = this.paddleX + pw / 2;
      if (b.vy > 0 && b.y + BALL_R >= PADDLE_Y && b.y + BALL_R <= PADDLE_Y + PADDLE_H + 4 &&
          b.x >= pl - BALL_R && b.x <= pr + BALL_R) {
        const hitPos = clamp((b.x - pl) / pw, 0, 1);
        const maxAngle = Math.PI * 0.38;
        const angle = -Math.PI / 2 + (hitPos - 0.5) * 2 * maxAngle;
        b.vx = Math.cos(angle) * speed;
        b.vy = Math.sin(angle) * speed;
        b.y = PADDLE_Y - BALL_R - 1;
        SFX.paddleHit();
        this.combo = 0;
      }

      // Brick collision
      for (const brick of this.bricks) {
        if (!brick.alive) continue;
        if (this.circleRect(b.x, b.y, BALL_R, brick.x, brick.y, BRICK_W, BRICK_H)) {
          this.hitBrick(brick, b);
          if (!b.fire || brick.type === 3) {
            // Reflect
            const cx = b.x - (brick.x + BRICK_W / 2);
            const cy = b.y - (brick.y + BRICK_H / 2);
            const ox = BRICK_W / 2 + BALL_R - Math.abs(cx);
            const oy = BRICK_H / 2 + BALL_R - Math.abs(cy);
            if (ox < oy) b.vx = cx > 0 ? Math.abs(b.vx) : -Math.abs(b.vx);
            else b.vy = cy > 0 ? Math.abs(b.vy) : -Math.abs(b.vy);
          }
          break;
        }
      }
    }

    // All balls lost
    if (this.balls.length === 0) {
      this.lives--;
      SFX.ballLost();
      if (this.lives <= 0) {
        this.onGameOver();
        return;
      }
      this.showMsg(`${this.lives} ${this.lives === 1 ? 'LIFE' : 'LIVES'} LEFT`, 1200);
      this.clearTimers();
      this.paddleW = DIFF[this.diff].paddleW;
      this.spawnBallOnPaddle();
    }

    // Update lasers
    for (let i = this.lasers.length - 1; i >= 0; i--) {
      this.lasers[i].y -= LASER_SPEED * dt;
      if (this.lasers[i].y < -LASER_H) { this.lasers.splice(i, 1); continue; }
      for (const brick of this.bricks) {
        if (!brick.alive) continue;
        if (this.lasers[i] && this.rectRect(this.lasers[i].x - LASER_W / 2, this.lasers[i].y - LASER_H,
            LASER_W, LASER_H, brick.x, brick.y, BRICK_W, BRICK_H)) {
          this.hitBrick(brick);
          this.lasers.splice(i, 1);
          break;
        }
      }
    }

    // Update power-ups
    for (let i = this.powerUps.length - 1; i >= 0; i--) {
      const pu = this.powerUps[i];
      pu.y += pu.vy * dt;
      if (pu.y > GH + 20) { this.powerUps.splice(i, 1); continue; }
      if (pu.y + POWERUP_H / 2 >= PADDLE_Y && pu.y - POWERUP_H / 2 <= PADDLE_Y + PADDLE_H &&
          pu.x + POWERUP_W / 2 >= this.paddleX - pw / 2 && pu.x - POWERUP_W / 2 <= this.paddleX + pw / 2) {
        this.activatePowerUp(pu.kind);
        this.powerUps.splice(i, 1);
      }
    }

    // Update particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 300 * dt;
      p.life -= dt;
      if (p.life <= 0) this.particles.splice(i, 1);
    }

    // Endless mode: add rows + push down
    if (this.mode === 'endless') {
      const interval = Math.max(3, 8 - this.endlessRowCount * 0.15);
      this.endlessRowTimer += dt;
      if (this.endlessRowTimer >= interval) {
        this.endlessRowTimer = 0;
        const pushY = BRICK_H + BRICK_PAD;
        for (const brick of this.bricks) brick.y += pushY;
        this.addEndlessRow(BRICK_TOP);
        // Check if any brick past paddle
        for (const brick of this.bricks) {
          if (brick.alive && brick.y + BRICK_H >= PADDLE_Y - 20) {
            this.onGameOver();
            return;
          }
        }
      }
    }

    // Check level complete (campaign)
    if (this.mode === 'campaign') {
      const breakable = this.bricks.filter(b => b.alive && b.type !== 3);
      if (breakable.length === 0) {
        this.onLevelComplete();
        return;
      }
    }

    // Brick shake decay
    for (const brick of this.bricks) {
      if (brick.shake > 0) brick.shake *= 0.85;
    }

    this.updateHUD();
  }

  // ── Brick hit ───────────────────────────────────────────────────
  private hitBrick(brick: Brick, ball?: Ball): void {
    if (brick.type === 3) {
      brick.shake = 4;
      SFX.brickHit();
      return;
    }
    brick.hp--;
    if (brick.hp <= 0) {
      brick.alive = false;
      this.combo++;
      this.comboTimer = 2;
      const pts = (10 + brick.row * 2) * Math.max(1, this.combo);
      this.score += pts;
      SFX.brickBreak();
      this.spawnParticles(brick.x + BRICK_W / 2, brick.y + BRICK_H / 2, brick.color, 8);
      this.shakeTimer = 0.1;
      this.shakeIntensity = 3;

      // Explosive chain
      if (brick.type === 4) {
        SFX.brickExplode();
        this.shakeIntensity = 6;
        this.flashTimer = 0.15;
        this.flashColor = EXPLOSIVE_COLOR;
        this.spawnParticles(brick.x + BRICK_W / 2, brick.y + BRICK_H / 2, EXPLOSIVE_COLOR, 16);
        for (const other of this.bricks) {
          if (!other.alive || other === brick) continue;
          const dx = (other.x + BRICK_W / 2) - (brick.x + BRICK_W / 2);
          const dy = (other.y + BRICK_H / 2) - (brick.y + BRICK_H / 2);
          if (Math.abs(dx) <= BRICK_W + BRICK_PAD + 2 && Math.abs(dy) <= BRICK_H + BRICK_PAD + 2) {
            this.hitBrick(other);
          }
        }
      }

      // Power-up drop
      if (brick.type === 5 || Math.random() < DIFF[this.diff].powerUpChance) {
        this.spawnPowerUp(brick.x + BRICK_W / 2, brick.y + BRICK_H / 2);
      }
    } else {
      brick.shake = 4;
      SFX.brickHit();
    }
  }

  // ── Power-ups ───────────────────────────────────────────────────
  private spawnPowerUp(x: number, y: number): void {
    const kind = PU_KINDS[randInt(0, PU_KINDS.length - 1)];
    this.powerUps.push({ x, y, kind, vy: POWERUP_FALL });
  }

  private activatePowerUp(kind: PowerUpKind): void {
    SFX.bbPowerUp();
    this.powerUpCount++;
    checkAchievement('bb_powerup20', this.powerUpCount >= 20);

    switch (kind) {
      case 'multi': {
        const existing = this.balls.filter(b => !b.stuck);
        if (existing.length === 0) break;
        const src = existing[0];
        for (let i = 0; i < 2; i++) {
          const angle = rand(-Math.PI * 0.8, -Math.PI * 0.2);
          const sp = this.getBallSpeed();
          this.balls.push({
            x: src.x, y: src.y,
            vx: Math.cos(angle) * sp, vy: Math.sin(angle) * sp,
            fire: src.fire, stuck: false, trail: [],
          });
        }
        this.showMsg('MULTI-BALL!', 800);
        break;
      }
      case 'wide':
        this.wideTimer = 12;
        this.showMsg('WIDE PADDLE!', 800);
        break;
      case 'laser':
        this.laserTimer = 8;
        this.showMsg('LASER!', 800);
        break;
      case 'slow':
        this.slowTimer = 10;
        this.showMsg('SLOW BALL!', 800);
        break;
      case 'fire':
        this.fireTimer = 8;
        for (const b of this.balls) b.fire = true;
        this.showMsg('FIRE BALL!', 800);
        break;
      case 'life':
        this.lives++;
        this.showMsg('EXTRA LIFE!', 800);
        break;
    }
  }

  // ── Particles ───────────────────────────────────────────────────
  private spawnParticles(x: number, y: number, color: string, count: number): void {
    for (let i = 0; i < count; i++) {
      this.particles.push({
        x, y,
        vx: rand(-150, 150), vy: rand(-200, 50),
        life: rand(0.3, 0.8), maxLife: 0.8,
        color, size: rand(2, 5),
      });
    }
  }

  // ── Collision helpers ───────────────────────────────────────────
  private circleRect(cx: number, cy: number, cr: number, rx: number, ry: number, rw: number, rh: number): boolean {
    const nx = clamp(cx, rx, rx + rw);
    const ny = clamp(cy, ry, ry + rh);
    const dx = cx - nx, dy = cy - ny;
    return dx * dx + dy * dy <= cr * cr;
  }

  private rectRect(ax: number, ay: number, aw: number, ah: number, bx: number, by: number, bw: number, bh: number): boolean {
    return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
  }

  // ── Render ──────────────────────────────────────────────────────
  private render(): void {
    const c = this.ctx;
    const shakeX = this.shakeTimer > 0 ? rand(-this.shakeIntensity, this.shakeIntensity) : 0;
    const shakeY = this.shakeTimer > 0 ? rand(-this.shakeIntensity, this.shakeIntensity) : 0;

    c.save();
    c.translate(shakeX, shakeY);

    // Background
    c.fillStyle = '#0a0a18';
    c.fillRect(-10, -10, GW + 20, GH + 20);

    // Stars
    for (const s of this.bgStars) {
      c.fillStyle = `rgba(255,255,255,${s.b * (0.5 + 0.5 * Math.sin(performance.now() / 1000 + s.x))})`;
      c.fillRect(s.x, s.y, s.s, s.s);
    }

    // Grid lines (subtle)
    c.strokeStyle = 'rgba(255,255,255,0.02)';
    c.lineWidth = 1;
    for (let x = 0; x < GW; x += 40) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, GH); c.stroke(); }
    for (let y = 0; y < GH; y += 40) { c.beginPath(); c.moveTo(0, y); c.lineTo(GW, y); c.stroke(); }

    // When on menu, just draw the background — skip all game elements
    if (this.scene === 'menu') {
      // CRT scanlines
      c.fillStyle = 'rgba(0,0,0,0.08)';
      for (let y = 0; y < GH; y += 3) c.fillRect(0, y, GW, 1);
      c.restore();
      return;
    }

    // Flash effect
    if (this.flashTimer > 0) {
      c.fillStyle = hexToRgba(this.flashColor, this.flashTimer * 2);
      c.fillRect(0, 0, GW, GH);
    }

    // Bricks
    for (const brick of this.bricks) {
      if (!brick.alive) continue;
      const sx = brick.shake > 0.5 ? rand(-brick.shake, brick.shake) : 0;
      const sy = brick.shake > 0.5 ? rand(-brick.shake, brick.shake) : 0;
      const bx = brick.x + sx;
      const by = brick.y + sy;

      // Brick body
      c.fillStyle = brick.color;
      c.fillRect(bx, by, BRICK_W, BRICK_H);

      // Bevel highlight (top-left)
      c.fillStyle = 'rgba(255,255,255,0.25)';
      c.fillRect(bx, by, BRICK_W, 2);
      c.fillRect(bx, by, 2, BRICK_H);

      // Bevel shadow (bottom-right)
      c.fillStyle = 'rgba(0,0,0,0.25)';
      c.fillRect(bx, by + BRICK_H - 2, BRICK_W, 2);
      c.fillRect(bx + BRICK_W - 2, by, 2, BRICK_H);

      // Tough brick crack
      if (brick.type === 2 && brick.hp === 1) {
        c.strokeStyle = 'rgba(0,0,0,0.5)';
        c.lineWidth = 1.5;
        c.beginPath();
        c.moveTo(bx + BRICK_W * 0.3, by);
        c.lineTo(bx + BRICK_W * 0.5, by + BRICK_H * 0.6);
        c.lineTo(bx + BRICK_W * 0.7, by + BRICK_H);
        c.stroke();
      }

      // Indestructible bolts
      if (brick.type === 3) {
        c.fillStyle = 'rgba(255,255,255,0.3)';
        c.beginPath(); c.arc(bx + 5, by + BRICK_H / 2, 2, 0, Math.PI * 2); c.fill();
        c.beginPath(); c.arc(bx + BRICK_W - 5, by + BRICK_H / 2, 2, 0, Math.PI * 2); c.fill();
      }

      // Gold shimmer
      if (brick.type === 5) {
        const shimmer = 0.3 + 0.2 * Math.sin(performance.now() / 200 + brick.col);
        c.fillStyle = `rgba(255,255,255,${shimmer})`;
        c.fillRect(bx + 4, by + 2, BRICK_W - 8, 2);
      }

      // Explosive pulse
      if (brick.type === 4) {
        const pulse = 0.1 + 0.1 * Math.sin(performance.now() / 300 + brick.col);
        c.fillStyle = `rgba(255,107,53,${pulse})`;
        c.fillRect(bx - 2, by - 2, BRICK_W + 4, BRICK_H + 4);
      }
    }

    // Power-ups
    for (const pu of this.powerUps) {
      const meta = PU_META[pu.kind];
      c.fillStyle = meta.color;
      const px = pu.x - POWERUP_W / 2, py = pu.y - POWERUP_H / 2;
      c.beginPath();
      c.roundRect(px, py, POWERUP_W, POWERUP_H, 4);
      c.fill();
      c.fillStyle = '#fff';
      c.font = 'bold 10px "Courier New"';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(meta.label, pu.x, pu.y);
    }

    // Lasers
    c.fillStyle = '#ef4444';
    c.shadowColor = '#ef4444';
    c.shadowBlur = 8;
    for (const l of this.lasers) {
      c.fillRect(l.x - LASER_W / 2, l.y - LASER_H, LASER_W, LASER_H);
    }
    c.shadowBlur = 0;

    // Particles
    for (const p of this.particles) {
      const alpha = p.life / p.maxLife;
      c.fillStyle = hexToRgba(p.color, alpha);
      c.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }

    // Paddle
    const pw = this.wideTimer > 0 ? this.paddleW * 1.5 : this.paddleW;
    const pl = this.paddleX - pw / 2;

    // Paddle glow
    c.shadowColor = this.laserTimer > 0 ? '#ef4444' : (this.wideTimer > 0 ? '#22c55e' : 'rgba(255,255,255,0.5)');
    c.shadowBlur = 12;
    c.fillStyle = '#e2e8f0';
    c.beginPath();
    c.roundRect(pl, PADDLE_Y, pw, PADDLE_H, 6);
    c.fill();
    c.shadowBlur = 0;

    // Paddle highlight
    c.fillStyle = 'rgba(255,255,255,0.3)';
    c.fillRect(pl + 4, PADDLE_Y + 2, pw - 8, 3);

    // Balls
    for (const b of this.balls) {
      // Trail
      for (const t of b.trail) {
        c.fillStyle = `rgba(255,255,255,${t.a * 0.3})`;
        c.beginPath();
        c.arc(t.x, t.y, BALL_R * t.a, 0, Math.PI * 2);
        c.fill();
      }

      // Fire effect
      if (b.fire && this.fireTimer > 0) {
        const fg = c.createRadialGradient(b.x, b.y, 0, b.x, b.y, BALL_R * 4);
        fg.addColorStop(0, 'rgba(255,100,0,0.4)');
        fg.addColorStop(1, 'rgba(255,0,0,0)');
        c.fillStyle = fg;
        c.beginPath();
        c.arc(b.x, b.y, BALL_R * 4, 0, Math.PI * 2);
        c.fill();
      }

      // Ball glow
      const bg = c.createRadialGradient(b.x, b.y, 0, b.x, b.y, BALL_R * 2.5);
      bg.addColorStop(0, 'rgba(255,255,255,0.3)');
      bg.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = bg;
      c.beginPath();
      c.arc(b.x, b.y, BALL_R * 2.5, 0, Math.PI * 2);
      c.fill();

      // Ball
      c.fillStyle = b.fire && this.fireTimer > 0 ? '#ff6600' : '#fff';
      c.beginPath();
      c.arc(b.x, b.y, BALL_R, 0, Math.PI * 2);
      c.fill();
    }

    // Active power-up indicators at bottom
    const indicators: { label: string; color: string; timer: number }[] = [];
    if (this.wideTimer > 0) indicators.push({ label: 'WIDE', color: '#22c55e', timer: this.wideTimer });
    if (this.laserTimer > 0) indicators.push({ label: 'LASER', color: '#ef4444', timer: this.laserTimer });
    if (this.slowTimer > 0) indicators.push({ label: 'SLOW', color: '#a855f7', timer: this.slowTimer });
    if (this.fireTimer > 0) indicators.push({ label: 'FIRE', color: '#f97316', timer: this.fireTimer });
    if (indicators.length > 0) {
      const iw = 60, ih = 16, gap = 6;
      const totalW = indicators.length * iw + (indicators.length - 1) * gap;
      let ix = (GW - totalW) / 2;
      const iy = GH - 14;
      c.font = 'bold 9px "Courier New"';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      for (const ind of indicators) {
        c.fillStyle = hexToRgba(ind.color, 0.3);
        c.beginPath(); c.roundRect(ix, iy, iw, ih, 4); c.fill();
        c.fillStyle = ind.color;
        c.fillText(`${ind.label} ${ind.timer.toFixed(1)}s`, ix + iw / 2, iy + ih / 2);
        ix += iw + gap;
      }
    }

    // CRT scanlines
    c.fillStyle = 'rgba(0,0,0,0.08)';
    for (let y = 0; y < GH; y += 3) {
      c.fillRect(0, y, GW, 1);
    }

    // Vignette
    const vig = c.createRadialGradient(GW / 2, GH / 2, GW * 0.35, GW / 2, GH / 2, GW * 0.9);
    vig.addColorStop(0, 'transparent');
    vig.addColorStop(1, 'rgba(0,0,0,0.35)');
    c.fillStyle = vig;
    c.fillRect(0, 0, GW, GH);

    c.restore();
  }
}

// ── Bootstrap ──────────────────────────────────────────────────────
new BrickBreakerGame();
