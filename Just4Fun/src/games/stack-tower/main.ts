// Stack Tower — pastel 3D precision stacker
import * as THREE from 'three';
import { SceneManager } from '@shared/scene-manager';
import { GameEngine } from '@shared/engine';
import { PostProcessor } from '@shared/post-processing';
import { PhysicsWorld, CANNON } from '@shared/physics';
import { ParticleSystem } from '@shared/particles3d';
import { setupMinimalLighting } from '@shared/lighting';
import { Music } from '@shared/music';
import { SFX } from '@shared/audio';
import { Storage } from '@shared/storage';
import { settings } from '@shared/settings';
import { createSettingsUI, createHUD, showAchievementToast, createFPSCounter } from '@shared/settings-ui';
import { checkAchievement, onAchievementUnlocked } from '@shared/unlockables';
import { FadeTransition, CameraShake } from '@shared/transitions';
import { lerp, Easing, randomFloat } from '@shared/utils';

type GameState = 'menu' | 'playing' | 'gameover' | 'preview';

interface StackedBlock {
  mesh: THREE.Mesh;
  body: CANNON.Body;
  width: number;
  depth: number;
  color: number;
  isPerfect: boolean;
}

const BLOCK_H = 0.35;
const INIT_SIZE = 4;
const INIT_SPEED = 3;
const CAM_DIST = 16;
const MOVE_RANGE = 7;

// ─── Color scheme system ───
// Each game picks a random scheme: pastel, solid bold, warm earthy, cool ocean, candy, etc.

interface ColorScheme {
  name: string;
  getColor: (index: number) => number;
  sky: { top: number; bottom: number }[];
}

const COLOR_SCHEMES: ColorScheme[] = [
  {
    name: 'pastel',
    getColor(i) {
      const hues = [350, 20, 45, 160, 200, 260, 300, 330];
      const h = hues[i % hues.length];
      const c = new THREE.Color();
      c.setHSL(h / 360, 0.38 + (i % 3) * 0.06, 0.72 + (i % 4) * 0.02);
      return c.getHex();
    },
    sky: [
      { top: 0xc48080, bottom: 0xd4a898 },
      { top: 0x8098c4, bottom: 0xa4b8c8 },
      { top: 0xc4a880, bottom: 0xd4c0a4 },
    ],
  },
  {
    name: 'bold',
    getColor(i) {
      const colors = [0xe74c3c, 0x3498db, 0x2ecc71, 0xf39c12, 0x9b59b6, 0x1abc9c, 0xe67e22, 0xec407a];
      return colors[i % colors.length];
    },
    sky: [
      { top: 0x8a6060, bottom: 0xb0887a },
      { top: 0x606a8a, bottom: 0x7a88b0 },
      { top: 0x8a7a60, bottom: 0xb0a07a },
    ],
  },
  {
    name: 'warm',
    getColor(i) {
      const hues = [0, 15, 30, 40, 10, 25, 5, 35];
      const h = hues[i % hues.length];
      const c = new THREE.Color();
      c.setHSL(h / 360, 0.55 + (i % 3) * 0.1, 0.52 + (i % 4) * 0.06);
      return c.getHex();
    },
    sky: [
      { top: 0xb07060, bottom: 0xc89880 },
      { top: 0xb08860, bottom: 0xc8a880 },
      { top: 0xa07868, bottom: 0xb89888 },
    ],
  },
  {
    name: 'ocean',
    getColor(i) {
      const hues = [180, 195, 210, 170, 200, 220, 185, 160];
      const h = hues[i % hues.length];
      const c = new THREE.Color();
      c.setHSL(h / 360, 0.5 + (i % 3) * 0.1, 0.48 + (i % 5) * 0.06);
      return c.getHex();
    },
    sky: [
      { top: 0x607080, bottom: 0x809098 },
      { top: 0x506878, bottom: 0x708890 },
      { top: 0x607888, bottom: 0x7898a0 },
    ],
  },
  {
    name: 'candy',
    getColor(i) {
      const colors = [0xff6b9d, 0xc06cff, 0x6bc5ff, 0xffd66b, 0xff8a6b, 0x6bffb8, 0xff6be0, 0x6b9dff];
      return colors[i % colors.length];
    },
    sky: [
      { top: 0xa06880, bottom: 0xb88898 },
      { top: 0x8068a0, bottom: 0x9888b8 },
      { top: 0xa08068, bottom: 0xb89888 },
    ],
  },
  {
    name: 'earth',
    getColor(i) {
      const colors = [0x8b6f47, 0xa0785a, 0x6b8c5a, 0xb8956a, 0x7a9b6b, 0xc4a070, 0x5a7a4a, 0x9a7050];
      return colors[i % colors.length];
    },
    sky: [
      { top: 0x887060, bottom: 0xa89880 },
      { top: 0x708060, bottom: 0x90a080 },
      { top: 0x807868, bottom: 0xa09888 },
    ],
  },
  {
    name: 'sunset',
    getColor(i) {
      const hues = [350, 10, 25, 40, 280, 320, 5, 30];
      const h = hues[i % hues.length];
      const c = new THREE.Color();
      c.setHSL(h / 360, 0.6 + (i % 2) * 0.15, 0.5 + (i % 3) * 0.08);
      return c.getHex();
    },
    sky: [
      { top: 0xb06060, bottom: 0xc88870 },
      { top: 0xa05878, bottom: 0xb87888 },
      { top: 0xb07850, bottom: 0xc89870 },
    ],
  },
];

