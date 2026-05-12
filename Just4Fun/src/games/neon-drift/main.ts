// Neon Drift — stylized infinite runner with vehicle, weather & time-of-day customization
import * as THREE from 'three';
import { SceneManager } from '@shared/scene-manager';
import { GameEngine } from '@shared/engine';
import { PostProcessor } from '@shared/post-processing';
import { ParticleSystem } from '@shared/particles3d';
import { Music } from '@shared/music';
import { SFX } from '@shared/audio';
import { Storage } from '@shared/storage';
import { settings } from '@shared/settings';
import { createSettingsUI, createHUD, showAchievementToast, createFPSCounter } from '@shared/settings-ui';
import { checkAchievement, onAchievementUnlocked } from '@shared/unlockables';
import { FadeTransition, CameraShake } from '@shared/transitions';
import { lerp, randomFloat, randomInt } from '@shared/utils';

// ─── Types ─────────────────────────────────────────────────
type GameState = 'menu' | 'playing' | 'paused' | 'gameover';
type Lane = -1 | 0 | 1;
type PowerUpType = 'shield' | 'magnet' | 'slowmo';
type VehicleType = 'car' | 'bike' | 'truck';
type WeatherType = 'clear' | 'rain' | 'snow' | 'fog';
type TimeOfDay = 'day' | 'sunset' | 'night';

interface Obstacle { mesh: THREE.Group; z: number; lane: Lane; }
interface PowerUp { mesh: THREE.Mesh; z: number; lane: Lane; type: PowerUpType; }
interface Coin { mesh: THREE.Mesh; z: number; lane: Lane; collected: boolean; }
interface SpeedLine { mesh: THREE.Mesh; z: number; x: number; }

// ─── Vehicle configs ───────────────────────────────────────
interface VehicleConfig {
  type: VehicleType; name: string; icon: string; desc: string;
  hitboxW: number; laneSpeed: number; lives: number; color: number;
  accentColor: number;
}

const VEHICLES: VehicleConfig[] = [
  { type: 'car', name: 'Street Racer', icon: '🚗', desc: 'Balanced speed & handling',
    hitboxW: 1.6, laneSpeed: 15, lives: 3, color: 0x6366f1, accentColor: 0xec4899 },
  { type: 'bike', name: 'Neon Rider', icon: '🏍️', desc: 'Fast & agile, but fragile',
    hitboxW: 1.0, laneSpeed: 22, lives: 2, color: 0xec4899, accentColor: 0x00f2fe },
  { type: 'truck', name: 'Heavy Hauler', icon: '🚛', desc: 'Tough & sturdy, less nimble',
    hitboxW: 2.0, laneSpeed: 10, lives: 4, color: 0xf59e0b, accentColor: 0xef4444 },
];

// ─── Time-of-day configs ───────────────────────────────────
interface TimeConfig {
  skyTop: number; skyBot: number; fogColor: number; fogNear: number; fogFar: number;
  ambientInt: number; sunColor: number; sunInt: number; roadColor: number;
  name: string; icon: string;
}

const TIME_CFGS: Record<TimeOfDay, TimeConfig> = {
  day: {
    skyTop: 0x87ceeb, skyBot: 0xe8dff5, fogColor: 0xe0ddd8, fogNear: 80, fogFar: 250,
    ambientInt: 0.85, sunColor: 0xfff5e6, sunInt: 0.9, roadColor: 0xeae6e0,
    name: 'Day', icon: '☀️',
  },
  sunset: {
    skyTop: 0x1a0a2e, skyBot: 0xff6b35, fogColor: 0x4a2030, fogNear: 60, fogFar: 200,
    ambientInt: 0.5, sunColor: 0xff8844, sunInt: 0.7, roadColor: 0xd5c4b0,
    name: 'Sunset', icon: '🌅',
  },
  night: {
    skyTop: 0x020818, skyBot: 0x0a1628, fogColor: 0x060c18, fogNear: 40, fogFar: 180,
    ambientInt: 0.2, sunColor: 0x4488cc, sunInt: 0.15, roadColor: 0x2a2a30,
    name: 'Night', icon: '🌙',
  },
};

// ─── Weather configs ───────────────────────────────────────
interface WeatherCfg {
  fogMult: number; pColor: number; pCount: number; pSpeed: number;
  name: string; icon: string;
}

const WEATHER_CFGS: Record<WeatherType, WeatherCfg> = {
  clear: { fogMult: 1.0, pColor: 0, pCount: 0, pSpeed: 0, name: 'Clear', icon: '🌤️' },
  rain:  { fogMult: 0.7, pColor: 0xaabbdd, pCount: 5000, pSpeed: 18, name: 'Rain', icon: '🌧️' },
  snow:  { fogMult: 0.6, pColor: 0xeeeeff, pCount: 2000, pSpeed: 6, name: 'Snow', icon: '❄️' },
  fog:   { fogMult: 0.3, pColor: 0, pCount: 0, pSpeed: 0, name: 'Fog', icon: '🌫️' },
};

// ─── Difficulty configs ─────────────────────────────────────
type DifficultyLevel = 'chill' | 'normal' | 'insane';

interface DifficultyConfig {
  name: string; icon: string; desc: string; color: string;
  baseSpeed: number; maxSpeedBonus: number; speedRamp: number;
  obstacleStart: number; obstacleFloor: number; obstacleRampRate: number;
  doubleObstacleAfter: number; doubleObstacleChance: number;
  tripleObstacleAfter: number; tripleObstacleChance: number;
  coinInterval: number; powerUpInterval: number;
  shieldDuration: number; slowmoDuration: number; magnetDuration: number;
  scoreMultiplier: number; coinValue: number; bonusLives: number;
}

const DIFFICULTY_CFGS: Record<DifficultyLevel, DifficultyConfig> = {
  chill: {
    name: 'Chill', icon: '😌', desc: 'Relaxed pace, extra lives',
    color: '#10b981',
    baseSpeed: 22, maxSpeedBonus: 15, speedRamp: 0.002,
    obstacleStart: 2.5, obstacleFloor: 1.0, obstacleRampRate: 0.0003,
    doubleObstacleAfter: 800, doubleObstacleChance: 0.15,
    tripleObstacleAfter: Infinity, tripleObstacleChance: 0,
    coinInterval: 2.5, powerUpInterval: 7,
    shieldDuration: 8, slowmoDuration: 6, magnetDuration: 8,
    scoreMultiplier: 1.0, coinValue: 10, bonusLives: 1,
  },
  normal: {
    name: 'Normal', icon: '⚡', desc: 'Balanced challenge, 1.5x score',
    color: '#6366f1',
    baseSpeed: 28, maxSpeedBonus: 25, speedRamp: 0.004,
    obstacleStart: 2.0, obstacleFloor: 0.7, obstacleRampRate: 0.0005,
    doubleObstacleAfter: 500, doubleObstacleChance: 0.30,
    tripleObstacleAfter: Infinity, tripleObstacleChance: 0,
    coinInterval: 3.5, powerUpInterval: 10,
    shieldDuration: 6, slowmoDuration: 4, magnetDuration: 6,
    scoreMultiplier: 1.5, coinValue: 10, bonusLives: 0,
  },
  insane: {
    name: 'Insane', icon: '💀', desc: 'Brutal traffic, 2.5x score',
    color: '#ef4444',
    baseSpeed: 35, maxSpeedBonus: 35, speedRamp: 0.007,
    obstacleStart: 1.5, obstacleFloor: 0.45, obstacleRampRate: 0.0008,
    doubleObstacleAfter: 250, doubleObstacleChance: 0.50,
    tripleObstacleAfter: 1000, tripleObstacleChance: 0.20,
    coinInterval: 5.0, powerUpInterval: 15,
    shieldDuration: 4, slowmoDuration: 2.5, magnetDuration: 4,
    scoreMultiplier: 2.5, coinValue: 15, bonusLives: -1,
  },
};

// ─── Game constants ────────────────────────────────────────
const LANES = [-3.2, 0, 3.2];
const ROAD_LEN = 50;
const NUM_SEGS = 7;
const SPAWN_Z = -160;
const DESPAWN_Z = 15;
const ACCENT_COLORS = [0x6366f1, 0xec4899, 0xf59e0b, 0x10b981, 0xef4444, 0x8b5cf6];

const LS_VEHICLE = 'neonDrift_vehicle';
const LS_WEATHER = 'neonDrift_weather';
const LS_TIME = 'neonDrift_time';
const LS_DIFFICULTY = 'neonDrift_difficulty';

// ════════════════════════════════════════════════════════════
class NeonDriftGame {
  private sm: SceneManager;
  private engine: GameEngine;
  private post: PostProcessor;
  private particles: ParticleSystem;
  private shake: CameraShake;
  private fade: FadeTransition;
  private hud: ReturnType<typeof createHUD>;
  private fps: ReturnType<typeof createFPSCounter>;

  private state: GameState = 'menu';
  private car!: THREE.Group;
  private carGlow!: THREE.PointLight;
  private shieldMesh!: THREE.Mesh;
  private targetLane: Lane = 0;
  private carX = 0;
  private carTilt = 0;
  private carBob = 0;
  private speed = 28;
  private distance = 0;
  private score = 0;
  private lives = 3;
  private invincibleTimer = 0;
  private time = 0;

  private obstacles: Obstacle[] = [];
  private powerUps: PowerUp[] = [];
  private coins: Coin[] = [];
  private speedLines: SpeedLine[] = [];
  private roadSegs: THREE.Group[] = [];
  private sceneryL: THREE.Group[] = [];
  private sceneryR: THREE.Group[] = [];

  private obstacleTimer = 0;
  private powerUpTimer = 0;
  private coinTimer = 0;
  private shieldActive = false;
  private magnetActive = false;
  private slowmoActive = false;
  private shieldTimer = 0;
  private magnetTimer = 0;
  private slowmoTimer = 0;
  private collectionCount = 0;
  private milestoneNext = 500;

  // Scene references for dynamic updates
  private skyUniforms!: { topColor: { value: THREE.Color }; bottomColor: { value: THREE.Color }; time: { value: number } };
  private ambient!: THREE.AmbientLight;
  private sun!: THREE.DirectionalLight;
  private roadMat!: THREE.MeshStandardMaterial;
  private stars: THREE.Points | null = null;

