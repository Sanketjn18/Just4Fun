// Game Hub — dark theme, professional arcade UI
import * as THREE from 'three';
import { SceneManager } from '@shared/scene-manager';
import { GameEngine } from '@shared/engine';
import { Music } from '@shared/music';
import { Storage } from '@shared/storage';
import { settings } from '@shared/settings';
import { createSettingsUI, showAchievementToast } from '@shared/settings-ui';
import { onAchievementUnlocked, ACHIEVEMENTS, getAchievementProgress } from '@shared/unlockables';
import { FadeTransition } from '@shared/transitions';

interface GameCard {
  id: string;
  title: string;
  subtitle: string;
  url: string;
  color: string;
  icon: string;
  thumbSVG: string;
  genre: string;
  description: string;
  controls: string;
}

interface ComingSoonCard {
  title: string;
  color: string;
  icon: string;
}

const THUMB_NEON_DRIFT = `<svg viewBox="0 0 320 200" xmlns="http://www.w3.org/2000/svg">
  <rect x="0" y="132" width="320" height="68" fill="rgba(0,0,0,0.2)"/>
  <line x1="0" y1="166" x2="320" y2="166" stroke="rgba(255,255,255,0.08)" stroke-width="1.5" stroke-dasharray="16 12"/>
  <rect x="25" y="147" width="115" height="3" rx="1.5" fill="rgba(129,140,248,0.5)"/>
  <rect x="45" y="153" width="95" height="2" rx="1" fill="rgba(99,102,241,0.3)"/>
  <rect x="60" y="158" width="75" height="1.5" rx="0.75" fill="rgba(165,180,252,0.2)"/>
  <ellipse cx="190" cy="155" rx="55" ry="12" fill="#818cf8" opacity="0.3"/>
  <ellipse cx="190" cy="155" rx="28" ry="5" fill="#c7d2fe" opacity="0.2"/>
  <path d="M155,146 L163,121 L208,117 L224,124 L230,146Z" fill="rgba(255,255,255,0.88)"/>
  <rect x="148" y="146" width="88" height="14" rx="4" fill="rgba(255,255,255,0.92)"/>
  <path d="M167,144 L171,126 L205,123 L217,129 L220,144Z" fill="rgba(99,102,241,0.4)"/>
  <circle cx="165" cy="162" r="10" fill="rgba(0,0,0,0.5)"/><circle cx="165" cy="162" r="6" fill="#312e81"/><circle cx="165" cy="162" r="2" fill="rgba(129,140,248,0.35)"/>
  <circle cx="220" cy="162" r="10" fill="rgba(0,0,0,0.5)"/><circle cx="220" cy="162" r="6" fill="#312e81"/><circle cx="220" cy="162" r="2" fill="rgba(129,140,248,0.35)"/>
  <circle cx="232" cy="149" r="3" fill="rgba(253,230,138,0.8)"/><ellipse cx="242" cy="149" rx="18" ry="6" fill="rgba(251,191,36,0.1)"/>
</svg>`;

const THUMB_STACK_TOWER = `<svg viewBox="0 0 320 200" xmlns="http://www.w3.org/2000/svg">
  <rect x="108" y="155" width="104" height="16" rx="3" fill="rgba(251,191,36,0.9)"/>
  <rect x="112" y="138" width="96" height="16" rx="3" fill="rgba(245,158,11,0.85)"/>
  <rect x="116" y="121" width="88" height="16" rx="3" fill="rgba(217,119,6,0.8)"/>
  <rect x="120" y="104" width="80" height="16" rx="3" fill="rgba(180,83,9,0.75)"/>
  <rect x="124" y="87" width="72" height="16" rx="3" fill="rgba(146,64,14,0.7)"/>
  <rect x="95" y="70" width="68" height="16" rx="3" fill="rgba(251,191,36,0.95)" opacity="0.9">
    <animateTransform attributeName="transform" type="translate" values="0,0;62,0;0,0" dur="3s" repeatCount="indefinite"/>
  </rect>
  <line x1="160" y1="50" x2="160" y2="172" stroke="rgba(255,255,255,0.06)" stroke-width="1" stroke-dasharray="4 4"/>
  <text x="160" y="192" text-anchor="middle" fill="rgba(255,255,255,0.15)" font-size="10" font-family="Inter,sans-serif" font-weight="700">PERFECT</text>
</svg>`;