function pickRandomScheme(): ColorScheme {
  return COLOR_SCHEMES[Math.floor(Math.random() * COLOR_SCHEMES.length)];
}

function getSkyColors(
  scheme: ColorScheme, progress: number
): { top: THREE.Color; bottom: THREE.Color } {
  const pals = scheme.sky;
  const idx = Math.floor(progress) % pals.length;
  const next = (idx + 1) % pals.length;
  const t = progress - Math.floor(progress);
  return {
    top: new THREE.Color(pals[idx].top).lerp(new THREE.Color(pals[next].top), t),
    bottom: new THREE.Color(pals[idx].bottom).lerp(new THREE.Color(pals[next].bottom), t),
  };
}

class StackTowerGame {
  private sm: SceneManager;
  private engine: GameEngine;
  private post: PostProcessor;
  private physics: PhysicsWorld;
  private particles: ParticleSystem;
  private shake: CameraShake;
  private fade: FadeTransition;
  private hud: ReturnType<typeof createHUD>;
  private fpsCounter: ReturnType<typeof createFPSCounter>;

  private state: GameState = 'menu';
  private blocks: StackedBlock[] = [];
  private movingBlock: THREE.Mesh | null = null;
  private movingBlockColor = 0;
  private movingDir = 1;
  private movingAxis: 'x' | 'z' = 'x';
  private movingSpeed = INIT_SPEED;
  private currentWidth = INIT_SIZE;
  private currentDepth = INIT_SIZE;
  private colorIndex = 0;
  private score = 0;
  private perfectStreak = 0;
  private time = 0;
  private cameraTargetY = 6;
  private towerHeight = 0;

  private colorScheme: ColorScheme = pickRandomScheme();
  private skyMat!: THREE.ShaderMaterial;
  private groundMesh!: THREE.Mesh;
  private sparkles: THREE.Points[] = [];
  private previewTimer = 0;

  private menuEl!: HTMLElement;
  private gameOverEl!: HTMLElement;
  private scoreEl!: HTMLElement;
  private comboEl!: HTMLElement;

  constructor() {
    this.sm = new SceneManager({ fov: 45, far: 500, antialias: true });
    this.engine = new GameEngine();
    this.physics = new PhysicsWorld(-30);
    this.shake = new CameraShake();
    this.fade = new FadeTransition(0.4);
    this.fpsCounter = createFPSCounter();

    this.post = new PostProcessor(this.sm.renderer, this.sm.scene, this.sm.camera, {
      bloom: { strength: 0.25, radius: 0.4, threshold: 0.6 },
      vignette: true,
    });

    this.particles = new ParticleSystem(this.sm.scene, { count: 300, emissive: true });
    this.hud = createHUD('stack-tower');

    this.setupScene();
    this.createUI();
    this.showMenu();

    this.engine.onUpdate(dt => this.update(dt));
    this.engine.onRender(() => this.render());
    this.engine.start();

    onAchievementUnlocked(a => showAchievementToast(a.title, a.description, a.icon));
    const mood = settings.get('gameMusicMood')['stack-tower'] || 'default';
    try { Music.playMood(mood, 'stack-tower'); } catch { /* needs interaction */ }
  }

  // ═══════════════════ SCENE ═══════════════════