  // Weather particles
  private weatherObj: THREE.Object3D | null = null;
  private weatherVels: Float32Array | null = null;
  private weatherIsLines = false;
  private weatherDropCount = 0;

  // Customization state
  private selVehicle: VehicleType;
  private selWeather: WeatherType;
  private selTime: TimeOfDay;
  private selDifficulty: DifficultyLevel;

  constructor() {
    this.selVehicle = (localStorage.getItem(LS_VEHICLE) as VehicleType) || 'car';
    this.selWeather = (localStorage.getItem(LS_WEATHER) as WeatherType) || 'clear';
    this.selTime = (localStorage.getItem(LS_TIME) as TimeOfDay) || 'day';
    this.selDifficulty = (localStorage.getItem(LS_DIFFICULTY) as DifficultyLevel) || 'normal';

    this.sm = new SceneManager({ fov: 72, far: 400, antialias: true });
    this.sm.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.sm.renderer.toneMappingExposure = 1.3;

    this.engine = new GameEngine();
    this.shake = new CameraShake();
    this.fade = new FadeTransition(0.4);
    this.fps = createFPSCounter();
    this.hud = createHUD('neon-drift');

    this.post = new PostProcessor(this.sm.renderer, this.sm.scene, this.sm.camera, {
      bloom: { strength: 0.15, radius: 0.3, threshold: 0.85 },
      vignette: true,
    });

    this.particles = new ParticleSystem(this.sm.scene, { count: 500, emissive: true });

    this.buildScene();
    this.buildVehicle();
    this.applyTimeConfig();
    this.setupWeatherParticles();
    this.buildUI();
    this.bindInput();
    this.showMenu();

    this.engine.onUpdate((dt) => this.tick(dt));
    this.engine.onRender(() => this.draw());
    this.engine.start();

    onAchievementUnlocked(a => showAchievementToast(a.title, a.description, a.icon));
  }