const THUMB_DUNE_BUGGY = `<svg viewBox="0 0 320 200" xmlns="http://www.w3.org/2000/svg">
  <circle cx="280" cy="40" r="22" fill="rgba(255,200,50,0.2)"/><circle cx="280" cy="40" r="14" fill="rgba(255,220,100,0.25)"/>
  <path d="M0,160 Q40,140 80,148 Q120,130 160,138 Q200,120 240,132 Q280,118 320,128 L320,200 L0,200Z" fill="rgba(0,0,0,0.2)"/>
  <path d="M0,168 Q50,152 100,158 Q150,142 200,150 Q250,135 320,145 L320,200 L0,200Z" fill="rgba(0,0,0,0.15)"/>
  <ellipse cx="122" cy="148" rx="18" ry="6" fill="rgba(210,160,60,0.25)"/>
  <ellipse cx="108" cy="146" rx="12" ry="4" fill="rgba(210,160,60,0.18)"/>
  <rect x="148" y="126" width="42" height="18" rx="4" fill="rgba(255,255,255,0.85)"/>
  <rect x="144" y="132" width="50" height="14" rx="3" fill="rgba(255,255,255,0.9)"/>
  <rect x="155" y="124" width="22" height="10" rx="2" fill="rgba(230,126,34,0.4)"/>
  <circle cx="152" cy="150" r="11" fill="rgba(0,0,0,0.5)"/><circle cx="152" cy="150" r="7" fill="rgba(100,60,20,0.8)"/><circle cx="152" cy="150" r="3" fill="rgba(180,120,40,0.4)"/>
  <circle cx="188" cy="150" r="11" fill="rgba(0,0,0,0.5)"/><circle cx="188" cy="150" r="7" fill="rgba(100,60,20,0.8)"/><circle cx="188" cy="150" r="3" fill="rgba(180,120,40,0.4)"/>
  <circle cx="258" cy="148" r="4" fill="rgba(255,215,0,0.6)"/><circle cx="275" cy="138" r="4" fill="rgba(255,215,0,0.5)"/><circle cx="240" cy="136" r="4" fill="rgba(255,215,0,0.4)"/>
</svg>`;