  private setupScene(): void {
    const s = this.sm.scene;

    // Sky gradient sphere
    this.skyMat = new THREE.ShaderMaterial({
      uniforms: {
        topColor: { value: new THREE.Color(this.colorScheme.sky[0].top) },
        bottomColor: { value: new THREE.Color(this.colorScheme.sky[0].bottom) },
      },
      vertexShader: `
        varying float vY;
        void main() {
          vY = (position.y + 250.0) / 500.0;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 topColor, bottomColor;
        varying float vY;
        void main() {
          gl_FragColor = vec4(mix(bottomColor, topColor, vY), 1.0);
        }
      `,
      side: THREE.BackSide,
    });
    s.add(new THREE.Mesh(new THREE.SphereGeometry(250, 32, 16), this.skyMat));

    // Ground platform
    const groundGeo = new THREE.CylinderGeometry(6, 7, 1.5, 32);
    const groundMat = new THREE.MeshStandardMaterial({
      color: 0x8a8a9a, roughness: 0.75, metalness: 0.05,
    });
    this.groundMesh = new THREE.Mesh(groundGeo, groundMat);
    this.groundMesh.position.y = -0.75;
    this.groundMesh.receiveShadow = true;
    s.add(this.groundMesh);

    this.physics.createPlane();

    // Lighting — soft and warm
    const ambient = new THREE.AmbientLight(0xffffff, 0.6);
    s.add(ambient);
    const sun = new THREE.DirectionalLight(0xfff5e0, 1.8);
    sun.position.set(10, 20, 8);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 60;
    sun.shadow.camera.left = -15;
    sun.shadow.camera.right = 15;
    sun.shadow.camera.top = 15;
    sun.shadow.camera.bottom = -15;
    s.add(sun);

    const fill = new THREE.DirectionalLight(0xc4d8ff, 0.5);
    fill.position.set(-8, 10, -5);
    s.add(fill);

    s.add(new THREE.HemisphereLight(0xffe8d6, 0x8899aa, 0.4));

    // Camera initial
    this.sm.camera.position.set(CAM_DIST * 0.7, 8, CAM_DIST * 0.7);
    this.sm.camera.lookAt(0, 3, 0);

    // Floating sparkles
    this.createSparkles();

    this.shake.setEnabled(settings.get('screenShake'));
    settings.onChange(s => this.shake.setEnabled(s.screenShake));

    this.sm.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.sm.renderer.toneMappingExposure = 1.1;
  }