  // ─── SCENE ────────────────────────────────────────────────
  private buildScene(): void {
    const tc = TIME_CFGS[this.selTime];

    // Sky gradient dome
    const skyGeo = new THREE.SphereGeometry(300, 32, 16);
    this.skyUniforms = {
      topColor: { value: new THREE.Color(tc.skyTop) },
      bottomColor: { value: new THREE.Color(tc.skyBot) },
      time: { value: 0 },
    };
    const skyMat = new THREE.ShaderMaterial({
      uniforms: this.skyUniforms,
      vertexShader: `varying vec3 vPos; void main(){vPos=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `
        uniform vec3 topColor,bottomColor; uniform float time; varying vec3 vPos;
        void main(){
          float t=smoothstep(-100.,200.,vPos.y);
          vec3 c=mix(bottomColor,topColor,t);
          c+=0.02*sin(vPos.x*0.02+time)*sin(vPos.z*0.015+time*0.7);
          gl_FragColor=vec4(c,1.);
        }`,
      side: THREE.BackSide, depthWrite: false,
    });
    this.sm.scene.add(new THREE.Mesh(skyGeo, skyMat));

    // Lights
    this.ambient = new THREE.AmbientLight(0xffffff, tc.ambientInt);
    this.sm.scene.add(this.ambient);

    this.sun = new THREE.DirectionalLight(tc.sunColor, tc.sunInt);
    this.sun.position.set(10, 30, -20);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.setScalar(1024);
    this.sun.shadow.camera.far = 200;
    this.sm.scene.add(this.sun);

    const fill = new THREE.DirectionalLight(0xc8d8ff, 0.35);
    fill.position.set(-8, 10, 5);
    this.sm.scene.add(fill);

    // Fog
    const wm = WEATHER_CFGS[this.selWeather].fogMult;
    this.sm.scene.fog = new THREE.Fog(tc.fogColor, tc.fogNear * wm, tc.fogFar * wm);

    // Road material (shared across segments)
    this.roadMat = new THREE.MeshStandardMaterial({ color: tc.roadColor, roughness: 0.65, metalness: 0.05 });

    // Road segments
    for (let i = 0; i < NUM_SEGS; i++) this.roadSegs.push(this.makeRoadSeg(i * ROAD_LEN));

    // Scenery
    for (let i = 0; i < 20; i++) {
      this.sceneryL.push(this.makeScenery(-randomFloat(7, 14), randomFloat(-180, 10)));
      this.sceneryR.push(this.makeScenery(randomFloat(7, 14), randomFloat(-180, 10)));
    }

    // Camera
    this.sm.camera.position.set(0, 5.5, 11);
    this.sm.camera.lookAt(0, 1.5, -25);

    this.shake.setEnabled(settings.get('screenShake'));
    settings.onChange(s => this.shake.setEnabled(s.screenShake));
  }

  private makeRoadSeg(z0: number): THREE.Group {
    const g = new THREE.Group();
    const isNight = this.selTime === 'night';

    const road = new THREE.Mesh(new THREE.PlaneGeometry(11, ROAD_LEN), this.roadMat);
    road.rotation.x = -Math.PI / 2;
    road.receiveShadow = true;
    g.add(road);

    // Sidewalk
    for (const x of [-5.8, 5.8]) {
      const sw = new THREE.Mesh(
        new THREE.BoxGeometry(0.6, 0.12, ROAD_LEN),
        new THREE.MeshStandardMaterial({ color: isNight ? 0x1a1a22 : 0xd4d0c8, roughness: 0.8 }),
      );
      sw.position.set(x, 0.06, 0);
      sw.receiveShadow = true;
      g.add(sw);
    }

    // Dashed lane lines
    for (let d = 0; d < 16; d++) {
      for (const lx of [-1.6, 1.6]) {
        const dash = new THREE.Mesh(
          new THREE.BoxGeometry(0.12, 0.015, 1.0),
          new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 }),
        );
        dash.position.set(lx, 0.008, -ROAD_LEN / 2 + (d + 0.5) * (ROAD_LEN / 16));
        g.add(dash);
      }
    }

    // Edge accent strips — brighter at night
    const accentColor = ACCENT_COLORS[randomInt(0, ACCENT_COLORS.length - 1)];
    for (const x of [-5.15, 5.15]) {
      const strip = new THREE.Mesh(
        new THREE.BoxGeometry(0.08, 0.04, ROAD_LEN),
        new THREE.MeshStandardMaterial({
          color: accentColor, emissive: accentColor,
          emissiveIntensity: isNight ? 0.8 : 0.3,
        }),
      );
      strip.position.set(x, 0.02, 0);
      g.add(strip);
    }

    g.position.set(0, 0, -z0 - ROAD_LEN / 2);
    this.sm.scene.add(g);
    return g;
  }

  private makeScenery(x: number, z: number): THREE.Group {
    const g = new THREE.Group();
    const kind = Math.random();

    if (kind < 0.5) {
      const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.15, 0.2, 1.5, 6),
        new THREE.MeshStandardMaterial({ color: 0x8B7355, roughness: 0.9 }),
      );
      trunk.position.y = 0.75;
      trunk.castShadow = true;
      g.add(trunk);

      const colors = [0x6dc96d, 0x4db84d, 0x85d685, 0x3aad3a];
      const leafColor = colors[randomInt(0, colors.length - 1)];
      for (let layer = 0; layer < 3; layer++) {
        const r = 1.4 - layer * 0.35;
        const h = 1.2 - layer * 0.15;
        const leaves = new THREE.Mesh(
          new THREE.ConeGeometry(r, h, 7),
          new THREE.MeshStandardMaterial({ color: leafColor, roughness: 0.8 }),
        );
        leaves.position.y = 1.8 + layer * 0.7;
        leaves.castShadow = true;
        g.add(leaves);
      }
    } else if (kind < 0.8) {
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.05, 0.06, 3.5, 8),
        new THREE.MeshStandardMaterial({ color: 0x444444, roughness: 0.4, metalness: 0.8 }),
      );
      pole.position.y = 1.75;
      g.add(pole);
      const lampEmissive = this.selTime === 'night' ? 1.0 : 0.5;
      const lamp = new THREE.Mesh(
        new THREE.SphereGeometry(0.18, 8, 6),
        new THREE.MeshStandardMaterial({ color: 0xffeecc, emissive: 0xffeecc, emissiveIntensity: lampEmissive }),
      );
      lamp.position.y = 3.6;
      g.add(lamp);
      const lightIntensity = this.selTime === 'night' ? 1.0 : 0.4;
      const light = new THREE.PointLight(0xfff0dd, lightIntensity, this.selTime === 'night' ? 16 : 10);
      light.position.y = 3.6;
      g.add(light);
    } else {
      const bushColor = ACCENT_COLORS[randomInt(0, ACCENT_COLORS.length - 1)];
      for (let b = 0; b < 3; b++) {
        const bush = new THREE.Mesh(
          new THREE.SphereGeometry(0.4 + Math.random() * 0.3, 8, 6),
          new THREE.MeshStandardMaterial({ color: bushColor, roughness: 0.9 }),
        );
        bush.position.set((Math.random() - 0.5) * 0.8, 0.3 + Math.random() * 0.2, (Math.random() - 0.5) * 0.5);
        bush.castShadow = true;
        g.add(bush);
      }
    }

    g.position.set(x, 0, z);
    this.sm.scene.add(g);
    return g;
  }

  // ─── TIME & WEATHER ──────────────────────────────────────
  private applyTimeConfig(): void {
    const tc = TIME_CFGS[this.selTime];
    this.skyUniforms.topColor.value.set(tc.skyTop);
    this.skyUniforms.bottomColor.value.set(tc.skyBot);
    this.ambient.intensity = tc.ambientInt;
    this.sun.color.set(tc.sunColor);
    this.sun.intensity = tc.sunInt;
    this.roadMat.color.set(tc.roadColor);

    const wm = WEATHER_CFGS[this.selWeather].fogMult;
    const fog = this.sm.scene.fog as THREE.Fog;
    fog.color.set(tc.fogColor);
    fog.near = tc.fogNear * wm;
    fog.far = tc.fogFar * wm;

    // Exposure tweak per time
    this.sm.renderer.toneMappingExposure = this.selTime === 'night' ? 1.6 : this.selTime === 'sunset' ? 1.4 : 1.3;

    this.setupStars();
  }

  private setupStars(): void {
    if (this.stars) {
      this.sm.scene.remove(this.stars);
      this.stars.geometry.dispose();
      (this.stars.material as THREE.Material).dispose();
      this.stars = null;
    }
    if (this.selTime !== 'night') return;

    const count = 600;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(Math.random() * 0.6);
      const r = 250;
      pos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      pos[i * 3 + 1] = r * Math.cos(phi);
      pos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.stars = new THREE.Points(geo, new THREE.PointsMaterial({
      color: 0xffffff, size: 0.8, transparent: true, opacity: 0.7, depthWrite: false, sizeAttenuation: true,
    }));
    this.sm.scene.add(this.stars);
  }

  private setupWeatherParticles(): void {
    if (this.weatherObj) {
      this.sm.scene.remove(this.weatherObj);
      (this.weatherObj as THREE.Points | THREE.LineSegments).geometry.dispose();
      const mat = (this.weatherObj as THREE.Points | THREE.LineSegments).material;
      if (mat instanceof THREE.Material) mat.dispose();
      this.weatherObj = null;
      this.weatherVels = null;
    }

    const wc = WEATHER_CFGS[this.selWeather];
    if (wc.pCount === 0) return;
    const isRain = this.selWeather === 'rain';
    this.weatherIsLines = isRain;

    if (isRain) {
      this.setupRainLines(wc);
    } else {
      this.setupSnowPoints(wc);
    }
  }

  private setupRainLines(wc: WeatherCfg): void {
    const count = wc.pCount;
    this.weatherDropCount = count;
    // 2 vertices per line segment (top + bottom of streak)
    const pos = new Float32Array(count * 6);
    this.weatherVels = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      const x = (Math.random() - 0.5) * 40;
      const y = Math.random() * 28 + 2;
      const z = (Math.random() - 0.8) * 100;
      const streakLen = 0.4 + Math.random() * 0.3;
      const speed = wc.pSpeed + Math.random() * 6;

      pos[i * 6] = x;
      pos[i * 6 + 1] = y;
      pos[i * 6 + 2] = z;
      pos[i * 6 + 3] = x;
      pos[i * 6 + 4] = y - streakLen;
      pos[i * 6 + 5] = z;

      this.weatherVels[i] = speed;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));

    this.weatherObj = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({
      color: wc.pColor,
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
    }));
    this.sm.scene.add(this.weatherObj);
  }

  private setupSnowPoints(wc: WeatherCfg): void {
    const count = wc.pCount;
    this.weatherDropCount = count;
    const pos = new Float32Array(count * 3);
    this.weatherVels = new Float32Array(count * 3);

    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 40;
      pos[i * 3 + 1] = Math.random() * 25 + 2;
      pos[i * 3 + 2] = (Math.random() - 0.8) * 100;

      this.weatherVels[i * 3] = (Math.random() - 0.5) * 2.5;
      this.weatherVels[i * 3 + 1] = -(wc.pSpeed + Math.random() * 2);
      this.weatherVels[i * 3 + 2] = 0;
    }

    // Circular texture so snowflakes aren't squares
    const canvas = document.createElement('canvas');
    canvas.width = 32; canvas.height = 32;
    const ctx = canvas.getContext('2d')!;
    const grad = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.4, 'rgba(255,255,255,0.8)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 32, 32);
    const tex = new THREE.CanvasTexture(canvas);

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));

    this.weatherObj = new THREE.Points(geo, new THREE.PointsMaterial({
      color: wc.pColor,
      size: 0.15,
      map: tex,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      sizeAttenuation: true,
    }));
    this.sm.scene.add(this.weatherObj);
  }

  private updateWeatherParticles(dt: number): void {
    if (!this.weatherObj || !this.weatherVels) return;
    const geo = (this.weatherObj as THREE.Points | THREE.LineSegments).geometry;
    const attr = geo.attributes['position'] as THREE.BufferAttribute;
    const arr = attr.array as Float32Array;

    if (this.weatherIsLines) {
      this.updateRain(arr, dt);
    } else {
      this.updateSnow(arr, dt);
    }
    attr.needsUpdate = true;
  }

  private updateRain(arr: Float32Array, dt: number): void {
    const vel = this.weatherVels!;
    for (let i = 0; i < this.weatherDropCount; i++) {
      const fallDist = vel[i] * dt;
      const i6 = i * 6;
      // Move both vertices down together
      arr[i6 + 1] -= fallDist;
      arr[i6 + 4] -= fallDist;

      // Reset when bottom vertex hits the ground
      if (arr[i6 + 4] < -0.5) {
        const x = this.carX + (Math.random() - 0.5) * 40;
        const y = 22 + Math.random() * 8;
        const z = (Math.random() - 0.8) * 100;
        const len = 0.4 + Math.random() * 0.3;
        arr[i6] = x;     arr[i6 + 1] = y;       arr[i6 + 2] = z;
        arr[i6 + 3] = x;  arr[i6 + 4] = y - len;  arr[i6 + 5] = z;
        vel[i] = 18 + Math.random() * 6;
      }
    }
  }

  private updateSnow(arr: Float32Array, dt: number): void {
    const vel = this.weatherVels!;
    for (let i = 0; i < this.weatherDropCount; i++) {
      const i3 = i * 3;
      arr[i3] += vel[i3] * dt;
      arr[i3 + 1] += vel[i3 + 1] * dt;
      // Gentle horizontal wobble
      arr[i3] += Math.sin(this.time * 2 + i * 0.1) * 0.003;

      if (arr[i3 + 1] < -0.5) {
        arr[i3] = this.carX + (Math.random() - 0.5) * 40;
        arr[i3 + 1] = 20 + Math.random() * 8;
        arr[i3 + 2] = (Math.random() - 0.8) * 100;
      }
    }
  }

  private applyWeatherConfig(): void {
    const tc = TIME_CFGS[this.selTime];
    const wm = WEATHER_CFGS[this.selWeather].fogMult;
    const fog = this.sm.scene.fog as THREE.Fog;
    fog.near = tc.fogNear * wm;
    fog.far = tc.fogFar * wm;
    this.setupWeatherParticles();
  }

  // ─── VEHICLES ─────────────────────────────────────────────
  private getVehicleCfg(): VehicleConfig {
    return VEHICLES.find(v => v.type === this.selVehicle) || VEHICLES[0];
  }

  private buildVehicle(): void {
    switch (this.selVehicle) {
      case 'bike': this.buildBike(); break;
      case 'truck': this.buildTruck(); break;
      default: this.buildCar(); break;
    }
  }

  private rebuildVehicle(): void {
    if (this.car) this.sm.scene.remove(this.car);
    this.buildVehicle();
  }

  private buildCar(): void {
    const cfg = this.getVehicleCfg();
    this.car = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({ color: cfg.color, roughness: 0.2, metalness: 0.7 });

    const body = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.4, 2.4), bodyMat);
    body.position.y = 0.35;
    body.castShadow = true;
    this.car.add(body);

    const roof = new THREE.Mesh(
      new THREE.BoxGeometry(1.1, 0.35, 1.2),
      new THREE.MeshStandardMaterial({ color: cfg.color, roughness: 0.2, metalness: 0.5 }),
    );
    roof.position.set(0, 0.7, -0.15);
    roof.castShadow = true;
    this.car.add(roof);

    const glass = new THREE.Mesh(
      new THREE.BoxGeometry(1.0, 0.28, 0.04),
      new THREE.MeshStandardMaterial({ color: 0xc7d2fe, roughness: 0, metalness: 0.3, transparent: true, opacity: 0.6 }),
    );
    glass.position.set(0, 0.72, 0.46);
    glass.rotation.x = 0.2;
    this.car.add(glass);

    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(1.45, 0.04, 2.45),
      new THREE.MeshStandardMaterial({ color: cfg.accentColor, emissive: cfg.accentColor, emissiveIntensity: 0.3 }),
    );
    stripe.position.y = 0.18;
    this.car.add(stripe);

    for (const sx of [-0.45, 0.45]) {
      const hl = new THREE.Mesh(
        new THREE.SphereGeometry(0.1, 8, 6),
        new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.6 }),
      );
      hl.position.set(sx, 0.38, -1.22);
      this.car.add(hl);
    }

    for (const sx of [-0.45, 0.45]) {
      const tl = new THREE.Mesh(
        new THREE.BoxGeometry(0.2, 0.08, 0.04),
        new THREE.MeshStandardMaterial({ color: 0xff3333, emissive: 0xff3333, emissiveIntensity: 0.5 }),
      );
      tl.position.set(sx, 0.38, 1.22);
      this.car.add(tl);
    }

    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x333333, roughness: 0.6, metalness: 0.4 });
    for (const [wx, wz] of [[-0.65, 0.7], [0.65, 0.7], [-0.65, -0.7], [0.65, -0.7]]) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.14, 12), wheelMat);
      w.rotation.z = Math.PI / 2;
      w.position.set(wx, 0.2, wz);
      this.car.add(w);
    }

    this.addVehicleExtras(cfg);
  }

  private buildBike(): void {
    const cfg = this.getVehicleCfg();
    this.car = new THREE.Group();
    const mainMat = new THREE.MeshStandardMaterial({ color: cfg.color, roughness: 0.2, metalness: 0.7 });

    // Frame
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.3, 2.2), mainMat);
    frame.position.y = 0.6;
    frame.castShadow = true;
    this.car.add(frame);

    // Seat
    const seat = new THREE.Mesh(
      new THREE.BoxGeometry(0.35, 0.12, 0.6),
      new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 0.8 }),
    );
    seat.position.set(0, 0.82, 0.1);
    this.car.add(seat);

    // Handlebars
    const bar = new THREE.Mesh(
      new THREE.BoxGeometry(0.75, 0.05, 0.05),
      new THREE.MeshStandardMaterial({ color: 0x888888, metalness: 0.9, roughness: 0.2 }),
    );
    bar.position.set(0, 0.88, -0.85);
    this.car.add(bar);

    // Front fairing
    const fairing = new THREE.Mesh(
      new THREE.BoxGeometry(0.4, 0.5, 0.3),
      mainMat,
    );
    fairing.position.set(0, 0.72, -0.9);
    this.car.add(fairing);

    // Engine block
    const engine = new THREE.Mesh(
      new THREE.BoxGeometry(0.4, 0.2, 0.5),
      new THREE.MeshStandardMaterial({ color: 0x444444, metalness: 0.8, roughness: 0.3 }),
    );
    engine.position.set(0, 0.38, 0);
    this.car.add(engine);

    // Headlight
    const hl = new THREE.Mesh(
      new THREE.SphereGeometry(0.08, 8, 6),
      new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.7 }),
    );
    hl.position.set(0, 0.7, -1.08);
    this.car.add(hl);

    // Tail light
    const tl = new THREE.Mesh(
      new THREE.BoxGeometry(0.15, 0.06, 0.03),
      new THREE.MeshStandardMaterial({ color: 0xff3333, emissive: 0xff3333, emissiveIntensity: 0.5 }),
    );
    tl.position.set(0, 0.55, 1.08);
    this.car.add(tl);

    // Wheels (2)
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 0.5, metalness: 0.5 });
    for (const wz of [-0.8, 0.7]) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.1, 16), wheelMat);
      w.rotation.z = Math.PI / 2;
      w.position.set(0, 0.28, wz);
      this.car.add(w);
    }

    // Accent stripe
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(0.55, 0.03, 2.25),
      new THREE.MeshStandardMaterial({ color: cfg.accentColor, emissive: cfg.accentColor, emissiveIntensity: 0.4 }),
    );
    stripe.position.y = 0.44;
    this.car.add(stripe);

    // Exhaust pipes
    for (const sx of [-0.2, 0.2]) {
      const pipe = new THREE.Mesh(
        new THREE.CylinderGeometry(0.04, 0.05, 0.5, 8),
        new THREE.MeshStandardMaterial({ color: 0x666666, metalness: 0.9, roughness: 0.2 }),
      );
      pipe.rotation.x = Math.PI / 2;
      pipe.position.set(sx, 0.3, 0.9);
      this.car.add(pipe);
    }

    this.addVehicleExtras(cfg);
  }

  private buildTruck(): void {
    const cfg = this.getVehicleCfg();
    this.car = new THREE.Group();
    const cabMat = new THREE.MeshStandardMaterial({ color: cfg.color, roughness: 0.25, metalness: 0.6 });

    // Cab
    const cab = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.7, 1.5), cabMat);
    cab.position.set(0, 0.5, -0.5);
    cab.castShadow = true;
    this.car.add(cab);

    // Cab roof
    const roof = new THREE.Mesh(
      new THREE.BoxGeometry(1.6, 0.25, 1.2),
      cabMat,
    );
    roof.position.set(0, 1.0, -0.5);
    this.car.add(roof);

    // Roof lights
    for (const sx of [-0.5, -0.25, 0, 0.25, 0.5]) {
      const rl = new THREE.Mesh(
        new THREE.BoxGeometry(0.08, 0.04, 0.06),
        new THREE.MeshStandardMaterial({ color: cfg.accentColor, emissive: cfg.accentColor, emissiveIntensity: 0.5 }),
      );
      rl.position.set(sx, 1.15, -0.9);
      this.car.add(rl);
    }

    // Cargo container
    const cargo = new THREE.Mesh(
      new THREE.BoxGeometry(1.8, 1.0, 1.8),
      new THREE.MeshStandardMaterial({ color: 0x555555, roughness: 0.6, metalness: 0.3 }),
    );
    cargo.position.set(0, 0.65, 0.85);
    cargo.castShadow = true;
    this.car.add(cargo);

    // Cargo accent strip
    const cargoStripe = new THREE.Mesh(
      new THREE.BoxGeometry(1.82, 0.08, 1.82),
      new THREE.MeshStandardMaterial({ color: cfg.accentColor, emissive: cfg.accentColor, emissiveIntensity: 0.3 }),
    );
    cargoStripe.position.set(0, 0.35, 0.85);
    this.car.add(cargoStripe);

    // Windshield
    const glass = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 0.35, 0.04),
      new THREE.MeshStandardMaterial({ color: 0xaaccff, roughness: 0, metalness: 0.3, transparent: true, opacity: 0.5 }),
    );
    glass.position.set(0, 0.85, -1.25);
    glass.rotation.x = 0.15;
    this.car.add(glass);

    // Bumper
    const bumper = new THREE.Mesh(
      new THREE.BoxGeometry(2.0, 0.2, 0.15),
      new THREE.MeshStandardMaterial({ color: 0x444444, metalness: 0.8, roughness: 0.3 }),
    );
    bumper.position.set(0, 0.2, -1.3);
    this.car.add(bumper);

    // Headlights
    for (const sx of [-0.65, 0.65]) {
      const hl = new THREE.Mesh(
        new THREE.SphereGeometry(0.12, 8, 6),
        new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.6 }),
      );
      hl.position.set(sx, 0.42, -1.3);
      this.car.add(hl);
    }

    // Tail lights
    for (const sx of [-0.7, 0.7]) {
      const tl = new THREE.Mesh(
        new THREE.BoxGeometry(0.22, 0.1, 0.04),
        new THREE.MeshStandardMaterial({ color: 0xff3333, emissive: 0xff3333, emissiveIntensity: 0.5 }),
      );
      tl.position.set(sx, 0.42, 1.76);
      this.car.add(tl);
    }

    // 6 wheels
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x333333, roughness: 0.6, metalness: 0.4 });
    for (const [wx, wz] of [[-0.8, -0.8], [0.8, -0.8], [-0.8, 0.4], [0.8, 0.4], [-0.8, 1.2], [0.8, 1.2]]) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.18, 12), wheelMat);
      w.rotation.z = Math.PI / 2;
      w.position.set(wx, 0.24, wz);
      this.car.add(w);
    }

    this.addVehicleExtras(cfg);
  }

  private addVehicleExtras(cfg: VehicleConfig): void {
    // Underglow light
    this.carGlow = new THREE.PointLight(cfg.color, 0.4, 6);
    this.carGlow.position.set(0, 0.05, 0);
    this.car.add(this.carGlow);

    // Shield bubble — scaled to vehicle
    const shieldR = cfg.type === 'truck' ? 2.0 : cfg.type === 'bike' ? 1.2 : 1.6;
    const shieldMat = new THREE.MeshStandardMaterial({
      color: cfg.color, transparent: true, opacity: 0,
      emissive: cfg.color, emissiveIntensity: 0.2, wireframe: true,
    });
    this.shieldMesh = new THREE.Mesh(new THREE.SphereGeometry(shieldR, 16, 12), shieldMat);
    this.car.add(this.shieldMesh);

    this.car.rotation.y = Math.PI;
    this.sm.scene.add(this.car);
  }

  // ─── SPAWNERS ─────────────────────────────────────────────
  private getNearbyBlockedLanes(zCenter: number, safetyRange: number): Set<Lane> {
    const blocked = new Set<Lane>();
    for (const o of this.obstacles) {
      if (Math.abs(o.z - zCenter) < safetyRange) blocked.add(o.lane);
    }
    return blocked;
  }

  private spawnObstacleInLane(lane: Lane, z = SPAWN_Z): void {
    const color = ACCENT_COLORS[randomInt(0, ACCENT_COLORS.length - 1)];
    const g = new THREE.Group();

    const bMat = new THREE.MeshStandardMaterial({ color, roughness: 0.3, metalness: 0.5 });
    const b = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.5, 2.0), bMat);
    b.position.y = 0.35;
    b.castShadow = true;
    g.add(b);
    const top = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.35, 1.0), bMat);
    top.position.set(0, 0.72, -0.1);
    g.add(top);

    const indicator = new THREE.Mesh(
      new THREE.ConeGeometry(0.2, 0.4, 4),
      new THREE.MeshStandardMaterial({ color: 0xff4444, emissive: 0xff4444, emissiveIntensity: 0.4 }),
    );
    indicator.position.set(0, 1.5, 0);
    indicator.rotation.x = Math.PI;
    g.add(indicator);

    g.position.set(LANES[lane + 1], 0, z);
    this.sm.scene.add(g);
    this.obstacles.push({ mesh: g, z, lane });
  }

  private spawnObstacle(): void {
    const blocked = this.getNearbyBlockedLanes(SPAWN_Z, 18);
    const allLanes: Lane[] = [-1, 0, 1];
    const free = allLanes.filter(l => !blocked.has(l));
    if (free.length <= 1) return;
    const lane = free[randomInt(0, free.length - 1)];
    this.spawnObstacleInLane(lane);
  }

  private spawnCoinRow(): void {
    const lane = ([-1, 0, 1] as Lane[])[randomInt(0, 2)];
    for (let i = 0; i < 5; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color: 0xf59e0b, emissive: 0xf59e0b, emissiveIntensity: 0.3, roughness: 0.2, metalness: 0.8,
      });
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.06, 16), mat);
      mesh.rotation.x = Math.PI / 2;
      mesh.position.set(LANES[lane + 1], 0.8, SPAWN_Z - i * 3);
      mesh.castShadow = true;
      this.sm.scene.add(mesh);
      this.coins.push({ mesh, z: SPAWN_Z - i * 3, lane, collected: false });
    }
  }

  private spawnPowerUp(): void {
    const lane = ([-1, 0, 1] as Lane[])[randomInt(0, 2)];
    const types: PowerUpType[] = ['shield', 'magnet', 'slowmo'];
    const type = types[randomInt(0, 2)];
    const colors = { shield: 0x6366f1, magnet: 0xf59e0b, slowmo: 0x8b5cf6 };
    const mat = new THREE.MeshStandardMaterial({
      color: colors[type], emissive: colors[type], emissiveIntensity: 0.3, roughness: 0.1, metalness: 0.6,
    });
    const mesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.5, 0), mat);
    mesh.position.set(LANES[lane + 1], 1.2, SPAWN_Z);
    mesh.castShadow = true;
    this.sm.scene.add(mesh);
    this.powerUps.push({ mesh, z: SPAWN_Z, lane, type });
  }

  // ─── UI ───────────────────────────────────────────────────
  private buildUI(): void {
    createSettingsUI('neon-drift', { sections: ['audio', 'visual'] });

    const hexColor = (n: number) => '#' + n.toString(16).padStart(6, '0');
    const speedPct = (v: VehicleConfig) => Math.round((v.laneSpeed / 22) * 100);
    const toughPct = (v: VehicleConfig) => Math.round((v.lives / 4) * 100);

    const menuEl = document.createElement('div');
    menuEl.id = 'drift-menu';
    menuEl.style.cssText = `position:fixed;inset:0;z-index:20;display:flex;flex-direction:column;align-items:center;justify-content:center;
      font-family:'Inter','Segoe UI',system-ui,sans-serif;color:#e8edf2;background:rgba(10,18,28,0.92);backdrop-filter:blur(20px);
      overflow-y:auto;animation:menuFadeIn 0.6s cubic-bezier(0.16,1,0.3,1) both;`;
    menuEl.innerHTML = `
      <style>
        @keyframes menuFadeIn{from{opacity:0;transform:scale(0.97) translateY(10px)}to{opacity:1;transform:scale(1) translateY(0)}}
        @keyframes neonPulse{0%,100%{box-shadow:0 0 15px rgba(99,102,241,0.15),inset 0 0 15px rgba(99,102,241,0.05)}50%{box-shadow:0 0 25px rgba(99,102,241,0.25),inset 0 0 25px rgba(99,102,241,0.08)}}
        .dm-card{max-width:500px;width:92%;padding:28px 24px 24px;border-radius:24px;background:rgba(15,20,30,0.85);
          border:1px solid rgba(99,102,241,0.2);animation:neonPulse 3s ease-in-out infinite;position:relative;overflow:hidden;}
        .dm-card::before{content:'';position:absolute;inset:0;background:linear-gradient(160deg,rgba(99,102,241,0.06),transparent 50%);pointer-events:none;}
        .dm-title{font-size:32px;font-weight:900;letter-spacing:1px;text-align:center;
          background:linear-gradient(135deg,#6366f1,#ec4899);-webkit-background-clip:text;-webkit-text-fill-color:transparent;}
        .dm-sub{font-size:12px;color:rgba(255,255,255,0.3);text-align:center;margin-bottom:20px;font-weight:500;}
        .dm-tabs{display:flex;gap:0;margin-bottom:16px;border-bottom:1px solid rgba(255,255,255,0.06);position:relative;}
        .dm-tab{flex:1;padding:10px 0;font-size:11px;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;text-align:center;
          color:rgba(255,255,255,0.3);cursor:pointer;transition:color 0.3s;background:none;border:none;font-family:inherit;}
        .dm-tab:hover{color:rgba(255,255,255,0.6);}
        .dm-tab.active{color:#fff;}
        .dm-tab-indicator{position:absolute;bottom:-1px;height:2px;background:linear-gradient(90deg,#6366f1,#ec4899);
          transition:left 0.3s cubic-bezier(0.16,1,0.3,1),width 0.3s cubic-bezier(0.16,1,0.3,1);border-radius:1px;}
        .dm-panel{display:none;animation:panelIn 0.3s ease both;}.dm-panel.active{display:block;}
        @keyframes panelIn{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:translateY(0)}}
        .vsel-grid{display:flex;gap:10px;}
        .vsel-card{flex:1;padding:14px 10px 12px;border-radius:12px;text-align:center;cursor:pointer;
          background:rgba(255,255,255,0.03);border:2px solid rgba(255,255,255,0.06);transition:all 0.3s cubic-bezier(0.16,1,0.3,1);}
        .vsel-card:hover{background:rgba(255,255,255,0.07);transform:translateY(-2px);}
        .vsel-card.selected{border-color:var(--vc);background:color-mix(in srgb,var(--vc) 10%,#0a121c);box-shadow:0 4px 16px color-mix(in srgb,var(--vc) 20%,transparent);}
        .vsel-icon{font-size:28px;margin-bottom:4px;transition:transform 0.3s;}.vsel-card:hover .vsel-icon{transform:scale(1.12);}
        .vsel-name{font-size:12px;font-weight:700;margin-bottom:2px;color:#e8edf2;}
        .vsel-desc{font-size:9px;color:rgba(255,255,255,0.35);margin-bottom:8px;line-height:1.3;}
        .vsel-bar-row{display:flex;align-items:center;gap:6px;margin:3px 12px;font-size:9px;color:rgba(255,255,255,0.35);font-weight:600;}
        .vsel-bar{flex:1;height:4px;border-radius:2px;background:rgba(255,255,255,0.06);overflow:hidden;}
        .vsel-bar-fill{height:100%;border-radius:2px;transition:width 0.4s;}
        .opt-label{font-size:10px;letter-spacing:1.5px;color:rgba(255,255,255,0.25);text-transform:uppercase;font-weight:700;margin-bottom:8px;}
        .opt-pills{display:flex;gap:6px;}
        .opt-pill{flex:1;padding:8px 4px;border:1px solid rgba(255,255,255,0.06);border-radius:10px;
          background:rgba(255,255,255,0.03);cursor:pointer;font-size:11px;text-align:center;transition:all 0.25s;font-family:inherit;color:rgba(255,255,255,0.5);}
        .opt-pill:hover{background:rgba(255,255,255,0.08);color:#fff;}
        .opt-pill.active{background:linear-gradient(135deg,#6366f1,#8b5cf6);color:white;border-color:transparent;font-weight:600;box-shadow:0 2px 10px rgba(99,102,241,0.25);}
        .env-hint{font-size:10px;color:rgba(255,255,255,0.2);text-align:center;margin-top:10px;font-style:italic;}
        .diff-grid{display:flex;gap:10px;}
        .diff-card{flex:1;padding:14px 10px;border-radius:12px;cursor:pointer;text-align:center;position:relative;
          background:rgba(255,255,255,0.03);border:2px solid rgba(255,255,255,0.06);transition:all 0.3s cubic-bezier(0.16,1,0.3,1);overflow:hidden;}
        .diff-card::before{content:'';position:absolute;left:0;top:0;bottom:0;width:3px;background:var(--dc);opacity:0;transition:opacity 0.3s;}
        .diff-card:hover{background:rgba(255,255,255,0.06);transform:translateY(-2px);}
        .diff-card.selected{border-color:var(--dc);background:color-mix(in srgb,var(--dc) 8%,#0a121c);}
        .diff-card.selected::before{opacity:1;}
        .diff-icon{font-size:24px;margin-bottom:4px;}
        .diff-name{font-size:13px;font-weight:800;margin-bottom:2px;}
        .diff-desc{font-size:9px;color:rgba(255,255,255,0.35);margin-bottom:8px;line-height:1.3;}
        .diff-stats{display:flex;flex-direction:column;gap:3px;font-size:9px;color:rgba(255,255,255,0.3);font-weight:600;}
        .diff-stat{display:flex;align-items:center;justify-content:center;gap:4px;}
      </style>
      <div class="dm-card">
        <div class="dm-title">NEON DRIFT</div>
        <div class="dm-sub">Endless runner through a colorful city</div>

        <div class="dm-tabs">
          <button class="dm-tab active" data-tab="vehicle">Vehicle</button>
          <button class="dm-tab" data-tab="env">Environment</button>
          <button class="dm-tab" data-tab="diff">Difficulty</button>
          <div class="dm-tab-indicator" style="left:0;width:33.33%"></div>
        </div>

        <div class="dm-panel active" data-panel="vehicle">
          <div class="vsel-grid">
            ${VEHICLES.map(v => {
              const sel = v.type === this.selVehicle ? ' selected' : '';
              const vc = hexColor(v.color);
              return `<div class="vsel-card${sel}" data-vehicle="${v.type}" style="--vc:${vc}">
                <div class="vsel-icon">${v.icon}</div>
                <div class="vsel-name">${v.name}</div>
                <div class="vsel-desc">${v.desc}</div>
                <div class="vsel-bar-row">SPD<div class="vsel-bar"><div class="vsel-bar-fill" style="width:${speedPct(v)}%;background:${vc}"></div></div></div>
                <div class="vsel-bar-row">HP <div class="vsel-bar"><div class="vsel-bar-fill" style="width:${toughPct(v)}%;background:${vc}"></div></div></div>
              </div>`;
            }).join('')}
          </div>
        </div>

        <div class="dm-panel" data-panel="env">
          <div style="margin-bottom:14px;">
            <div class="opt-label">Weather</div>
            <div class="opt-pills" id="weather-pills">
              ${(Object.keys(WEATHER_CFGS) as WeatherType[]).map(w => {
                const wc = WEATHER_CFGS[w];
                return `<button class="opt-pill${w === this.selWeather ? ' active' : ''}" data-weather="${w}">${wc.icon}<br><span style="font-size:9px">${wc.name}</span></button>`;
              }).join('')}
            </div>
          </div>
          <div>
            <div class="opt-label">Time of Day</div>
            <div class="opt-pills" id="time-pills">
              ${(Object.keys(TIME_CFGS) as TimeOfDay[]).map(t => {
                const tc = TIME_CFGS[t];
                return `<button class="opt-pill${t === this.selTime ? ' active' : ''}" data-time="${t}">${tc.icon}<br><span style="font-size:9px">${tc.name}</span></button>`;
              }).join('')}
            </div>
          </div>
          <div class="env-hint" id="env-hint">${this.getEnvHint()}</div>
        </div>

        <div class="dm-panel" data-panel="diff">
          <div class="diff-grid">
            ${(Object.keys(DIFFICULTY_CFGS) as DifficultyLevel[]).map(d => {
              const dc = DIFFICULTY_CFGS[d];
              const sel = d === this.selDifficulty ? ' selected' : '';
              return `<div class="diff-card${sel}" data-diff="${d}" style="--dc:${dc.color}">
                <div class="diff-icon">${dc.icon}</div>
                <div class="diff-name" style="color:${dc.color}">${dc.name}</div>
                <div class="diff-desc">${dc.desc}</div>
                <div class="diff-stats">
                  <span class="diff-stat">Score: ${dc.scoreMultiplier}x</span>
                  <span class="diff-stat">Lives: ${dc.bonusLives >= 0 ? '+' : ''}${dc.bonusLives}</span>
                </div>
              </div>`;
            }).join('')}
          </div>
        </div>

        <div style="margin-top:16px;text-align:center;font-size:10px;color:rgba(255,255,255,0.18);font-family:monospace;letter-spacing:0.5px;">
          A/D or ←/→ to change lanes &nbsp;·&nbsp; Space to pause
        </div>

        <div style="display:flex;align-items:center;justify-content:space-between;margin-top:14px;gap:12px;">
          <div id="drift-hiscore" style="font-size:12px;color:rgba(255,255,255,0.25);font-weight:600;white-space:nowrap;"></div>
          <button id="drift-play" style="flex:1;padding:14px 0;font-size:15px;font-weight:800;border:none;
            background:linear-gradient(135deg,#6366f1,#ec4899);color:white;border-radius:12px;cursor:pointer;
            box-shadow:0 4px 20px rgba(99,102,241,0.3);transition:all 0.35s cubic-bezier(0.16,1,0.3,1);letter-spacing:1.5px;font-family:inherit;">PLAY</button>
        </div>

        <button id="drift-back" style="display:block;width:100%;margin-top:8px;padding:8px;font-size:11px;background:transparent;
          border:1px solid rgba(255,255,255,0.06);color:rgba(255,255,255,0.25);font-weight:600;border-radius:10px;cursor:pointer;transition:all 0.3s;font-family:inherit;">
          ← Back to Hub</button>
      </div>`;
    document.body.appendChild(menuEl);

    // ── Tab switching
    const tabs = menuEl.querySelectorAll<HTMLElement>('.dm-tab');
    const panels = menuEl.querySelectorAll<HTMLElement>('.dm-panel');
    const indicator = menuEl.querySelector<HTMLElement>('.dm-tab-indicator')!;
    tabs.forEach((tab, i) => {
      tab.addEventListener('click', () => {
        tabs.forEach(t => t.classList.remove('active'));
        panels.forEach(p => p.classList.remove('active'));
        tab.classList.add('active');
        const panel = menuEl.querySelector<HTMLElement>(`[data-panel="${tab.dataset['tab']}"]`);
        if (panel) panel.classList.add('active');
        indicator.style.left = `${(i / tabs.length) * 100}%`;
        indicator.style.width = `${100 / tabs.length}%`;
      });
    });

    // ── Wire vehicle selection
    menuEl.querySelectorAll<HTMLElement>('.vsel-card').forEach(card => {
      card.addEventListener('click', () => {
        this.selVehicle = card.dataset['vehicle'] as VehicleType;
        localStorage.setItem(LS_VEHICLE, this.selVehicle);
        menuEl.querySelectorAll('.vsel-card').forEach(c => c.classList.remove('selected'));
        card.classList.add('selected');
        this.rebuildVehicle();
      });
    });

    // ── Wire weather pills
    menuEl.querySelectorAll<HTMLElement>('[data-weather]').forEach(pill => {
      pill.addEventListener('click', () => {
        this.selWeather = pill.dataset['weather'] as WeatherType;
        localStorage.setItem(LS_WEATHER, this.selWeather);
        menuEl.querySelectorAll('[data-weather]').forEach(p => p.classList.remove('active'));
        pill.classList.add('active');
        this.applyWeatherConfig();
        const hint = menuEl.querySelector<HTMLElement>('#env-hint');
        if (hint) hint.textContent = this.getEnvHint();
      });
    });

    // ── Wire time pills
    menuEl.querySelectorAll<HTMLElement>('[data-time]').forEach(pill => {
      pill.addEventListener('click', () => {
        this.selTime = pill.dataset['time'] as TimeOfDay;
        localStorage.setItem(LS_TIME, this.selTime);
        menuEl.querySelectorAll('[data-time]').forEach(p => p.classList.remove('active'));
        pill.classList.add('active');
        this.applyTimeConfig();
        const hint = menuEl.querySelector<HTMLElement>('#env-hint');
        if (hint) hint.textContent = this.getEnvHint();
      });
    });

    // ── Wire difficulty cards
    menuEl.querySelectorAll<HTMLElement>('.diff-card').forEach(card => {
      card.addEventListener('click', () => {
        this.selDifficulty = card.dataset['diff'] as DifficultyLevel;
        localStorage.setItem(LS_DIFFICULTY, this.selDifficulty);
        menuEl.querySelectorAll('.diff-card').forEach(c => c.classList.remove('selected'));
        card.classList.add('selected');
      });
    });

    const hi = Storage.getHighScore('neon-drift');
    if (hi > 0) menuEl.querySelector<HTMLElement>('#drift-hiscore')!.textContent = `Best: ${hi.toLocaleString()}`;
    menuEl.querySelector('#drift-play')!.addEventListener('click', () => this.startGame());
    menuEl.querySelector('#drift-back')!.addEventListener('click', () => { window.location.href = '../index.html'; });

    // ── Game over overlay
    const goEl = document.createElement('div');
    goEl.id = 'drift-gameover';
    goEl.style.cssText = `position:fixed;inset:0;z-index:20;display:none;flex-direction:column;align-items:center;justify-content:center;
      font-family:'Inter','Segoe UI',system-ui,sans-serif;color:#e8edf2;background:rgba(10,18,28,0.92);backdrop-filter:blur(20px);`;
    goEl.innerHTML = `
      <div style="font-size:48px;margin-bottom:10px;filter:drop-shadow(0 4px 12px rgba(0,0,0,0.4));">💥</div>
      <div style="font-size:36px;font-weight:900;background:linear-gradient(135deg,#ef4444,#ec4899);-webkit-background-clip:text;-webkit-text-fill-color:transparent;margin-bottom:10px;">GAME OVER</div>
      <div style="font-size:32px;font-weight:800;margin-bottom:6px;color:#fff;"><span id="go-dist">0</span>m</div>
      <div style="font-size:15px;color:rgba(255,255,255,0.4);margin-bottom:6px;">Coins: <span id="go-coins" style="color:rgba(255,255,255,0.6);font-weight:600;">0</span></div>
      <div id="go-new-best" style="font-size:14px;color:#ffd700;font-weight:700;margin-bottom:28px;display:none;">🏆 NEW RECORD!</div>
      <div style="display:flex;gap:12px;">
        <button id="drift-retry" style="padding:14px 36px;font-size:15px;font-weight:700;border:none;
          background:linear-gradient(135deg,#6366f1,#ec4899);color:white;border-radius:14px;cursor:pointer;
          box-shadow:0 4px 20px rgba(99,102,241,0.3);transition:all 0.3s;">PLAY AGAIN</button>
        <button id="drift-home" style="padding:14px 36px;font-size:15px;font-weight:600;
          background:rgba(255,255,255,0.06);border:1px solid rgba(255,255,255,0.1);color:rgba(255,255,255,0.5);
          border-radius:14px;cursor:pointer;transition:all 0.3s;">HUB</button>
      </div>`;
    document.body.appendChild(goEl);
    goEl.querySelector('#drift-retry')!.addEventListener('click', () => { goEl.style.display = 'none'; this.startGame(); });
    goEl.querySelector('#drift-home')!.addEventListener('click', async () => { await this.fade.fadeOut(); window.location.href = '../index.html'; });

    // ── Pause overlay
    const pauseEl = document.createElement('div');
    pauseEl.id = 'drift-pause';
    pauseEl.style.cssText = `position:fixed;inset:0;z-index:20;display:none;flex-direction:column;align-items:center;justify-content:center;
      font-family:'Inter','Segoe UI',system-ui,sans-serif;color:#e8edf2;background:rgba(10,18,28,0.85);backdrop-filter:blur(12px);cursor:pointer;
      animation:pauseIn 0.25s ease both;`;
    pauseEl.innerHTML = `
      <style>@keyframes pauseIn{from{opacity:0}to{opacity:1}}</style>
      <div style="width:64px;height:64px;border-radius:50%;background:rgba(255,255,255,0.08);display:flex;align-items:center;
        justify-content:center;margin-bottom:20px;border:2px solid rgba(255,255,255,0.12);">
        <div style="display:flex;gap:6px;">
          <div style="width:6px;height:24px;border-radius:3px;background:rgba(255,255,255,0.7);"></div>
          <div style="width:6px;height:24px;border-radius:3px;background:rgba(255,255,255,0.7);"></div>
        </div>
      </div>
      <div style="font-size:28px;font-weight:800;letter-spacing:2px;margin-bottom:6px;">PAUSED</div>
      <div style="font-size:13px;color:rgba(255,255,255,0.35);margin-bottom:32px;">Tap anywhere or press Space to resume</div>
      <div style="display:flex;gap:12px;">
        <button id="pause-resume" style="padding:12px 32px;font-size:14px;font-weight:700;border:none;
          background:linear-gradient(135deg,#6366f1,#ec4899);color:white;border-radius:12px;cursor:pointer;
          box-shadow:0 4px 16px rgba(99,102,241,0.3);transition:all 0.3s;letter-spacing:0.5px;">RESUME</button>
        <button id="pause-quit" style="padding:12px 32px;font-size:14px;font-weight:600;
          background:rgba(255,255,255,0.06);border:1px solid rgba(255,255,255,0.1);color:rgba(255,255,255,0.5);
          border-radius:12px;cursor:pointer;transition:all 0.3s;">QUIT</button>
      </div>`;
    document.body.appendChild(pauseEl);
    pauseEl.addEventListener('click', (e) => {
      if (e.target === pauseEl) this.resumeGame();
    });
    pauseEl.querySelector('#pause-resume')!.addEventListener('click', () => this.resumeGame());
    pauseEl.querySelector('#pause-quit')!.addEventListener('click', async () => {
      Music.stop();
      await this.fade.fadeOut();
      window.location.href = '../index.html';
    });
  }

  private bindInput(): void {
    window.addEventListener('keydown', (e) => {
      // Space or Escape toggles pause
      if (e.key === ' ' || e.key === 'Escape') {
        e.preventDefault();
        if (this.state === 'playing') this.pauseGame();
        else if (this.state === 'paused') this.resumeGame();
        return;
      }
      if (this.state !== 'playing') return;
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') this.changeLane(-1);
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') this.changeLane(1);
    });
    let touchX = 0;
    let touchY = 0;
    window.addEventListener('touchstart', (e) => {
      touchX = e.touches[0].clientX;
      touchY = e.touches[0].clientY;
    }, { passive: true });
    window.addEventListener('touchend', (e) => {
      const dx = e.changedTouches[0].clientX - touchX;
      const dy = e.changedTouches[0].clientY - touchY;
      const isTap = Math.abs(dx) < 15 && Math.abs(dy) < 15;

      if (isTap && this.state === 'playing') {
        this.pauseGame();
        return;
      }
      if (this.state !== 'playing') return;
      if (Math.abs(dx) > 40) this.changeLane(dx > 0 ? 1 : -1);
    }, { passive: true });
  }

  private changeLane(dir: number): void {
    const nl = Math.max(-1, Math.min(1, this.targetLane + dir)) as Lane;
    if (nl !== this.targetLane) {
      this.targetLane = nl;
      SFX.uiClick();
    }
  }

  // ─── GAME FLOW ────────────────────────────────────────────
  private showMenu(): void {
    this.state = 'menu';
    document.getElementById('drift-menu')!.style.display = 'flex';
  }

  private pauseGame(): void {
    if (this.state !== 'playing') return;
    this.state = 'paused';
    document.getElementById('drift-pause')!.style.display = 'flex';
    if (Music.currentTrack) Music.currentTrack.setTempo(0);
  }

  private resumeGame(): void {
    if (this.state !== 'paused') return;
    this.state = 'playing';
    document.getElementById('drift-pause')!.style.display = 'none';
    if (Music.currentTrack) Music.currentTrack.setTempo(120 * (this.speed / this.getDifficultyCfg().baseSpeed));
  }

  private getDifficultyCfg(): DifficultyConfig { return DIFFICULTY_CFGS[this.selDifficulty]; }

  private getEnvHint(): string {
    const w = WEATHER_CFGS[this.selWeather].name;
    const t = TIME_CFGS[this.selTime].name;
    const hints: Record<string, string> = {
      'Clear+Day': 'Bright skies, perfect visibility',
      'Clear+Sunset': 'Warm golden light, long shadows',
      'Clear+Night': 'Starry skies, neon reflections',
      'Rain+Day': 'Wet roads, reduced visibility',
      'Rain+Sunset': 'Moody storm at dusk',
      'Rain+Night': 'Neon-soaked rainy streets',
      'Snow+Day': 'Winter wonderland, soft light',
      'Snow+Sunset': 'Golden snowfall at dusk',
      'Snow+Night': 'Peaceful snowy night drive',
      'Fog+Day': 'Thick haze, mysterious atmosphere',
      'Fog+Sunset': 'Eerie fog lit by sunset',
      'Fog+Night': 'Zero visibility, hardcore mode',
    };
    return hints[`${w}+${t}`] || `${w} ${t.toLowerCase()}`;
  }

  private startGame(): void {
    const cfg = this.getVehicleCfg();
    const diff = this.getDifficultyCfg();
    this.state = 'playing';
    document.getElementById('drift-menu')!.style.display = 'none';
    document.getElementById('drift-gameover')!.style.display = 'none';

    this.speed = diff.baseSpeed;
    this.distance = 0;
    this.score = 0;
    this.lives = Math.max(1, cfg.lives + diff.bonusLives);
    this.invincibleTimer = 0;
    this.targetLane = 0;
    this.carX = 0;
    this.carTilt = 0;
    this.obstacleTimer = 0;
    this.powerUpTimer = 0;
    this.coinTimer = 0;
    this.shieldActive = false;
    this.magnetActive = false;
    this.slowmoActive = false;
    this.collectionCount = 0;
    this.milestoneNext = 500;

    this.obstacles.forEach(o => this.sm.scene.remove(o.mesh));
    this.obstacles = [];
    this.powerUps.forEach(p => this.sm.scene.remove(p.mesh));
    this.powerUps = [];
    this.coins.forEach(c => this.sm.scene.remove(c.mesh));
    this.coins = [];
    this.speedLines.forEach(s => this.sm.scene.remove(s.mesh));
    this.speedLines = [];

    this.hud.setScore(0);
    this.hud.setLives(this.lives);
    const mood = settings.get('gameMusicMood')['neon-drift'] || 'default';
    Music.playMood(mood, 'neon-drift');
    Storage.incrementGamesPlayed('neon-drift');

    if (!localStorage.getItem('neonDrift_seenTutorial')) {
      localStorage.setItem('neonDrift_seenTutorial', '1');
      this.showTutorialOverlay();
    }
  }

  private showTutorialOverlay(): void {
    const el = document.createElement('div');
    el.style.cssText = `position:fixed;inset:0;z-index:25;display:flex;flex-direction:column;align-items:center;justify-content:center;
      pointer-events:none;font-family:'Inter',system-ui,sans-serif;animation:tutIn 0.4s ease both;`;
    el.innerHTML = `
      <style>
        @keyframes tutIn{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:translateY(0)}}
        @keyframes tutOut{from{opacity:1}to{opacity:0;transform:translateY(-10px)}}
      </style>
      <div style="background:rgba(0,0,0,0.6);backdrop-filter:blur(8px);border-radius:16px;padding:20px 32px;text-align:center;
        border:1px solid rgba(255,255,255,0.08);max-width:340px;">
        <div style="font-size:14px;font-weight:700;color:#fff;margin-bottom:8px;">Dodge traffic, collect coins, grab power-ups</div>
        <div style="font-size:12px;color:rgba(255,255,255,0.4);font-family:monospace;">A/D or ←/→ to switch lanes</div>
      </div>`;
    document.body.appendChild(el);
    setTimeout(() => { el.style.animation = 'tutOut 0.5s ease forwards'; }, 2500);
    setTimeout(() => { el.remove(); }, 3000);
  }

  private hitObstacle(): void {
    if (this.invincibleTimer > 0) return;

    if (this.shieldActive) {
      this.shieldActive = false;
      (this.shieldMesh.material as THREE.MeshStandardMaterial).opacity = 0;
      this.shake.shake(0.2);
      this.hud.showMessage('Shield broke!', 1000);
      this.invincibleTimer = 0.5;
      return;
    }

    this.lives--;
    this.hud.setLives(this.lives);
    this.shake.shake(0.6);
    this.invincibleTimer = 2.0;

    this.carGlow.color.set(0xff0000);
    setTimeout(() => this.carGlow.color.set(this.getVehicleCfg().color), 300);

    this.particles.emit({
      count: 30,
      position: this.car.position.clone().add(new THREE.Vector3(0, 0.5, 0)),
      velocity: new THREE.Vector3(0, 3, 0),
      velocitySpread: new THREE.Vector3(4, 4, 4),
      lifetime: 0.8, lifetimeSpread: 0.3,
      sizeStart: 0.12, sizeEnd: 0,
      colorStart: 0xff4444, colorEnd: 0xffaa00,
      gravity: -8,
    });

    SFX.driftCrash();

    if (this.lives <= 0) {
      this.gameOver();
    } else {
      this.hud.showMessage(`💔 ${this.lives} lives left!`, 1500);
    }
  }

  private gameOver(): void {
    this.state = 'gameover';
    SFX.driftCrash();
    this.shake.shake(0.8);
    Music.stop();

    const dist = Math.floor(this.distance * this.getDifficultyCfg().scoreMultiplier);
    const isNewBest = Storage.setHighScore('neon-drift', dist);
    checkAchievement('drift_km1', dist >= 1000);

    const go = document.getElementById('drift-gameover')!;
    go.style.display = 'flex';
    go.querySelector<HTMLElement>('#go-dist')!.textContent = dist.toString();
    go.querySelector<HTMLElement>('#go-coins')!.textContent = this.collectionCount.toString();
    go.querySelector<HTMLElement>('#go-new-best')!.style.display = isNewBest ? 'block' : 'none';
  }

  private activatePowerUp(type: PowerUpType): void {
    const diff = this.getDifficultyCfg();
    SFX.driftCollect();
    this.collectionCount++;
    checkAchievement('drift_powerup10', this.collectionCount >= 10);
    if (type === 'shield') {
      this.shieldActive = true; this.shieldTimer = diff.shieldDuration;
      (this.shieldMesh.material as THREE.MeshStandardMaterial).opacity = 0.25;
      this.hud.showMessage('🛡️ SHIELD!', 1500);
    } else if (type === 'slowmo') {
      this.slowmoActive = true; this.slowmoTimer = diff.slowmoDuration;
      this.hud.showMessage('⏱️ SLOW MO!', 1500);
    } else {
      this.magnetActive = true; this.magnetTimer = diff.magnetDuration;
      this.hud.showMessage('🧲 MAGNET!', 1500);
    }
  }

  // ─── UPDATE ───────────────────────────────────────────────
  private tick(dt: number): void {
    this.time += dt;
    this.skyUniforms.time.value = this.time;

    if (this.state === 'paused') {
      // Frozen — just keep rendering the scene as-is
      this.shake.update(dt, this.sm.camera);
      return;
    }

    if (this.state !== 'playing') {
      this.car.position.y = Math.sin(this.time * 1.5) * 0.03;
      this.shake.update(dt, this.sm.camera);
      this.updateWeatherParticles(dt);
      return;
    }

    const cfg = this.getVehicleCfg();
    const diff = this.getDifficultyCfg();
    const eDt = this.slowmoActive ? dt * 0.4 : dt;
    if (this.invincibleTimer > 0) this.invincibleTimer -= dt;

    this.speed = diff.baseSpeed + Math.min(this.distance * diff.speedRamp, diff.maxSpeedBonus);
    this.distance += this.speed * eDt;
    this.score = Math.floor(this.distance * diff.scoreMultiplier);
    this.hud.setScore(this.score);

    if (this.score >= this.milestoneNext) {
      this.milestoneNext += 500;
      this.hud.showMessage(`🎉 ${this.score}m!`, 2000);
      this.particles.emit({
        count: 40,
        position: new THREE.Vector3(this.carX, 1, -2),
        velocity: new THREE.Vector3(0, 4, -3),
        velocitySpread: new THREE.Vector3(5, 3, 3),
        lifetime: 1.0, lifetimeSpread: 0.3,
        sizeStart: 0.1, sizeEnd: 0,
        colorStart: 0xf59e0b, colorEnd: 0xec4899,
        gravity: -5,
      });
    }

    // Lane change — uses vehicle-specific lane speed
    const targetX = LANES[this.targetLane + 1];
    const prevX = this.carX;
    this.carX = lerp(this.carX, targetX, 1 - Math.exp(-cfg.laneSpeed * dt));
    this.car.position.x = this.carX;

    const moveDir = this.carX - prevX;
    this.carTilt = lerp(this.carTilt, -moveDir * 8, 1 - Math.exp(-8 * dt));
    this.car.rotation.z = this.carTilt * 0.5;
    this.car.rotation.y = Math.PI + this.carTilt * 0.15;

    this.carBob = Math.sin(this.time * 6) * 0.015 + Math.sin(this.time * 2.3) * 0.01;
    this.car.position.y = this.carBob;

    if (this.invincibleTimer > 0) {
      this.car.visible = Math.floor(this.time * 15) % 2 === 0;
    } else {
      this.car.visible = true;
    }

    // Road movement
    this.roadSegs.forEach(g => {
      g.position.z += this.speed * eDt;
      if (g.position.z > DESPAWN_Z + ROAD_LEN) g.position.z -= NUM_SEGS * ROAD_LEN;
    });

    // Scenery
    const moveScenery = (arr: THREE.Group[]) => {
      arr.forEach(s => {
        s.position.z += this.speed * eDt;
        if (s.position.z > 20) s.position.z = SPAWN_Z - randomFloat(0, 30);
      });
    };
    moveScenery(this.sceneryL);
    moveScenery(this.sceneryR);

    // Spawn obstacles
    this.obstacleTimer += eDt;
    const spawnRate = Math.max(diff.obstacleFloor, diff.obstacleStart - this.distance * diff.obstacleRampRate);
    if (this.obstacleTimer >= spawnRate) {
      this.obstacleTimer = 0;
      this.spawnObstacle();
      const blocked = this.getNearbyBlockedLanes(SPAWN_Z, 18);
      const allLanes: Lane[] = [-1, 0, 1];
      const freeLanes = allLanes.filter(l => !blocked.has(l));
      if (this.distance > diff.doubleObstacleAfter && Math.random() < diff.doubleObstacleChance && freeLanes.length >= 2) {
        const lane2 = freeLanes[randomInt(0, freeLanes.length - 1)];
        this.spawnObstacleInLane(lane2);
      }
      // Triple: stagger the 3rd obstacle further back so there's always a gap to thread through
      if (blocked.size >= 2 && this.distance > diff.tripleObstacleAfter && Math.random() < diff.tripleObstacleChance) {
        const staggerFree = this.getNearbyBlockedLanes(SPAWN_Z - 14, 10);
        const staggerLanes = allLanes.filter(l => !staggerFree.has(l));
        if (staggerLanes.length >= 2) {
          const lane3 = staggerLanes[randomInt(0, staggerLanes.length - 1)];
          this.spawnObstacleInLane(lane3, SPAWN_Z - 14);
        }
      }
    }

    // Spawn coins
    this.coinTimer += eDt;
    if (this.coinTimer >= diff.coinInterval) {
      this.coinTimer = 0;
      this.spawnCoinRow();
    }

    // Spawn power-ups
    this.powerUpTimer += eDt;
    if (this.powerUpTimer >= diff.powerUpInterval) {
      this.powerUpTimer = 0;
      this.spawnPowerUp();
    }

    // Speed lines
    if (this.speed > 35 && Math.random() < 0.3) {
      const slMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.15 });
      const sl = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.02, 3 + this.speed * 0.1), slMat);
      sl.position.set(randomFloat(-6, 6), randomFloat(0.5, 3), -20);
      this.sm.scene.add(sl);
      this.speedLines.push({ mesh: sl, z: -20, x: sl.position.x });
    }
    for (let i = this.speedLines.length - 1; i >= 0; i--) {
      const sl = this.speedLines[i];
      sl.z += this.speed * eDt * 1.5;
      sl.mesh.position.z = sl.z;
      if (sl.z > 15) { this.sm.scene.remove(sl.mesh); this.speedLines.splice(i, 1); }
    }

    // Move obstacles + collision (uses vehicle hitbox width)
    const hitW = cfg.hitboxW;
    for (let i = this.obstacles.length - 1; i >= 0; i--) {
      const o = this.obstacles[i];
      o.z += this.speed * eDt;
      o.mesh.position.z = o.z;
      const ind = o.mesh.children[2];
      if (ind) ind.position.y = 1.5 + Math.sin(this.time * 8) * 0.15;

      if (o.z > DESPAWN_Z) { this.sm.scene.remove(o.mesh); this.obstacles.splice(i, 1); continue; }
      const dx = Math.abs(this.carX - LANES[o.lane + 1]);
      if (dx < hitW && Math.abs(o.z) < 2.0) {
        this.sm.scene.remove(o.mesh);
        this.obstacles.splice(i, 1);
        this.hitObstacle();
        if (this.state !== 'playing') return;
      }
    }

    // Move coins
    for (let i = this.coins.length - 1; i >= 0; i--) {
      const c = this.coins[i];
      c.z += this.speed * eDt;
      c.mesh.position.z = c.z;
      c.mesh.rotation.z += dt * 4;
      c.mesh.position.y = 0.8 + Math.sin(this.time * 5 + i) * 0.08;

      if (c.z > DESPAWN_Z) { this.sm.scene.remove(c.mesh); this.coins.splice(i, 1); continue; }
      if (this.magnetActive) c.mesh.position.x = lerp(c.mesh.position.x, this.carX, 0.15);

      const dx = Math.abs(this.carX - c.mesh.position.x);
      if (!c.collected && dx < 1.3 && Math.abs(c.z) < 1.5) {
        c.collected = true;
        this.score += diff.coinValue;
        this.collectionCount++;
        SFX.driftCollect();
        this.particles.emit({
          count: 8,
          position: c.mesh.position.clone(),
          velocity: new THREE.Vector3(0, 2, 0),
          velocitySpread: new THREE.Vector3(1, 1, 1),
          lifetime: 0.4, lifetimeSpread: 0.1,
          sizeStart: 0.08, sizeEnd: 0,
          colorStart: 0xf59e0b, colorEnd: 0xffffff,
          gravity: -3,
        });
        this.sm.scene.remove(c.mesh);
        this.coins.splice(i, 1);
      }
    }

    // Move power-ups
    for (let i = this.powerUps.length - 1; i >= 0; i--) {
      const p = this.powerUps[i];
      p.z += this.speed * eDt;
      p.mesh.position.z = p.z;
      p.mesh.rotation.y += dt * 3;
      p.mesh.rotation.x += dt * 1.5;
      p.mesh.position.y = 1.2 + Math.sin(this.time * 3 + i) * 0.2;

      if (p.z > DESPAWN_Z) { this.sm.scene.remove(p.mesh); this.powerUps.splice(i, 1); continue; }
      if (this.magnetActive) p.mesh.position.x = lerp(p.mesh.position.x, this.carX, 0.1);
      const dx = Math.abs(this.carX - p.mesh.position.x);
      if (dx < 1.3 && Math.abs(p.z) < 1.5) {
        this.activatePowerUp(p.type);
        this.sm.scene.remove(p.mesh);
        this.powerUps.splice(i, 1);
      }
    }

    // Power-up timers
    if (this.shieldActive) {
      this.shieldTimer -= dt;
      (this.shieldMesh.material as THREE.MeshStandardMaterial).opacity = 0.25 * Math.max(0, this.shieldTimer / diff.shieldDuration);
      this.shieldMesh.rotation.y += dt * 2;
      if (this.shieldTimer <= 0) { this.shieldActive = false; (this.shieldMesh.material as THREE.MeshStandardMaterial).opacity = 0; }
    }
    if (this.slowmoActive) { this.slowmoTimer -= dt; if (this.slowmoTimer <= 0) this.slowmoActive = false; }
    if (this.magnetActive) { this.magnetTimer -= dt; if (this.magnetTimer <= 0) this.magnetActive = false; }

    // Exhaust particles
    if (settings.particleMultiplier > 0.2) {
      this.particles.emit({
        count: 2,
        position: new THREE.Vector3(this.carX, 0.2, 1.3),
        velocity: new THREE.Vector3(0, 0.3, 2.5),
        velocitySpread: new THREE.Vector3(0.15, 0.15, 0.3),
        lifetime: 0.35, lifetimeSpread: 0.1,
        sizeStart: 0.05, sizeEnd: 0,
        colorStart: this.getVehicleCfg().color, colorEnd: this.getVehicleCfg().accentColor,
        gravity: 0,
      });
    }
    this.particles.update(dt, 0);

    // Weather particles
    this.updateWeatherParticles(dt);

    // Camera
    const camX = lerp(this.sm.camera.position.x, this.carX * 0.35 + Math.sin(this.time * 0.7) * 0.15, 0.08);
    const camY = lerp(this.sm.camera.position.y, 5.5 + Math.sin(this.time * 0.5) * 0.1, 0.05);
    this.sm.camera.position.set(camX, camY, 11);
    this.sm.camera.lookAt(this.carX * 0.2, 1.5, -25);
    this.shake.update(dt, this.sm.camera);

    if (Music.currentTrack && this.time % 5 < eDt) {
      Music.currentTrack.setTempo(120 * (this.speed / diff.baseSpeed));
    }

    this.fps.update(this.engine.fps);
  }

  // ─── RENDER ───────────────────────────────────────────────
  private draw(): void {
    if (settings.get('postProcessing')) this.post.render();
    else this.sm.render();
  }
}

window.addEventListener('DOMContentLoaded', () => { new NeonDriftGame(); });