const THUMB_BRICK_BREAKER = `<svg viewBox="0 0 320 200" xmlns="http://www.w3.org/2000/svg">
  <g>
    <rect x="18" y="22" width="27" height="11" rx="2" fill="#ef4444"/><rect x="48" y="22" width="27" height="11" rx="2" fill="#ef4444"/><rect x="78" y="22" width="27" height="11" rx="2" fill="#ef4444"/><rect x="108" y="22" width="27" height="11" rx="2" fill="#ef4444"/><rect x="138" y="22" width="27" height="11" rx="2" fill="#ef4444"/><rect x="168" y="22" width="27" height="11" rx="2" fill="#ef4444"/><rect x="198" y="22" width="27" height="11" rx="2" fill="#ef4444"/><rect x="228" y="22" width="27" height="11" rx="2" fill="#ef4444"/><rect x="258" y="22" width="27" height="11" rx="2" fill="#ef4444"/><rect x="288" y="22" width="27" height="11" rx="2" fill="#ef4444"/>
    <rect x="18" y="36" width="27" height="11" rx="2" fill="#f97316"/><rect x="48" y="36" width="27" height="11" rx="2" fill="#f97316"/><rect x="78" y="36" width="27" height="11" rx="2" fill="#f97316"/><rect x="108" y="36" width="27" height="11" rx="2" fill="#f97316"/><rect x="138" y="36" width="27" height="11" rx="2" fill="#f97316"/><rect x="168" y="36" width="27" height="11" rx="2" fill="#f97316"/><rect x="198" y="36" width="27" height="11" rx="2" fill="#f97316"/><rect x="228" y="36" width="27" height="11" rx="2" fill="#f97316"/><rect x="288" y="36" width="27" height="11" rx="2" fill="#f97316"/>
    <rect x="18" y="50" width="27" height="11" rx="2" fill="#eab308"/><rect x="48" y="50" width="27" height="11" rx="2" fill="#eab308"/><rect x="78" y="50" width="27" height="11" rx="2" fill="#eab308"/><rect x="138" y="50" width="27" height="11" rx="2" fill="#eab308"/><rect x="198" y="50" width="27" height="11" rx="2" fill="#eab308"/><rect x="228" y="50" width="27" height="11" rx="2" fill="#eab308"/><rect x="288" y="50" width="27" height="11" rx="2" fill="#eab308"/>
    <rect x="18" y="64" width="27" height="11" rx="2" fill="#22c55e"/><rect x="48" y="64" width="27" height="11" rx="2" fill="#22c55e"/><rect x="108" y="64" width="27" height="11" rx="2" fill="#22c55e"/><rect x="198" y="64" width="27" height="11" rx="2" fill="#22c55e"/><rect x="258" y="64" width="27" height="11" rx="2" fill="#22c55e"/><rect x="288" y="64" width="27" height="11" rx="2" fill="#22c55e"/>
    <rect x="18" y="78" width="27" height="11" rx="2" fill="#3b82f6"/><rect x="78" y="78" width="27" height="11" rx="2" fill="#3b82f6"/><rect x="168" y="78" width="27" height="11" rx="2" fill="#3b82f6"/><rect x="258" y="78" width="27" height="11" rx="2" fill="#3b82f6"/>
  </g>
  <circle cx="190" cy="110" r="8" fill="rgba(255,255,255,0.15)"/><circle cx="190" cy="110" r="5" fill="#fff"/>
  <circle cx="186" cy="118" r="3" fill="rgba(255,255,255,0.25)"/><circle cx="183" cy="125" r="2" fill="rgba(255,255,255,0.12)"/>
  <rect x="128" y="170" width="64" height="10" rx="4" fill="rgba(255,255,255,0.92)"/>
  <rect x="112" y="48" width="3" height="3" fill="rgba(234,179,8,0.7)" transform="rotate(25,113,49)"/>
  <rect x="120" y="44" width="2" height="2" fill="rgba(234,179,8,0.5)" transform="rotate(40,121,45)"/>
</svg>`;