  private createSparkles(): void {
    const count = 60;
    const positions = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = randomFloat(-30, 30);
      positions[i * 3 + 1] = randomFloat(2, 40);
      positions[i * 3 + 2] = randomFloat(-30, 30);
      sizes[i] = randomFloat(2, 6);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('size', new THREE.BufferAttribute(sizes, 1));

    const mat = new THREE.PointsMaterial({
      color: 0xffffff,
      size: 0.15,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.7,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const points = new THREE.Points(geo, mat);
    this.sm.scene.add(points);
    this.sparkles.push(points);
  }

  // ═══════════════════ UI ═══════════════════

  private createUI(): void {
    createSettingsUI('stack-tower', { sections: ['audio'] });

    // In-game score (large centered text like reference)
    this.scoreEl = document.createElement('div');
    this.scoreEl.id = 'stack-score';
    this.scoreEl.style.cssText = `
      position:fixed;top:60px;left:0;right:0;text-align:center;z-index:10;
      font-family:'Inter','Segoe UI',system-ui,sans-serif;
      font-size:72px;font-weight:900;color:white;
      text-shadow:0 2px 12px rgba(0,0,0,0.15);
      pointer-events:none;display:none;
      transition:transform 0.15s ease;
    `;
    this.scoreEl.textContent = '0';
    document.body.appendChild(this.scoreEl);

    // Combo/perfect indicator
    this.comboEl = document.createElement('div');
    this.comboEl.id = 'stack-combo';
    this.comboEl.style.cssText = `
      position:fixed;top:140px;left:0;right:0;text-align:center;z-index:10;
      font-family:'Inter','Segoe UI',system-ui,sans-serif;
      font-size:18px;font-weight:700;color:white;
      text-shadow:0 1px 6px rgba(0,0,0,0.15);
      pointer-events:none;opacity:0;
      transition:opacity 0.3s ease, transform 0.3s ease;
    `;
    document.body.appendChild(this.comboEl);

    // Menu overlay — minimal like reference
    this.menuEl = document.createElement('div');
    this.menuEl.id = 'stack-menu';
    this.menuEl.style.cssText = `
      position:fixed;inset:0;z-index:30;display:flex;flex-direction:column;
      align-items:center;justify-content:center;pointer-events:auto;
      font-family:'Inter','Segoe UI',system-ui,sans-serif;
      animation:stackIn 0.5s ease both;
    `;
    this.menuEl.innerHTML = `
      <style>
        @keyframes stackIn{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:translateY(0)}}
        @keyframes sparkle{0%,100%{opacity:0.3;transform:scale(0.8)}50%{opacity:1;transform:scale(1.2)}}
        .sparkle-star{position:absolute;color:white;font-size:12px;opacity:0.5;animation:sparkle 2s ease infinite;pointer-events:none}
      </style>
      <div style="position:relative;text-align:center">
        <span class="sparkle-star" style="top:-20px;left:-30px;animation-delay:0s">✦</span>
        <span class="sparkle-star" style="top:-10px;right:-20px;animation-delay:0.7s">✦</span>
        <span class="sparkle-star" style="top:10px;left:-50px;animation-delay:1.4s;font-size:8px">✦</span>
        <div style="font-size:46px;font-weight:900;color:white;text-shadow:0 2px 15px rgba(0,0,0,0.12);
          letter-spacing:2px;line-height:1.1">STACK<br>GAME</div>
      </div>
      <div style="margin-top:40px;font-size:16px;font-weight:600;color:rgba(255,255,255,0.8);
        text-shadow:0 1px 4px rgba(0,0,0,0.1);cursor:pointer" id="stack-tap">
        Tap to play
      </div>
      <div style="margin-top:16px;font-size:12px;color:rgba(255,255,255,0.45)">
        Best: <span id="stack-best">${Storage.getHighScore('stack-tower')}</span>
      </div>
      <button onclick="window.location.href='../index.html'" style="
        position:fixed;bottom:30px;left:50%;transform:translateX(-50%);
        padding:8px 24px;font-size:12px;background:rgba(255,255,255,0.15);
        border:1px solid rgba(255,255,255,0.2);color:rgba(255,255,255,0.6);font-weight:600;
        border-radius:20px;cursor:pointer;backdrop-filter:blur(10px);
        font-family:'Inter','Segoe UI',system-ui,sans-serif;transition:all 0.3s;
      ">← Back to Hub</button>
    `;
    document.body.appendChild(this.menuEl);

    // Game over overlay — transparent with tower visible behind
    this.gameOverEl = document.createElement('div');
    this.gameOverEl.id = 'stack-gameover';
    this.gameOverEl.style.cssText = `
      position:fixed;inset:0;z-index:30;display:none;flex-direction:column;
      align-items:center;justify-content:center;
      font-family:'Inter','Segoe UI',system-ui,sans-serif;
      animation:stackIn 0.5s ease both;
    `;
    document.body.appendChild(this.gameOverEl);

    // Controls
    const doTap = () => {
      if (this.state === 'menu') this.startGame();
      else if (this.state === 'playing') this.dropBlock();
    };

    window.addEventListener('keydown', e => {
      if ((e.key === ' ' || e.key === 'ArrowDown') && (this.state === 'playing' || this.state === 'menu')) {
        e.preventDefault();
        doTap();
      }
    });
    window.addEventListener('click', e => {
      const t = e.target as HTMLElement;
      if (t.tagName === 'BUTTON' || t.closest('button')) return;
      if (this.state === 'playing' || this.state === 'menu') doTap();
    });
    window.addEventListener('touchend', e => {
      const t = e.target as HTMLElement;
      if (t.tagName === 'BUTTON' || t.closest('button')) return;
      if (this.state === 'playing' || this.state === 'menu') {
        e.preventDefault();
        doTap();
      }
    }, { passive: false });
  }

  // ═══════════════════ GAME FLOW ═══════════════════

  private showMenu(): void {
    this.state = 'menu';
    this.menuEl.style.display = 'flex';
    this.gameOverEl.style.display = 'none';
    this.scoreEl.style.display = 'none';

    // Place a few demo blocks for the menu background
    this.clearTower();
    for (let i = 0; i < 5; i++) {
      this.placeStaticBlock(i, INIT_SIZE, INIT_SIZE, 0, 0, this.colorScheme.getColor(i));
    }
    this.cameraTargetY = 6;
  }

  private startGame(): void {
    this.state = 'playing';
    this.menuEl.style.display = 'none';
    this.gameOverEl.style.display = 'none';
    this.scoreEl.style.display = 'block';

    // Pick a fresh random color scheme for this run
    this.colorScheme = pickRandomScheme();
    const initSky = getSkyColors(this.colorScheme, 0);
    this.skyMat.uniforms['topColor'].value.copy(initSky.top);
    this.skyMat.uniforms['bottomColor'].value.copy(initSky.bottom);
    (this.groundMesh.material as THREE.MeshStandardMaterial).color.copy(initSky.bottom).multiplyScalar(0.55);

    this.score = 0;
    this.perfectStreak = 0;
    this.currentWidth = INIT_SIZE;
    this.currentDepth = INIT_SIZE;
    this.movingSpeed = INIT_SPEED;
    this.towerHeight = 0;
    this.colorIndex = 0;
    this.cameraTargetY = 6;

    this.clearTower();
    this.placeBaseBlock();
    this.spawnMovingBlock();

    this.scoreEl.textContent = '0';
    this.hud.setScore(0);
    this.hud.setLives(0);
    Storage.incrementGamesPlayed('stack-tower');
  }

  private clearTower(): void {
    this.blocks.forEach(b => {
      this.sm.scene.remove(b.mesh);
      this.physics.removeBody(b.body);
    });
    this.blocks = [];
    if (this.movingBlock) {
      this.sm.scene.remove(this.movingBlock);
      this.movingBlock = null;
    }
  }

  private placeStaticBlock(
    level: number, w: number, d: number, x: number, z: number, color: number
  ): void {
    const geo = new THREE.BoxGeometry(w, BLOCK_H, d);
    const mat = new THREE.MeshStandardMaterial({
      color, roughness: 0.45, metalness: 0.05,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.position.set(x, level * BLOCK_H + BLOCK_H / 2, z);
    this.sm.scene.add(mesh);

    const body = this.physics.createBox(
      new CANNON.Vec3(w / 2, BLOCK_H / 2, d / 2),
      new CANNON.Vec3(x, mesh.position.y, z),
      0
    );
    this.physics.addBody(body, mesh);
    this.blocks.push({ mesh, body, width: w, depth: d, color, isPerfect: false });
  }

  private placeBaseBlock(): void {
    const color = this.colorScheme.getColor(0);
    this.colorIndex = 1;
    this.placeStaticBlock(0, INIT_SIZE, INIT_SIZE, 0, 0, color);
  }

  private spawnMovingBlock(): void {
    const color = this.colorScheme.getColor(this.colorIndex);
    const geo = new THREE.BoxGeometry(this.currentWidth, BLOCK_H, this.currentDepth);
    const mat = new THREE.MeshStandardMaterial({
      color, roughness: 0.45, metalness: 0.05,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;

    const y = this.blocks.length * BLOCK_H + BLOCK_H / 2;
    this.movingAxis = this.blocks.length % 2 === 0 ? 'x' : 'z';
    mesh.position.set(
      this.movingAxis === 'x' ? MOVE_RANGE : (this.blocks.length > 0 ? this.blocks[this.blocks.length - 1].mesh.position.x : 0),
      y,
      this.movingAxis === 'z' ? MOVE_RANGE : (this.blocks.length > 0 ? this.blocks[this.blocks.length - 1].mesh.position.z : 0),
    );

    this.movingDir = 1;
    this.movingBlock = mesh;
    this.movingBlockColor = color;
    this.sm.scene.add(mesh);
  }

  // ═══════════════════ DROP ═══════════════════

  private dropBlock(): void {
    if (!this.movingBlock || this.state !== 'playing') return;

    const last = this.blocks[this.blocks.length - 1];
    const moving = this.movingBlock;
    const axis = this.movingAxis;
    const assignedColor = this.movingBlockColor;

    const lastPos = axis === 'x' ? last.mesh.position.x : last.mesh.position.z;
    const movPos = axis === 'x' ? moving.position.x : moving.position.z;

    const overlap = (axis === 'x' ? this.currentWidth : this.currentDepth) / 2 +
      (axis === 'x' ? last.width : last.depth) / 2 -
      Math.abs(movPos - lastPos);

    if (overlap <= 0) {
      // Miss — drop the block with physics and end
      this.addFallingBlock(moving);
      this.movingBlock = null;
      this.gameOver();
      return;
    }

    const isPerfect = overlap >= (axis === 'x' ? this.currentWidth : this.currentDepth) - 0.1;

    let newW = this.currentWidth;
    let newD = this.currentDepth;
    let newX = last.mesh.position.x;
    let newZ = last.mesh.position.z;

    if (isPerfect) {
      this.perfectStreak++;
      // Slight size recovery on streak
      if (this.perfectStreak > 2) {
        if (axis === 'x') newW = Math.min(INIT_SIZE, newW + 0.15);
        else newD = Math.min(INIT_SIZE, newD + 0.15);
      }
    } else {
      this.perfectStreak = 0;
      if (axis === 'x') {
        newW = overlap;
        newX = movPos > lastPos
          ? lastPos + last.width / 2 - overlap / 2
          : lastPos - last.width / 2 + overlap / 2;
      } else {
        newD = overlap;
        newZ = movPos > lastPos
          ? lastPos + last.depth / 2 - overlap / 2
          : lastPos - last.depth / 2 + overlap / 2;
      }
      this.dropOverhang(moving, lastPos, axis, overlap, assignedColor);
    }

    // Place the final block with the SAME color as the moving block
    const geo = new THREE.BoxGeometry(newW, BLOCK_H, newD);
    const mat = new THREE.MeshStandardMaterial({
      color: assignedColor, roughness: 0.45, metalness: 0.05,
    });
    const finalMesh = new THREE.Mesh(geo, mat);
    finalMesh.castShadow = true;
    finalMesh.receiveShadow = true;
    finalMesh.position.set(
      axis === 'x' ? newX : last.mesh.position.x,
      moving.position.y,
      axis === 'z' ? newZ : last.mesh.position.z,
    );
    this.sm.scene.add(finalMesh);

    const body = this.physics.createBox(
      new CANNON.Vec3(newW / 2, BLOCK_H / 2, newD / 2),
      new CANNON.Vec3(finalMesh.position.x, finalMesh.position.y, finalMesh.position.z),
      0
    );
    this.physics.addBody(body, finalMesh);

    // Squish land animation
    finalMesh.scale.y = 0.65;
    const squishStart = this.time;
    const squishRestore = () => {
      const elapsed = this.time - squishStart;
      if (elapsed < 0.15) {
        finalMesh.scale.y = lerp(0.65, 1.1, elapsed / 0.15);
      } else if (elapsed < 0.3) {
        finalMesh.scale.y = lerp(1.1, 1.0, (elapsed - 0.15) / 0.15);
      } else {
        finalMesh.scale.y = 1.0;
        return;
      }
      requestAnimationFrame(squishRestore);
    };
    requestAnimationFrame(squishRestore);

    this.sm.scene.remove(moving);
    this.movingBlock = null;

    this.currentWidth = newW;
    this.currentDepth = newD;
    this.colorIndex++;
    this.blocks.push({ mesh: finalMesh, body, width: newW, depth: newD, color: assignedColor, isPerfect });

    // Score — perfect shots are worth double
    this.score += isPerfect ? 2 : 1;
    this.towerHeight = this.blocks.length - 1;
    this.hud.setScore(this.score);
    this.scoreEl.textContent = this.score.toString();
    this.scoreEl.style.transform = 'scale(1.15)';
    setTimeout(() => { this.scoreEl.style.transform = ''; }, 150);

    if (isPerfect) {
      try { SFX.stackPerfect(); } catch { /* ok */ }
      const msg = this.perfectStreak >= 2 ? `PERFECT x${this.perfectStreak} +2 ✨` : 'PERFECT +2 ✨';
      this.showCombo(msg);
      this.spawnPerfectFX(finalMesh.position.clone(), assignedColor);
      this.movingSpeed += 0.25;
    } else {
      try { SFX.stackLand(); } catch { /* ok */ }
      this.movingSpeed = INIT_SPEED + this.towerHeight * 0.12;
    }

    // Camera follows tower
    this.cameraTargetY = 6 + this.towerHeight * BLOCK_H;

    // Shift sky palette based on tower height, not score
    const skyProgress = this.towerHeight / 15;
    const sky = getSkyColors(this.colorScheme, skyProgress);
    this.skyMat.uniforms['topColor'].value.copy(sky.top);
    this.skyMat.uniforms['bottomColor'].value.copy(sky.bottom);

    // Update ground color to be slightly darker shade of sky bottom
    (this.groundMesh.material as THREE.MeshStandardMaterial).color.copy(sky.bottom).multiplyScalar(0.55);

    checkAchievement('stack_100', this.score >= 100);
    checkAchievement('stack_perfect5', this.perfectStreak >= 5);

    this.spawnMovingBlock();
  }

  private addFallingBlock(mesh: THREE.Mesh): void {
    const body = this.physics.createBox(
      new CANNON.Vec3(this.currentWidth / 2, BLOCK_H / 2, this.currentDepth / 2),
      new CANNON.Vec3(mesh.position.x, mesh.position.y, mesh.position.z),
      0.5
    );
    body.velocity.set(0, -3, 0);
    body.angularVelocity.set(randomFloat(-2, 2), 0, randomFloat(-2, 2));
    this.physics.addBody(body, mesh);

    const mat = mesh.material as THREE.MeshStandardMaterial;
    mat.transparent = true;
    let age = 0;
    const fadeOut = setInterval(() => {
      age += 0.016;
      mat.opacity = Math.max(0, 1 - age * 1.2);
      if (age > 0.9) {
        clearInterval(fadeOut);
        this.sm.scene.remove(mesh);
        this.physics.removeBody(body);
      }
    }, 16);
  }

  private dropOverhang(
    moving: THREE.Mesh, lastPos: number, axis: 'x' | 'z', overlap: number, color: number
  ): void {
    const last = this.blocks[this.blocks.length - 1];
    const currentSize = axis === 'x' ? this.currentWidth : this.currentDepth;
    const movPos = axis === 'x' ? moving.position.x : moving.position.z;
    const hangSize = currentSize - overlap;
    const hangW = axis === 'x' ? hangSize : this.currentWidth;
    const hangD = axis === 'z' ? hangSize : this.currentDepth;

    const hangGeo = new THREE.BoxGeometry(hangW, BLOCK_H, hangD);
    const hangMat = new THREE.MeshStandardMaterial({
      color, roughness: 0.45, metalness: 0.05, transparent: true,
    });
    const hangMesh = new THREE.Mesh(hangGeo, hangMat);

    const hangCenter = movPos > lastPos
      ? lastPos + (axis === 'x' ? last.width : last.depth) / 2 + hangSize / 2
      : lastPos - (axis === 'x' ? last.width : last.depth) / 2 - hangSize / 2;

    hangMesh.position.set(
      axis === 'x' ? hangCenter : moving.position.x,
      moving.position.y,
      axis === 'z' ? hangCenter : moving.position.z,
    );
    this.sm.scene.add(hangMesh);

    const hangBody = this.physics.createBox(
      new CANNON.Vec3(hangW / 2, BLOCK_H / 2, hangD / 2),
      new CANNON.Vec3(hangMesh.position.x, hangMesh.position.y, hangMesh.position.z),
      0.5
    );
    hangBody.velocity.set(
      axis === 'x' ? (movPos > lastPos ? 1.5 : -1.5) : 0,
      -1,
      axis === 'z' ? (movPos > lastPos ? 1.5 : -1.5) : 0,
    );
    hangBody.angularVelocity.set(randomFloat(-1, 1), 0, randomFloat(-1, 1));
    this.physics.addBody(hangBody, hangMesh);

    let age = 0;
    const fadeOut = setInterval(() => {
      age += 0.016;
      hangMat.opacity = Math.max(0, 1 - age * 1.5);
      if (age > 0.7) {
        clearInterval(fadeOut);
        this.sm.scene.remove(hangMesh);
        this.physics.removeBody(hangBody);
      }
    }, 16);
  }

  private spawnPerfectFX(pos: THREE.Vector3, color: number): void {
    this.particles.emit({
      count: 35,
      position: pos,
      spread: new THREE.Vector3(1, 0.1, 1),
      velocity: new THREE.Vector3(0, 3, 0),
      velocitySpread: new THREE.Vector3(3, 2, 3),
      lifetime: 1.2, lifetimeSpread: 0.3,
      sizeStart: 0.12, sizeEnd: 0,
      colorStart: color,
      colorEnd: 0xffffff,
      gravity: -5,
    });
    this.shake.shake(0.12);
  }

  private showCombo(text: string): void {
    this.comboEl.textContent = text;
    this.comboEl.style.opacity = '1';
    this.comboEl.style.transform = 'scale(1.1)';
    setTimeout(() => {
      this.comboEl.style.transform = 'scale(1)';
    }, 100);
    setTimeout(() => {
      this.comboEl.style.opacity = '0';
    }, 1200);
  }

  // ═══════════════════ GAME OVER ═══════════════════

  private gameOver(): void {
    this.state = 'preview';
    this.previewTimer = 0;
    this.scoreEl.style.display = 'none';
    this.comboEl.style.opacity = '0';
    try { SFX.stackGameOver(); } catch { /* ok */ }
    this.shake.shake(0.3);

    const best = Storage.getHighScore('stack-tower');
    const isNew = this.score > best;
    if (isNew) Storage.setHighScore('stack-tower', this.score);

    // Show game over after a brief preview delay
    setTimeout(() => {
      this.state = 'gameover';
      this.showGameOverUI(isNew, Math.max(this.score, best));
    }, 2500);
  }

  private showGameOverUI(isNew: boolean, best: number): void {
    this.gameOverEl.innerHTML = `
      <div style="text-align:center;pointer-events:auto">
        <div style="font-size:16px;font-weight:700;color:rgba(255,255,255,0.6);
          text-shadow:0 1px 4px rgba(0,0,0,0.1);letter-spacing:3px;text-transform:uppercase;margin-bottom:8px">
          Score
        </div>
        <div style="font-size:72px;font-weight:900;color:white;
          text-shadow:0 4px 20px rgba(0,0,0,0.15);line-height:1;margin-bottom:24px">
          ${this.score}
        </div>
        <div style="font-size:16px;font-weight:700;color:rgba(255,255,255,0.6);
          text-shadow:0 1px 4px rgba(0,0,0,0.1);letter-spacing:3px;text-transform:uppercase;margin-bottom:8px">
          Best
        </div>
        <div style="font-size:52px;font-weight:900;color:white;
          text-shadow:0 3px 15px rgba(0,0,0,0.15);line-height:1;margin-bottom:8px">
          ${best}
        </div>
        ${isNew ? '<div style="font-size:14px;color:rgba(255,255,200,0.8);margin-bottom:20px">New Record!</div>' : '<div style="margin-bottom:20px"></div>'}
        <button id="stack-replay" style="
          display:inline-flex;align-items:center;gap:8px;
          padding:14px 40px;font-size:16px;font-weight:700;
          background:white;color:#333;border:none;
          border-radius:50px;cursor:pointer;
          box-shadow:0 4px 20px rgba(0,0,0,0.15);
          font-family:'Inter','Segoe UI',system-ui,sans-serif;
          transition:transform 0.2s ease;
        ">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
            <path d="M1 4v6h6"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/>
          </svg>
          Replay
        </button>
        <div style="margin-top:14px">
          <button onclick="window.location.href='../index.html'" style="
            padding:8px 24px;font-size:12px;background:rgba(255,255,255,0.15);
            border:1px solid rgba(255,255,255,0.2);color:rgba(255,255,255,0.6);font-weight:600;
            border-radius:20px;cursor:pointer;backdrop-filter:blur(10px);
            font-family:'Inter','Segoe UI',system-ui,sans-serif;transition:all 0.3s;
          ">← Back to Hub</button>
        </div>
      </div>
    `;
    this.gameOverEl.style.display = 'flex';

    const replayBtn = this.gameOverEl.querySelector('#stack-replay') as HTMLButtonElement;
    replayBtn.addEventListener('mouseenter', () => { replayBtn.style.transform = 'scale(1.06)'; });
    replayBtn.addEventListener('mouseleave', () => { replayBtn.style.transform = ''; });
    replayBtn.addEventListener('click', () => this.startGame());
  }

  // ═══════════════════ UPDATE ═══════════════════

  private update(dt: number): void {
    this.time += dt;
    this.physics.step(dt);
    this.particles.update(dt, -3);

    // Animate sparkles
    this.sparkles.forEach(pts => {
      const pos = pts.geometry.attributes['position'] as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        let y = pos.getY(i);
        y += dt * 0.3;
        if (y > 40) y = 2;
        pos.setY(i, y);
      }
      pos.needsUpdate = true;
      (pts.material as THREE.PointsMaterial).opacity = 0.4 + Math.sin(this.time * 0.8) * 0.3;
    });

    // Move the sliding block
    if (this.movingBlock && this.state === 'playing') {
      const pos = this.movingAxis === 'x' ? this.movingBlock.position.x : this.movingBlock.position.z;
      if (pos > MOVE_RANGE) this.movingDir = -1;
      if (pos < -MOVE_RANGE) this.movingDir = 1;

      if (this.movingAxis === 'x') this.movingBlock.position.x += this.movingSpeed * this.movingDir * dt;
      else this.movingBlock.position.z += this.movingSpeed * this.movingDir * dt;
    }

    // Camera orbits
    const orbitSpeed = this.state === 'preview' || this.state === 'gameover' ? 0.25 : 0.06;
    const angle = this.time * orbitSpeed;
    const targetY = this.state === 'preview' || this.state === 'gameover'
      ? BLOCK_H * this.towerHeight * 0.5 + 3
      : this.cameraTargetY;
    const camY = lerp(this.sm.camera.position.y, targetY, 1 - Math.exp(-3 * dt));

    this.sm.camera.position.set(
      Math.cos(angle) * CAM_DIST,
      camY,
      Math.sin(angle) * CAM_DIST,
    );

    const lookY = this.state === 'preview' || this.state === 'gameover'
      ? BLOCK_H * this.towerHeight * 0.5
      : targetY - 3;
    this.sm.camera.lookAt(0, lookY, 0);

    this.shake.update(dt, this.sm.camera);
    this.fpsCounter.update(this.engine.fps);
  }

  private render(): void {
    if (settings.get('postProcessing')) {
      this.post.render();
    } else {
      this.sm.render();
    }
  }
}

window.addEventListener('DOMContentLoaded', () => new StackTowerGame());