const GAMES: GameCard[] = [
  {
    id: 'neon-drift', title: 'Neon Drift', subtitle: 'Infinite Runner',
    url: './games/neon-drift.html', color: '#6366f1', icon: '🏍️',
    thumbSVG: THUMB_NEON_DRIFT,
    genre: 'Arcade',
    description: 'Race through a neon cyberpunk city. Dodge traffic, collect power-ups.',
    controls: '← → or A/D — Change lanes',
  },
  {
    id: 'stack-tower', title: 'Stack Tower', subtitle: 'Precision Stacker',
    url: './games/stack-tower.html', color: '#f59e0b', icon: '🏗️',
    thumbSVG: THUMB_STACK_TOWER,
    genre: 'Precision',
    description: 'Drop sliding blocks to build the tallest tower. Timing is everything.',
    controls: 'Click / Tap / Space — Drop block',
  },
  {
    id: 'dune-buggy', title: 'Dune Buggy', subtitle: 'Hill Climb Racing',
    url: './games/dune-buggy.html', color: '#e67e22', icon: '🏎️',
    thumbSVG: THUMB_DUNE_BUGGY,
    genre: 'Racing',
    description: 'Race over hills, collect coins, do flips. Don\'t run out of fuel!',
    controls: '← → or A/D — Drive, ↑↓ or W/S — Lean',
  },
  {
    id: 'brick-breaker', title: 'Brick Breaker', subtitle: 'Classic Arcade',
    url: './games/brick-breaker.html', color: '#ef4444', icon: '🧱',
    thumbSVG: THUMB_BRICK_BREAKER,
    genre: 'Arcade',
    description: 'Smash bricks, grab power-ups, conquer 25 levels. A retro arcade classic!',
    controls: '← → or Mouse — Move paddle, Space — Launch',
  },
  {
    id: 'memory-grid', title: 'Memory Grid', subtitle: 'Pattern Recall',
    url: './games/memory-grid.html', color: '#06b6d4', icon: '🧠',
    thumbSVG: `<svg viewBox="0 0 320 200" xmlns="http://www.w3.org/2000/svg"><g>${
      [[0,1],[0,3],[1,2],[2,1],[2,4],[3,3],[4,0],[4,2]].map(([r,c])=>`<rect x="${58+c*44}" y="${18+r*36}" width="38" height="30" rx="4" fill="#06b6d4" opacity="0.9"/>`).join('')
    }${Array.from({length:25},(_,i)=>{const r=Math.floor(i/5),c=i%5;const lit=[[0,1],[0,3],[1,2],[2,1],[2,4],[3,3],[4,0],[4,2]].some(([lr,lc])=>lr===r&&lc===c);return lit?'':`<rect x="${58+c*44}" y="${18+r*36}" width="38" height="30" rx="4" fill="#1e1e2e" opacity="0.7"/>`;}).join('')}</g></svg>`,
    genre: 'Puzzle',
    description: 'Memorize the pattern, recall it perfectly. How far can you go?',
    controls: 'Click / Tap — Select tiles',
  },
  {
    id: 'car-escape', title: 'Car Escape', subtitle: 'Parking Puzzle',
    url: './games/car-escape.html', color: '#f59e0b', icon: '🚗',
    thumbSVG: `<svg viewBox="0 0 320 200" xmlns="http://www.w3.org/2000/svg"><rect width="320" height="200" fill="#2a2a4a"/><rect x="20" y="10" width="280" height="30" rx="4" fill="#555" opacity="0.5"/><rect x="80" y="16" width="24" height="18" rx="2" fill="#f59e0b"/><rect x="120" y="16" width="24" height="18" rx="2" fill="#f59e0b" opacity="0.5"/><rect x="160" y="16" width="24" height="18" rx="2" fill="#f59e0b" opacity="0.3"/><line x1="20" y1="45" x2="300" y2="45" stroke="#fff" stroke-width="2" stroke-dasharray="8,6" opacity="0.3"/><rect x="40" y="60" width="28" height="40" rx="3" fill="#ef4444"/><rect x="80" y="55" width="28" height="40" rx="3" fill="#3b82f6"/><rect x="120" y="65" width="28" height="40" rx="3" fill="#22c55e"/><rect x="160" y="55" width="28" height="40" rx="3" fill="#a855f7"/><rect x="200" y="62" width="28" height="40" rx="3" fill="#f59e0b"/><rect x="240" y="58" width="28" height="40" rx="3" fill="#ec4899"/><rect x="60" y="115" width="28" height="40" rx="3" fill="#06b6d4"/><rect x="100" y="110" width="28" height="40" rx="3" fill="#ef4444"/><rect x="140" y="118" width="28" height="40" rx="3" fill="#3b82f6"/><rect x="180" y="112" width="28" height="40" rx="3" fill="#22c55e"/><rect x="220" y="120" width="28" height="40" rx="3" fill="#a855f7"/><text x="160" y="185" text-anchor="middle" fill="#fff" font-size="10" opacity="0.5">TAP TO ESCAPE</text></svg>`,
    genre: 'Puzzle',
    description: 'Unblock the parking lot! Tap cars to drive them out in the right order.',
    controls: 'Click / Tap — Select car to drive out',
  },
];

const COMING_SOON: ComingSoonCard[] = [
  { title: 'Paper Toss', color: '#10b981', icon: '📄' },
  { title: 'Flappy Clone', color: '#8b5cf6', icon: '🐦' },
];

const GENRES = ['All', ...Array.from(new Set(GAMES.map(g => g.genre)))];

class HubScene {
  private sm: SceneManager;
  private engine: GameEngine;
  private blobs: THREE.Mesh[] = [];
  private fade: FadeTransition;
  private time = 0;
  private activeGenre = 'All';

  constructor() {
    this.sm = new SceneManager({ fov: 50, far: 200, antialias: true });
    this.engine = new GameEngine();
    this.fade = new FadeTransition(0.4);

    this.sm.renderer.toneMapping = THREE.NoToneMapping;

    this.setupScene();
    this.buildHTML();

    this.sm.camera.position.set(0, 0, 20);
    this.sm.camera.lookAt(0, 0, 0);

    this.engine.onUpdate((dt) => this.update(dt));
    this.engine.onRender(() => this.sm.render());
    this.engine.start();

    onAchievementUnlocked((ach) => showAchievementToast(ach.title, ach.description, ach.icon));
  }

  private setupScene(): void {
    this.sm.scene.background = new THREE.Color(0x0f1923);

    this.sm.scene.add(new THREE.AmbientLight(0xffffff, 0.6));

    const blobConfigs = [
      { color: 0x1a2a4a, pos: [-6, 4, -5], size: 5 },
      { color: 0x2a1a3a, pos: [7, -3, -8], size: 5.5 },
      { color: 0x1a3a3a, pos: [-3, -5, -3], size: 4 },
      { color: 0x3a2a1a, pos: [5, 5, -6], size: 3.5 },
      { color: 0x2a2a4a, pos: [0, 0, -10], size: 6.5 },
    ];

    blobConfigs.forEach(({ color, pos, size }) => {
      const geo = new THREE.SphereGeometry(size, 32, 24);
      const mat = new THREE.MeshStandardMaterial({
        color, transparent: true, opacity: 0.3,
        roughness: 1, metalness: 0, depthWrite: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(pos[0], pos[1], pos[2]);
      this.sm.scene.add(mesh);
      this.blobs.push(mesh);
    });
  }

  private buildHTML(): void {
    const settingsCtrl = createSettingsUI(undefined, { gearButton: false, sections: ['audio', 'personalization', 'accessibility'] });

    const hub = document.createElement('div');
    hub.id = 'hub-overlay';
    hub.innerHTML = this.getHubHTML();
    document.body.appendChild(hub);

    // Wire game card clicks
    GAMES.forEach((game) => {
      const card = document.getElementById(`card-${game.id}`);
      if (card) card.addEventListener('click', () => this.launchGame(game));
    });

    // Wire continue playing
    const continueCard = document.getElementById('continue-card');
    if (continueCard) {
      const gameId = continueCard.dataset['gameId'];
      const game = GAMES.find(g => g.id === gameId);
      if (game) continueCard.addEventListener('click', () => this.launchGame(game));
    }

    // Settings button
    const settingsBtn = document.getElementById('hub-settings-btn');
    if (settingsBtn) settingsBtn.addEventListener('click', () => settingsCtrl.toggle());

    // Genre filter pills
    document.querySelectorAll('.nav-pill').forEach(pill => {
      pill.addEventListener('click', () => {
        this.activeGenre = (pill as HTMLElement).dataset['genre'] || 'All';
        this.filterGames();
        document.querySelectorAll('.nav-pill').forEach(p => p.classList.remove('active'));
        pill.classList.add('active');
      });
    });

    // Scores
    GAMES.forEach((game) => {
      const el = document.getElementById(`score-${game.id}`);
      if (el) {
        const score = Storage.getHighScore(game.id);
        el.textContent = score > 0 ? score.toLocaleString() : '';
        if (score <= 0) el.style.display = 'none';
      }
    });

    // Player name sync
    settings.onChange((s) => {
      const nameEl = document.getElementById('hub-player-name');
      if (nameEl) nameEl.textContent = s.playerName;
    });

    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') settingsCtrl.close();
    });
  }

  private filterGames(): void {
    GAMES.forEach(g => {
      const card = document.getElementById(`card-${g.id}`);
      if (!card) return;
      const show = this.activeGenre === 'All' || g.genre === this.activeGenre;
      card.style.display = show ? '' : 'none';
    });
  }

  private getLastPlayed(): GameCard | null {
    let best: GameCard | null = null;
    let bestScore = 0;
    GAMES.forEach(g => {
      const score = Storage.getHighScore(g.id);
      if (score > bestScore) { bestScore = score; best = g; }
    });
    return best;
  }

  private getHubHTML(): string {
    const navPills = GENRES.map((g, i) =>
      `<button class="nav-pill${i === 0 ? ' active' : ''}" data-genre="${g}">${g}</button>`
    ).join('');

    const lastPlayed = this.getLastPlayed();
    const score = lastPlayed ? Storage.getHighScore(lastPlayed.id) : 0;

    const lastPlayedProgress = lastPlayed ? Storage.getProgress(lastPlayed.id) : null;
    const continueHTML = lastPlayed ? `
      <div id="continue-section">
        <div class="hero-banner" id="continue-card" data-game-id="${lastPlayed.id}">
          <div class="hero-bg">
            <div class="hero-bg-base" style="background:linear-gradient(160deg,${lastPlayed.color}dd 0%,${lastPlayed.color}88 35%,#0f1923 70%)"></div>
            <div class="hero-bg-radial" style="background:radial-gradient(ellipse at 75% 50%,${lastPlayed.color}30,transparent 65%)"></div>
            <div class="hero-bg-noise"></div>
            <div class="hero-bg-shine"></div>
          </div>
          <div class="hero-art">
            <div class="hero-art-svg" style="background:linear-gradient(135deg,${lastPlayed.color},${lastPlayed.color}99)">${lastPlayed.thumbSVG}</div>
            <div class="hero-art-fade"></div>
          </div>
          <div class="hero-content">
            <div class="hero-tag"><span class="hero-tag-dot"></span> Continue Playing</div>
            <div class="hero-title">${lastPlayed.title}</div>
            <div class="hero-subtitle">${lastPlayed.subtitle} · ${lastPlayed.genre}</div>
            <div class="hero-chips">
              <div class="hero-chip"><span class="hero-chip-icon">🏆</span>${score.toLocaleString()} best</div>
              <div class="hero-chip"><span class="hero-chip-icon">🎮</span>${lastPlayedProgress?.gamesPlayed || 0} plays</div>
              <div class="hero-chip hero-chip-ctrl">${lastPlayed.controls}</div>
            </div>
            <button class="hero-play-btn" style="--btn-color:${lastPlayed.color}">
              <svg class="hero-play-tri" viewBox="0 0 16 16" fill="none"><polygon points="3,1 14,8 3,15" fill="currentColor"/></svg>
              Play Now
            </button>
          </div>
        </div>
      </div>
    ` : '';

    const cardsHTML = GAMES.map((g, i) => `
      <div class="game-card" id="card-${g.id}" style="--card-color:${g.color};animation-delay:${0.15 + i * 0.06}s">
        <div class="card-thumb" style="background:linear-gradient(135deg,${g.color},${g.color}66)">
          <div class="card-thumb-svg">${g.thumbSVG}</div>
          <div class="card-score-badge" id="score-${g.id}"></div>
          <div class="card-genre-pill" style="background:${g.color}">${g.genre}</div>
        </div>
        <div class="card-body">
          <div class="card-title">${g.title}</div>
          <div class="card-desc">${g.description}</div>
        </div>
        <div class="card-play-overlay"><span>PLAY</span></div>
      </div>
    `).join('');

    const comingSoonHTML = COMING_SOON.map((cs, i) => `
      <div class="game-card coming-soon-card" style="--card-color:${cs.color};animation-delay:${0.15 + (GAMES.length + i) * 0.06}s">
        <div class="card-thumb coming-soon-thumb" style="background:linear-gradient(135deg,${cs.color}44,${cs.color}22)">
          <span class="coming-soon-icon">${cs.icon}</span>
          <div class="card-genre-pill coming-soon-pill">Coming Soon</div>
        </div>
        <div class="card-body">
          <div class="card-title">${cs.title}</div>
          <div class="card-desc">Stay tuned — this game is under development!</div>
        </div>
      </div>
    `).join('');

    const unlockedCount = Storage.getAchievements().length;
    const totalAchievements = ACHIEVEMENTS.length;
    const achPct = Math.round((unlockedCount / totalAchievements) * 100);

    const scorecardsHTML = `
      <div id="scorecards-section">
        <div class="section-header">
          <span class="section-title">Your Progress</span>
          <span class="section-label">${achPct}% complete</span>
        </div>
        <div class="scorecards-grid">
          ${GAMES.map(g => {
            const hs = Storage.getHighScore(g.id);
            const prog = Storage.getProgress(g.id);
            return `
            <div class="scorecard" style="--sc-color:${g.color}">
              <div class="scorecard-art" style="background:linear-gradient(135deg,${g.color},${g.color}88)">
                <div class="scorecard-art-svg">${g.thumbSVG}</div>
              </div>
              <div class="scorecard-body">
                <div class="scorecard-name">${g.title}</div>
                <div class="scorecard-row">
                  <div class="scorecard-metric">
                    <span class="scorecard-num">${hs > 0 ? hs.toLocaleString() : '—'}</span>
                    <span class="scorecard-lbl">High Score</span>
                  </div>
                  <div class="scorecard-metric">
                    <span class="scorecard-num">${prog.gamesPlayed}</span>
                    <span class="scorecard-lbl">Plays</span>
                  </div>
                </div>
              </div>
              <div class="scorecard-accent" style="background:${g.color}"></div>
            </div>`;
          }).join('')}
        </div>
      </div>
    `;

    const achievementsProgress = getAchievementProgress();
    const unlockedAchs = achievementsProgress.filter(a => a.unlockedAt);
    const lockedAchs = achievementsProgress.filter(a => !a.unlockedAt);
    const achievementsHTML = `
      <div id="achievements-section">
        <div class="section-header">
          <span class="section-title">Achievements</span>
          <span class="section-label">${unlockedCount} / ${totalAchievements} unlocked</span>
        </div>
        <div class="ach-progress-bar">
          <div class="ach-progress-fill" style="width:${achPct}%"></div>
        </div>
        <div class="ach-grid">
          ${unlockedAchs.map(a => `
            <div class="ach-badge ach-unlocked">
              <div class="ach-badge-icon">${a.icon}</div>
              <div class="ach-badge-title">${a.title}</div>
              <div class="ach-badge-desc">${a.description}</div>
            </div>
          `).join('')}
          ${lockedAchs.map(a => `
            <div class="ach-badge ach-locked">
              <div class="ach-badge-icon">🔒</div>
              <div class="ach-badge-title">${a.title}</div>
              <div class="ach-badge-desc">${a.description}</div>
            </div>
          `).join('')}
        </div>
      </div>
    `;

    return `
      <div id="hub-header">
        <div id="hub-logo">
          <span class="logo-just">JUST</span><span class="logo-4">4</span><span class="logo-fun">FUN</span>
        </div>
        <div id="hub-nav">${navPills}</div>
        <div id="hub-header-right">
          <div id="hub-player-badge">
            👤 <span id="hub-player-name">${settings.get('playerName')}</span>
          </div>
          <button id="hub-settings-btn">⚙️</button>
        </div>
      </div>
      <div id="hub-body">
        ${continueHTML}
        <div id="games-section">
          <div class="section-header">
            <span class="section-title">All Games</span>
            <span class="section-label">${GAMES.length + COMING_SOON.length} titles</span>
          </div>
          <div id="hub-grid">${cardsHTML}${comingSoonHTML}</div>
        </div>
        ${scorecardsHTML}
        ${achievementsHTML}
      </div>
      <div id="hub-footer">
        Made with ❤️ by Sanket · 2026
      </div>
    `;
  }

  private async launchGame(game: GameCard): Promise<void> {
    Music.stop();
    await this.fade.fadeOut();
    window.location.href = game.url;
  }

  private update(dt: number): void {
    this.time += dt;

    this.blobs.forEach((blob, i) => {
      const speed = 0.12 + i * 0.02;
      const phase = i * 1.3;
      blob.position.x += Math.sin(this.time * speed + phase) * 0.006;
      blob.position.y += Math.cos(this.time * speed * 0.8 + phase) * 0.005;

      const pulse = 1 + Math.sin(this.time * 0.4 + i * 0.9) * 0.03;
      blob.scale.setScalar(pulse);
    });

    this.sm.camera.position.x = Math.sin(this.time * 0.03) * 0.4;
    this.sm.camera.position.y = Math.cos(this.time * 0.025) * 0.3;
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new HubScene();
});
