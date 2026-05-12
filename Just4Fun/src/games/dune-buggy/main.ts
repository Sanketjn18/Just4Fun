import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { SceneManager } from '@shared/scene-manager';
import { GameEngine } from '@shared/engine';
import { Storage } from '@shared/storage';
import { settings } from '@shared/settings';
import { Music } from '@shared/music';
import { SFX } from '@shared/audio';
import { FadeTransition, CameraShake } from '@shared/transitions';
import { createSettingsUI, showAchievementToast, createHUD } from '@shared/settings-ui';
import { checkAchievement, onAchievementUnlocked } from '@shared/unlockables';
import { lerp, clamp, randomFloat } from '@shared/utils';

// ─── Types ─────────────────────────────────────────────────
type GameState = 'menu' | 'playing' | 'paused' | 'gameover';
type VehicleType = 'buggy' | 'truck' | 'bike';

interface VehicleConfig {
  name: string; icon: string; desc: string;
  mass: number; chassisW: number; chassisH: number; chassisL: number;
  wheelRadius: number; wheelCount: number;
  suspensionStiffness: number; dampingRelaxation: number; dampingCompression: number;
  frictionSlip: number; rollInfluence: number;
  maxForce: number; maxBrake: number; maxSpeed: number;
  fuelRate: number; color: number; accentColor: number;
}

interface BiomeConfig {
  name: string; groundColor: number;
  skyTop: number; skyBottom: number;
  fogColor: number; fogNear: number; fogFar: number;
  ambientIntensity: number; sunColor: number; sunIntensity: number;
}

interface TerrainChunk {
  startX: number; endX: number;
  mesh: THREE.Mesh; body: CANNON.Body;
  decorations: THREE.Object3D[];
  collectibles: Collectible[];
}

interface Collectible {
  type: 'coin' | 'fuel';
  mesh: THREE.Object3D;
  baseY: number;
  collected: boolean;
}

// ─── Vehicle Configs ───────────────────────────────────────
const VEHICLES: Record<VehicleType, VehicleConfig> = {
  buggy: {
    name: 'Dune Buggy', icon: '🏎️', desc: 'Balanced all-rounder',
    mass: 150, chassisW: 1.0, chassisH: 0.35, chassisL: 2.0,
    wheelRadius: 0.4, wheelCount: 4,
    suspensionStiffness: 35, dampingRelaxation: 2.5, dampingCompression: 4.6,
    frictionSlip: 1.8, rollInfluence: 0.01, maxForce: 800, maxBrake: 30, maxSpeed: 35,
    fuelRate: 1.0, color: 0xe67e22, accentColor: 0xf39c12,
  },
  truck: {
    name: 'Monster Truck', icon: '🚛', desc: 'Heavy & stable',
    mass: 300, chassisW: 1.4, chassisH: 0.5, chassisL: 2.6,
    wheelRadius: 0.6, wheelCount: 4,
    suspensionStiffness: 25, dampingRelaxation: 2.8, dampingCompression: 5.0,
    frictionSlip: 2.2, rollInfluence: 0.005, maxForce: 1200, maxBrake: 50, maxSpeed: 28,
    fuelRate: 1.5, color: 0x2ecc71, accentColor: 0x27ae60,
  },
  bike: {
    name: 'Dirt Bike', icon: '🏍️', desc: 'Fast & light, tippy!',
    mass: 80, chassisW: 0.4, chassisH: 0.3, chassisL: 1.6,
    wheelRadius: 0.38, wheelCount: 2,
    suspensionStiffness: 40, dampingRelaxation: 2.2, dampingCompression: 3.8,
    frictionSlip: 1.4, rollInfluence: 0.02, maxForce: 550, maxBrake: 20, maxSpeed: 42,
    fuelRate: 0.6, color: 0xe74c3c, accentColor: 0xc0392b,
  },
};

// ─── Biome Configs ─────────────────────────────────────────
const BIOMES: BiomeConfig[] = [
  { name: 'Desert', groundColor: 0xd2a679, skyTop: 0x4a90d9, skyBottom: 0xc9d6e5, fogColor: 0xd4c5a0, fogNear: 50, fogFar: 150, ambientIntensity: 0.7, sunColor: 0xfff4e0, sunIntensity: 1.2 },
  { name: 'Grassland', groundColor: 0x5a8f3c, skyTop: 0x3a7bd5, skyBottom: 0xa8d0e6, fogColor: 0x8cb870, fogNear: 60, fogFar: 160, ambientIntensity: 0.6, sunColor: 0xffffff, sunIntensity: 1.0 },
  { name: 'Snow', groundColor: 0xe8e8ef, skyTop: 0x8899aa, skyBottom: 0xc5c8cf, fogColor: 0xccd0d8, fogNear: 40, fogFar: 120, ambientIntensity: 0.8, sunColor: 0xdde4f0, sunIntensity: 0.7 },
  { name: 'Volcanic', groundColor: 0x3d2b2b, skyTop: 0x2a1010, skyBottom: 0x8b3a1a, fogColor: 0x4a2020, fogNear: 35, fogFar: 100, ambientIntensity: 0.4, sunColor: 0xff6633, sunIntensity: 0.8 },
];

const BIOME_DISTANCE = 500;
const CHUNK_SIZE = 60;
const TERRAIN_DEPTH = 10;
const TERRAIN_RES_X = 60;
const ELEM_SIZE = CHUNK_SIZE / TERRAIN_RES_X; // 1 unit per sample
const TERRAIN_RES_Z = Math.round(TERRAIN_DEPTH / ELEM_SIZE);

function terrainHeight(x: number, difficulty: number): number {
  const d = 1 + difficulty * 0.2;
  return Math.sin(x * 0.018) * 6 * d
    + Math.sin(x * 0.04 + 1.3) * 3 * d
    + Math.sin(x * 0.09 + 2.7) * 0.8 * d
    + Math.sin(x * 0.006) * 9;
}

// ─── Main Game ─────────────────────────────────────────────
class DuneBuggyGame {
  private sm: SceneManager;
  private engine: GameEngine;
  private world!: CANNON.World;
  private vehicle!: CANNON.RaycastVehicle;
  private chassisBody!: CANNON.Body;
  private chassisMesh!: THREE.Group;
  private wheelMeshes: THREE.Object3D[] = [];
  private fade: FadeTransition;
  private shake: CameraShake;
  private hud!: ReturnType<typeof createHUD>;
  private skyMesh!: THREE.Mesh;

  private state: GameState = 'menu';
  private selVehicle: VehicleType = 'buggy';
  private distance = 0;
  private coins = 0;
  private fuel = 100;
  private flipsInRun = 0;
  private speed = 0;

  private chunks: TerrainChunk[] = [];
  private nextChunkX = -60;

  private airborne = false;
  private airTime = 0;
  private totalRotation = 0;
  private lastAngle = 0;
  private wasAirborne = false;
  private crashTimer = 0;

  private skyMat!: THREE.ShaderMaterial;
  private ambientLight!: THREE.AmbientLight;
  private sunLight!: THREE.DirectionalLight;

  private dustParticles!: THREE.Points;
  private dustGeo!: THREE.BufferGeometry;
  private dustPositions!: Float32Array;
  private dustVelocities: { x: number; y: number; z: number; life: number }[] = [];

  private menuEl!: HTMLElement;
  private pauseEl!: HTMLElement;
  private gameOverEl!: HTMLElement;
  private distanceEl!: HTMLElement;
  private fuelBarEl!: HTMLElement;
  private fuelFillEl!: HTMLElement;
  private coinsEl!: HTMLElement;
  private speedEl!: HTMLElement;
  private trickEl!: HTMLElement;

  private keys: Record<string, boolean> = {};

  private coinGeo!: THREE.TorusGeometry;
  private coinMat!: THREE.MeshStandardMaterial;
  private fuelGeo!: THREE.CylinderGeometry;
  private fuelMat!: THREE.MeshStandardMaterial;

  private groundMaterial!: CANNON.Material;
  private wheelMaterial!: CANNON.Material;
  private bgLayers: { mesh: THREE.Mesh; z: number; parallax: number }[] = [];

  private elapsed = 0;

  constructor() {
    this.sm = new SceneManager({ fov: 55, far: 300, antialias: true });
    this.engine = new GameEngine();
    this.fade = new FadeTransition(0.4);
    this.shake = new CameraShake();
    this.shake.setEnabled(settings.get('screenShake'));
    settings.onChange(s => this.shake.setEnabled(s.screenShake));

    this.loadPreferences();
    this.initScene();
    this.initPhysics();
    this.initSharedGeometry();
    this.initDust();
    this.buildUI();
    this.bindInput();

    this.hud = createHUD('dune-buggy');

    this.engine.onUpdate((dt) => this.tick(dt));
    this.engine.onRender(() => {
      this.shake.update(1 / 60, this.sm.camera);
      this.sm.render();
    });
    this.engine.start();
    this.fade.fadeIn();

    onAchievementUnlocked((a) => showAchievementToast(a.title, a.description, a.icon));
    createSettingsUI('dune-buggy', { sections: ['audio'] });
  }

  private loadPreferences(): void {
    const saved = Storage.get<string>('dunebuggy_vehicle', 'buggy');
    if (saved in VEHICLES) this.selVehicle = saved as VehicleType;
  }
  private savePreferences(): void { Storage.set('dunebuggy_vehicle', this.selVehicle); }

  // ─── Scene ─────────────────────────────────────────────
  private initScene(): void {
    this.sm.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.sm.renderer.toneMappingExposure = 1.2;
    this.sm.scene.background = new THREE.Color(BIOMES[0].skyBottom);

    this.skyMat = new THREE.ShaderMaterial({
      uniforms: {
        topColor: { value: new THREE.Color(BIOMES[0].skyTop) },
        bottomColor: { value: new THREE.Color(BIOMES[0].skyBottom) },
      },
      vertexShader: `varying vec3 vPos;
        void main(){
          vPos = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `uniform vec3 topColor; uniform vec3 bottomColor; varying vec3 vPos;
        void main(){
          float h = normalize(vPos).y * 0.5 + 0.5;
          gl_FragColor = vec4(mix(bottomColor, topColor, h), 1.0);
        }`,
      side: THREE.BackSide,
      depthWrite: false,
    });
    const skyGeo = new THREE.SphereGeometry(180, 16, 12);
    this.skyMesh = new THREE.Mesh(skyGeo, this.skyMat);
    this.sm.scene.add(this.skyMesh);

    this.sm.scene.fog = new THREE.Fog(BIOMES[0].fogColor, BIOMES[0].fogNear, BIOMES[0].fogFar);

    this.ambientLight = new THREE.AmbientLight(0xffffff, BIOMES[0].ambientIntensity);
    this.sm.scene.add(this.ambientLight);

    this.sunLight = new THREE.DirectionalLight(BIOMES[0].sunColor, BIOMES[0].sunIntensity);
    this.sunLight.position.set(30, 50, 20);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 1;
    this.sunLight.shadow.camera.far = 150;
    this.sunLight.shadow.camera.left = -50;
    this.sunLight.shadow.camera.right = 50;
    this.sunLight.shadow.camera.top = 50;
    this.sunLight.shadow.camera.bottom = -50;
    this.sm.scene.add(this.sunLight);
    this.sm.scene.add(this.sunLight.target);

    // Background mountain layers (parallax via updateCamera)
    this.bgLayers = [];
    const layerConfigs = [
      { z: -80, height: 35, color: 0x8a7050, y: -12 },
      { z: -55, height: 25, color: 0x7a6040, y: -10 },
      { z: -35, height: 18, color: 0x6a5030, y: -8 },
    ];
    for (const lc of layerConfigs) {
      const shape = new THREE.Shape();
      const w = 600;
      shape.moveTo(-w / 2, 0);
      for (let x = -w / 2; x <= w / 2; x += 5) {
        const h = lc.height + Math.sin(x * 0.015) * lc.height * 0.4
          + Math.sin(x * 0.035 + 2) * lc.height * 0.2
          + Math.sin(x * 0.008) * lc.height * 0.3;
        shape.lineTo(x, Math.max(0, h));
      }
      shape.lineTo(w / 2, 0);
      shape.lineTo(-w / 2, 0);
      const geo = new THREE.ShapeGeometry(shape);
      const mat = new THREE.MeshBasicMaterial({ color: lc.color, fog: true });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(0, lc.y, lc.z);
      this.sm.scene.add(mesh);
      this.bgLayers.push({ mesh, z: lc.z, parallax: Math.abs(lc.z) / 100 });
    }

    this.sm.camera.position.set(0, 6, 10);
    this.sm.camera.lookAt(0, 3, 0);
  }

  // ─── Physics ───────────────────────────────────────────
  private initPhysics(): void {
    this.world = new CANNON.World({ gravity: new CANNON.Vec3(0, -15, 0) });
    this.world.broadphase = new CANNON.SAPBroadphase(this.world);
    this.world.defaultContactMaterial.friction = 0.3;

    this.groundMaterial = new CANNON.Material('ground');
    this.wheelMaterial = new CANNON.Material('wheel');
    this.world.addContactMaterial(new CANNON.ContactMaterial(this.wheelMaterial, this.groundMaterial, {
      friction: 0.6, restitution: 0.2,
    }));
  }

  private terrainTexture!: THREE.CanvasTexture;

  private initSharedGeometry(): void {
    this.coinGeo = new THREE.TorusGeometry(0.35, 0.1, 8, 16);
    this.coinMat = new THREE.MeshStandardMaterial({ color: 0xffd700, metalness: 0.7, roughness: 0.25, emissive: 0xffa000, emissiveIntensity: 0.3 });
    this.fuelGeo = new THREE.CylinderGeometry(0.25, 0.25, 0.6, 8);
    this.fuelMat = new THREE.MeshStandardMaterial({ color: 0xe74c3c, metalness: 0.3, roughness: 0.5 });

    // Procedural terrain texture (tiling noise for dirt/rock look)
    const sz = 256;
    const cv = document.createElement('canvas');
    cv.width = sz; cv.height = sz;
    const cx = cv.getContext('2d')!;
    const imgData = cx.createImageData(sz, sz);
    const d = imgData.data;
    for (let i = 0; i < sz * sz; i++) {
      const px = i % sz, py = Math.floor(i / sz);
      const n1 = Math.sin(px * 0.15) * Math.cos(py * 0.15) * 0.5 + 0.5;
      const n2 = Math.sin(px * 0.4 + py * 0.3) * 0.3 + 0.5;
      const n3 = Math.random() * 0.15;
      const v = clamp((n1 * 0.5 + n2 * 0.35 + n3) * 255, 100, 240);
      d[i * 4] = v; d[i * 4 + 1] = v * 0.85; d[i * 4 + 2] = v * 0.65; d[i * 4 + 3] = 255;
    }
    cx.putImageData(imgData, 0, 0);
    this.terrainTexture = new THREE.CanvasTexture(cv);
    this.terrainTexture.wrapS = THREE.RepeatWrapping;
    this.terrainTexture.wrapT = THREE.RepeatWrapping;
    this.terrainTexture.repeat.set(8, 8);
  }

  // ─── Dust Particles ───────────────────────────────────
  private initDust(): void {
    const count = 200;
    this.dustGeo = new THREE.BufferGeometry();
    this.dustPositions = new Float32Array(count * 3);
    this.dustGeo.setAttribute('position', new THREE.BufferAttribute(this.dustPositions, 3));
    for (let i = 0; i < count; i++) {
      this.dustPositions[i * 3 + 1] = -100;
      this.dustVelocities.push({ x: 0, y: 0, z: 0, life: 0 });
    }
    const canvas = document.createElement('canvas');
    canvas.width = 32; canvas.height = 32;
    const c = canvas.getContext('2d')!;
    const grad = c.createRadialGradient(16, 16, 0, 16, 16, 16);
    grad.addColorStop(0, 'rgba(210,180,140,0.8)');
    grad.addColorStop(1, 'rgba(210,180,140,0)');
    c.fillStyle = grad; c.fillRect(0, 0, 32, 32);
    this.dustParticles = new THREE.Points(this.dustGeo, new THREE.PointsMaterial({
      map: new THREE.CanvasTexture(canvas), size: 0.5, transparent: true, opacity: 0.6, depthWrite: false,
    }));
    this.sm.scene.add(this.dustParticles);
  }

  private emitDust(x: number, y: number, count: number): void {
    let n = 0;
    for (let i = 0; i < this.dustVelocities.length && n < count; i++) {
      const dv = this.dustVelocities[i];
      if (dv.life > 0) continue;
      this.dustPositions[i * 3] = x + randomFloat(-0.3, 0.3);
      this.dustPositions[i * 3 + 1] = y + randomFloat(0, 0.2);
      this.dustPositions[i * 3 + 2] = randomFloat(-0.3, 0.3);
      dv.x = randomFloat(-1.5, 1.5);
      dv.y = randomFloat(1, 3);
      dv.z = randomFloat(-1, 1);
      dv.life = randomFloat(0.4, 1.0);
      n++;
    }
  }

  private updateDust(dt: number): void {
    for (let i = 0; i < this.dustVelocities.length; i++) {
      const dv = this.dustVelocities[i];
      if (dv.life <= 0) continue;
      dv.life -= dt;
      this.dustPositions[i * 3] += dv.x * dt;
      this.dustPositions[i * 3 + 1] += dv.y * dt;
      this.dustPositions[i * 3 + 2] += dv.z * dt;
      dv.y -= 4 * dt;
      if (dv.life <= 0) this.dustPositions[i * 3 + 1] = -100;
    }
    this.dustGeo.attributes.position.needsUpdate = true;
  }

  // ─── Vehicle ──────────────────────────────────────────
  private buildVehicle(): void {
    // Clean previous
    if (this.chassisMesh) {
      this.sm.scene.remove(this.chassisMesh);
      this.wheelMeshes.forEach(w => this.sm.scene.remove(w));
      this.wheelMeshes = [];
    }
    if (this.vehicle) {
      this.vehicle.removeFromWorld(this.world);
    }

    const cfg = VEHICLES[this.selVehicle];
    const spawnX = 5;
    const spawnY = terrainHeight(spawnX, 0) + 4;

    // Chassis — X-forward, Y-up, Z-side. No rotation needed.
    // Offset shape downward so center of mass is low (prevents easy flipping)
    const chassisShape = new CANNON.Box(new CANNON.Vec3(cfg.chassisL / 2, cfg.chassisH / 2, cfg.chassisW / 2));
    this.chassisBody = new CANNON.Body({ mass: cfg.mass, material: this.wheelMaterial });
    this.chassisBody.addShape(chassisShape, new CANNON.Vec3(0, -0.15, 0));
    this.chassisBody.position.set(spawnX, spawnY, 0);
    this.chassisBody.angularDamping = 0.6;

    // Mesh — detailed procedural vehicle
    this.chassisMesh = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({ color: cfg.color, roughness: 0.35, metalness: 0.35 });
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x333333, roughness: 0.5, metalness: 0.6 });
    const accentMat = new THREE.MeshStandardMaterial({ color: cfg.accentColor, roughness: 0.4, metalness: 0.3 });

    if (this.selVehicle === 'buggy') {
      // Main body
      const bodyMesh = new THREE.Mesh(new THREE.BoxGeometry(cfg.chassisL, cfg.chassisH, cfg.chassisW), bodyMat);
      bodyMesh.castShadow = true;
      this.chassisMesh.add(bodyMesh);
      // Roll cage frame (4 pillars + top bar)
      const pillarGeo = new THREE.BoxGeometry(0.06, 0.55, 0.06);
      const topBarGeo = new THREE.BoxGeometry(0.8, 0.06, cfg.chassisW * 0.9);
      [[-0.35, 0.38, cfg.chassisW * 0.42], [-0.35, 0.38, -cfg.chassisW * 0.42],
       [0.35, 0.38, cfg.chassisW * 0.42], [0.35, 0.38, -cfg.chassisW * 0.42]].forEach(([px, py, pz]) => {
        const pillar = new THREE.Mesh(pillarGeo, frameMat);
        pillar.position.set(px, py, pz);
        pillar.castShadow = true;
        this.chassisMesh.add(pillar);
      });
      const topBar = new THREE.Mesh(topBarGeo, frameMat);
      topBar.position.y = 0.63;
      topBar.castShadow = true;
      this.chassisMesh.add(topBar);
      // Hood scoop
      const scoop = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.12, 0.35), accentMat);
      scoop.position.set(0.55, 0.25, 0);
      scoop.castShadow = true;
      this.chassisMesh.add(scoop);
      // Rear bumper
      const bumper = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.25, cfg.chassisW * 0.95), frameMat);
      bumper.position.set(-cfg.chassisL / 2, 0.05, 0);
      this.chassisMesh.add(bumper);
      // Front guard
      const guard = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.3, cfg.chassisW * 0.7), frameMat);
      guard.position.set(cfg.chassisL / 2, 0.0, 0);
      this.chassisMesh.add(guard);
      // Fenders (arches over wheels)
      const fenderGeo = new THREE.BoxGeometry(0.5, 0.08, cfg.chassisW + 0.2);
      const fF = new THREE.Mesh(fenderGeo, bodyMat);
      fF.position.set(cfg.chassisL / 2 - 0.35, 0.2, 0);
      this.chassisMesh.add(fF);
      const fR = new THREE.Mesh(fenderGeo, bodyMat);
      fR.position.set(-cfg.chassisL / 2 + 0.35, 0.2, 0);
      this.chassisMesh.add(fR);
    } else if (this.selVehicle === 'truck') {
      const bodyMesh = new THREE.Mesh(new THREE.BoxGeometry(cfg.chassisL, cfg.chassisH, cfg.chassisW), bodyMat);
      bodyMesh.castShadow = true;
      this.chassisMesh.add(bodyMesh);
      // Cab
      const cab = new THREE.Mesh(new THREE.BoxGeometry(cfg.chassisL * 0.35, 0.55, cfg.chassisW * 0.85), accentMat);
      cab.position.set(-0.2, 0.48, 0);
      cab.castShadow = true;
      this.chassisMesh.add(cab);
      // Roof
      const roof = new THREE.Mesh(new THREE.BoxGeometry(cfg.chassisL * 0.38, 0.06, cfg.chassisW * 0.9), frameMat);
      roof.position.set(-0.2, 0.78, 0);
      this.chassisMesh.add(roof);
      // Bull bar
      const bull = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.45, cfg.chassisW * 0.6), frameMat);
      bull.position.set(cfg.chassisL / 2 + 0.05, 0.1, 0);
      this.chassisMesh.add(bull);
      // Exhaust pipes
      const exhaustGeo = new THREE.CylinderGeometry(0.04, 0.06, 0.6, 6);
      [-cfg.chassisW / 2 - 0.08, cfg.chassisW / 2 + 0.08].forEach(ez => {
        const ex = new THREE.Mesh(exhaustGeo, frameMat);
        ex.position.set(-cfg.chassisL / 2 + 0.2, 0.5, ez);
        this.chassisMesh.add(ex);
      });
    } else {
      const bodyMesh = new THREE.Mesh(new THREE.BoxGeometry(cfg.chassisL, cfg.chassisH, cfg.chassisW), bodyMat);
      bodyMesh.castShadow = true;
      this.chassisMesh.add(bodyMesh);
      // Seat
      const seatMat = new THREE.MeshStandardMaterial({ color: 0x1a1a1a });
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.2, 0.3), seatMat);
      seat.position.set(-0.1, 0.28, 0);
      seat.castShadow = true;
      this.chassisMesh.add(seat);
      // Handle bars
      const handleGeo = new THREE.BoxGeometry(0.05, 0.35, 0.35);
      const handle = new THREE.Mesh(handleGeo, frameMat);
      handle.position.set(cfg.chassisL / 2 - 0.2, 0.38, 0);
      handle.rotation.z = -0.25;
      this.chassisMesh.add(handle);
      // Exhaust pipe
      const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.05, 0.5, 6), frameMat);
      exhaust.position.set(-cfg.chassisL / 2 + 0.15, 0.0, cfg.chassisW / 2 + 0.06);
      exhaust.rotation.z = Math.PI / 2;
      this.chassisMesh.add(exhaust);
    }
    this.sm.scene.add(this.chassisMesh);

    // RaycastVehicle — X is forward, Y is up, Z is right
    this.vehicle = new CANNON.RaycastVehicle({
      chassisBody: this.chassisBody,
      indexForwardAxis: 0,
      indexUpAxis: 1,
      indexRightAxis: 2,
    });

    const wheelOpts = {
      radius: cfg.wheelRadius,
      directionLocal: new CANNON.Vec3(0, -1, 0),
      axleLocal: new CANNON.Vec3(0, 0, -1),
      suspensionStiffness: cfg.suspensionStiffness,
      suspensionRestLength: 0.4,
      frictionSlip: cfg.frictionSlip,
      dampingRelaxation: cfg.dampingRelaxation,
      dampingCompression: cfg.dampingCompression,
      maxSuspensionForce: 100000,
      rollInfluence: cfg.rollInfluence,
      maxSuspensionTravel: 0.4,
      customSlidingRotationalSpeed: 30,
      useCustomSlidingRotationalSpeed: true,
      chassisConnectionPointLocal: new CANNON.Vec3(0, 0, 0),
    };

    const halfL = cfg.chassisL / 2 - 0.1;
    const halfW = cfg.chassisW / 2 + 0.05;
    const wheelY = -0.15;

    if (cfg.wheelCount === 4) {
      // Front-right, front-left, rear-right, rear-left
      wheelOpts.chassisConnectionPointLocal = new CANNON.Vec3(halfL, wheelY, halfW);
      this.vehicle.addWheel({ ...wheelOpts });
      wheelOpts.chassisConnectionPointLocal = new CANNON.Vec3(halfL, wheelY, -halfW);
      this.vehicle.addWheel({ ...wheelOpts });
      wheelOpts.chassisConnectionPointLocal = new CANNON.Vec3(-halfL, wheelY, halfW);
      this.vehicle.addWheel({ ...wheelOpts });
      wheelOpts.chassisConnectionPointLocal = new CANNON.Vec3(-halfL, wheelY, -halfW);
      this.vehicle.addWheel({ ...wheelOpts });
    } else {
      // Front, rear
      wheelOpts.chassisConnectionPointLocal = new CANNON.Vec3(halfL, wheelY, 0);
      this.vehicle.addWheel({ ...wheelOpts });
      wheelOpts.chassisConnectionPointLocal = new CANNON.Vec3(-halfL, wheelY, 0);
      this.vehicle.addWheel({ ...wheelOpts });
    }

    this.vehicle.addToWorld(this.world);

    const tireMat = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.9 });
    const rimMat = new THREE.MeshStandardMaterial({ color: 0x888888, roughness: 0.3, metalness: 0.6 });
    for (const info of this.vehicle.wheelInfos) {
      const r = info.radius;
      const wheelGroup = new THREE.Group();
      const tireWidth = this.selVehicle === 'truck' ? 0.45 : 0.3;
      // Cylinder along Y, rotate to align with axle (Z axis)
      const tireGeo = new THREE.CylinderGeometry(r, r, tireWidth, 16);
      tireGeo.rotateX(Math.PI / 2);
      const tire = new THREE.Mesh(tireGeo, tireMat);
      tire.castShadow = true;
      wheelGroup.add(tire);
      const rimGeo = new THREE.CylinderGeometry(r * 0.5, r * 0.5, tireWidth + 0.02, 8);
      rimGeo.rotateX(Math.PI / 2);
      const rim = new THREE.Mesh(rimGeo, rimMat);
      wheelGroup.add(rim);
      this.sm.scene.add(wheelGroup);
      this.wheelMeshes.push(wheelGroup);
    }
  }

  // ─── Terrain ──────────────────────────────────────────
  private generateChunk(startX: number): TerrainChunk {
    const difficulty = Math.max(0, startX / 400);
    const xCount = TERRAIN_RES_X + 1;
    const zCount = TERRAIN_RES_Z + 1;

    // Build heightfield data: data[xi][zi] = height
    // Heightfield uses elementSize for spacing in both X and Z
    const matrix: number[][] = [];
    for (let ix = 0; ix < xCount; ix++) {
      const row: number[] = [];
      const x = startX + ix * ELEM_SIZE;
      const h = terrainHeight(x, difficulty);
      for (let iz = 0; iz < zCount; iz++) {
        row.push(h);
      }
      matrix.push(row);
    }

    // Physics body — Heightfield supports raycasting (required by RaycastVehicle)
    // Heightfield local axes: X = horizontal, Y = horizontal, Z = height
    // Rotate -PI/2 around X so local Z maps to world Y (up)
    // After rotation: local X → world X, local Y → world -Z, local Z → world +Y
    const hfShape = new CANNON.Heightfield(matrix, { elementSize: ELEM_SIZE });
    const body = new CANNON.Body({ mass: 0, material: this.groundMaterial });
    body.addShape(hfShape);
    body.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
    body.position.set(startX, 0, TERRAIN_DEPTH / 2);
    this.world.addBody(body);

    // Visual mesh — build matching geometry
    const biome = this.getBiome(startX + CHUNK_SIZE / 2);
    const vertices: number[] = [];
    const indices: number[] = [];

    for (let iz = 0; iz < zCount; iz++) {
      for (let ix = 0; ix < xCount; ix++) {
        const x = startX + ix * ELEM_SIZE;
        const z = -TERRAIN_DEPTH / 2 + iz * ELEM_SIZE;
        const y = matrix[ix][iz];
        vertices.push(x, y, z);
      }
    }

    for (let iz = 0; iz < TERRAIN_RES_Z; iz++) {
      for (let ix = 0; ix < TERRAIN_RES_X; ix++) {
        const a = iz * xCount + ix;
        const b = a + 1;
        const c = (iz + 1) * xCount + ix;
        const d = c + 1;
        indices.push(a, c, b);
        indices.push(b, c, d);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(vertices), 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();

    const terrainMat = new THREE.MeshStandardMaterial({
      color: biome.groundColor, roughness: 0.85, metalness: 0.05, flatShading: true,
      side: THREE.DoubleSide, map: this.terrainTexture,
    });
    const mesh = new THREE.Mesh(geo, terrainMat);
    mesh.receiveShadow = true;
    this.sm.scene.add(mesh);

    // Earth cross-section wall with layered strata (visible from camera at +Z)
    const WALL_DEPTH = 50;
    const STRATA_ROWS = 8;
    const wallZ = 0.1;
    const surfaceColor = new THREE.Color(biome.groundColor);
    const strataColors = [
      surfaceColor.clone(),
      surfaceColor.clone().multiplyScalar(0.75),
      new THREE.Color(0x9a7030),
      new THREE.Color(0x6d4c1e),
      new THREE.Color(0x8a5e25),
      new THREE.Color(0x4f3518),
      new THREE.Color(0x6a4a28),
      new THREE.Color(0x2d1e10),
    ];
    const wallVerts: number[] = [];
    const wallColors: number[] = [];
    const wallIdx: number[] = [];
    for (let ix = 0; ix < xCount; ix++) {
      const x = startX + ix * ELEM_SIZE;
      const yTop = matrix[ix][Math.floor(zCount / 2)];
      for (let row = 0; row <= STRATA_ROWS; row++) {
        const t = row / STRATA_ROWS;
        const y = yTop - t * WALL_DEPTH;
        wallVerts.push(x, y, wallZ);
        const cIdx = Math.min(row, strataColors.length - 1);
        const c = strataColors[cIdx];
        wallColors.push(c.r, c.g, c.b);
      }
    }
    const vertsPerCol = STRATA_ROWS + 1;
    for (let ix = 0; ix < TERRAIN_RES_X; ix++) {
      for (let row = 0; row < STRATA_ROWS; row++) {
        const tl = ix * vertsPerCol + row;
        const bl = tl + 1;
        const tr = (ix + 1) * vertsPerCol + row;
        const br = tr + 1;
        wallIdx.push(tl, bl, tr);
        wallIdx.push(bl, br, tr);
      }
    }
    const wallGeo = new THREE.BufferGeometry();
    wallGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(wallVerts), 3));
    wallGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(wallColors), 3));
    wallGeo.setIndex(wallIdx);
    wallGeo.computeVertexNormals();
    const wall = new THREE.Mesh(wallGeo, new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: 0.95, metalness: 0.0,
    }));
    wall.receiveShadow = true;
    this.sm.scene.add(wall);

    const decorations: THREE.Object3D[] = [wall];
    this.spawnDecorations(startX, CHUNK_SIZE, difficulty, biome, decorations);

    const collectibles: Collectible[] = [];
    this.spawnCollectibles(startX, CHUNK_SIZE, difficulty, collectibles);

    return { startX, endX: startX + CHUNK_SIZE, mesh, body, decorations, collectibles };
  }

  private getBiome(x: number): BiomeConfig {
    return BIOMES[clamp(Math.floor(Math.max(0, x) / BIOME_DISTANCE), 0, BIOMES.length - 1)];
  }

  private getBiomeBlend(x: number): { biome: BiomeConfig; nextBiome: BiomeConfig; t: number } {
    const rawIdx = Math.max(0, x) / BIOME_DISTANCE;
    const idx = clamp(Math.floor(rawIdx), 0, BIOMES.length - 1);
    const nextIdx = Math.min(idx + 1, BIOMES.length - 1);
    return { biome: BIOMES[idx], nextBiome: BIOMES[nextIdx], t: clamp(rawIdx - idx, 0, 1) };
  }

  private spawnDecorations(startX: number, size: number, _difficulty: number, biome: BiomeConfig, out: THREE.Object3D[]): void {
    for (let x = startX + randomFloat(3, 8); x < startX + size; x += randomFloat(8, 16)) {
      const diff = Math.max(0, startX / 400);
      const y = terrainHeight(x, diff);
      const z = randomFloat(-TERRAIN_DEPTH / 2 + 0.5, -1);
      let obj: THREE.Object3D | null = null;
      if (biome.name === 'Desert') obj = Math.random() > 0.4 ? this.makeCactus() : this.makeRock(biome.groundColor);
      else if (biome.name === 'Grassland') obj = Math.random() > 0.5 ? this.makeTree(0x2d5a1e) : this.makeBush();
      else if (biome.name === 'Snow') obj = Math.random() > 0.4 ? this.makeTree(0x1a4a25) : this.makeRock(0xccccdd);
      else obj = Math.random() > 0.5 ? this.makeRock(0x2a1a1a) : this.makeLavaPool();
      if (obj) { obj.position.set(x, y, z); this.sm.scene.add(obj); out.push(obj); }
    }
  }

  private makeCactus(): THREE.Group {
    const g = new THREE.Group();
    const cactusMat = new THREE.MeshStandardMaterial({ color: 0x2d6b30, roughness: 0.8, flatShading: true });
    const h = randomFloat(1.2, 2.2);
    const r = randomFloat(0.15, 0.25);
    // Main trunk (tapered)
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.7, r, h, 8), cactusMat);
    trunk.position.y = h / 2; trunk.castShadow = true; g.add(trunk);
    // Top bulge
    const top = new THREE.Mesh(new THREE.SphereGeometry(r * 0.8, 6, 5), cactusMat);
    top.position.y = h; top.castShadow = true; g.add(top);
    // Arms (1-2)
    const armCount = Math.random() > 0.3 ? (Math.random() > 0.5 ? 2 : 1) : 0;
    for (let a = 0; a < armCount; a++) {
      const armH = randomFloat(0.4, 0.8);
      const armR = r * 0.55;
      const armGroup = new THREE.Group();
      // Horizontal part
      const horiz = new THREE.Mesh(new THREE.CylinderGeometry(armR, armR, 0.4, 6), cactusMat);
      horiz.rotation.z = Math.PI / 2;
      horiz.position.x = 0.25;
      armGroup.add(horiz);
      // Vertical part
      const vert = new THREE.Mesh(new THREE.CylinderGeometry(armR * 0.8, armR, armH, 6), cactusMat);
      vert.position.set(0.45, armH / 2, 0);
      armGroup.add(vert);
      const vertTop = new THREE.Mesh(new THREE.SphereGeometry(armR * 0.8, 5, 4), cactusMat);
      vertTop.position.set(0.45, armH, 0);
      armGroup.add(vertTop);
      armGroup.position.y = h * randomFloat(0.35, 0.65);
      if (a === 1) armGroup.scale.x = -1;
      armGroup.castShadow = true;
      g.add(armGroup);
    }
    return g;
  }
  private makeRock(color: number): THREE.Mesh {
    const s = randomFloat(0.3, 0.7);
    const m = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), new THREE.MeshStandardMaterial({ color, roughness: 0.9, flatShading: true }));
    m.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, 0); m.scale.y = randomFloat(0.5, 1); m.castShadow = true; return m;
  }
  private makeTree(color: number): THREE.Group {
    const g = new THREE.Group();
    const h = randomFloat(2, 4);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c3a1e, roughness: 0.9, flatShading: true });
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.18, h, 6), trunkMat);
    trunk.position.y = h / 2; trunk.castShadow = true; g.add(trunk);
    const leafMat = new THREE.MeshStandardMaterial({ color, roughness: 0.8, flatShading: true });
    // Layered foliage (2-3 cone layers)
    const layers = Math.random() > 0.5 ? 3 : 2;
    for (let i = 0; i < layers; i++) {
      const r = randomFloat(0.6, 1.2) - i * 0.15;
      const lh = randomFloat(1.0, 1.8);
      const foliage = new THREE.Mesh(new THREE.ConeGeometry(r, lh, 7), leafMat);
      foliage.position.y = h - 0.3 + i * 0.8;
      foliage.castShadow = true;
      g.add(foliage);
    }
    return g;
  }
  private makeBush(): THREE.Group {
    const g = new THREE.Group();
    const bushMat = new THREE.MeshStandardMaterial({ color: 0x3a7a2a, roughness: 0.85, flatShading: true });
    const count = Math.floor(randomFloat(2, 4));
    for (let i = 0; i < count; i++) {
      const r = randomFloat(0.25, 0.5);
      const m = new THREE.Mesh(new THREE.SphereGeometry(r, 6, 5), bushMat);
      m.position.set(randomFloat(-0.3, 0.3), r * 0.6, randomFloat(-0.2, 0.2));
      m.scale.y = randomFloat(0.6, 0.85);
      m.castShadow = true;
      g.add(m);
    }
    return g;
  }
  private makeLavaPool(): THREE.Mesh {
    const m = new THREE.Mesh(new THREE.CircleGeometry(randomFloat(0.5, 1.0), 8), new THREE.MeshStandardMaterial({ color: 0xff4400, emissive: 0xff2200, emissiveIntensity: 0.5, roughness: 0.3 }));
    m.rotation.x = -Math.PI / 2; m.position.y = 0.05; return m;
  }

  private spawnCollectibles(startX: number, size: number, difficulty: number, out: Collectible[]): void {
    for (let x = startX + randomFloat(5, 12); x < startX + size; x += randomFloat(10, 18)) {
      const y = terrainHeight(x, difficulty);
      const elev = Math.random() > 0.6 ? randomFloat(2.5, 5) : randomFloat(1, 1.8);
      const coinMesh = new THREE.Mesh(this.coinGeo, this.coinMat);
      coinMesh.position.set(x, y + elev, 0);
      this.sm.scene.add(coinMesh);
      out.push({ type: 'coin', mesh: coinMesh, baseY: y + elev, collected: false });
    }
    for (let x = startX + randomFloat(30, 50); x < startX + size; x += randomFloat(70, 110)) {
      const y = terrainHeight(x, difficulty);
      const fuelMesh = new THREE.Mesh(this.fuelGeo, this.fuelMat);
      fuelMesh.position.set(x, y + 1.2, 0);
      this.sm.scene.add(fuelMesh);
      out.push({ type: 'fuel', mesh: fuelMesh, baseY: y + 1.2, collected: false });
    }
  }

  private manageTerrain(): void {
    const vx = this.chassisBody ? this.chassisBody.position.x : 0;
    while (this.nextChunkX < vx + CHUNK_SIZE * 4) {
      this.chunks.push(this.generateChunk(this.nextChunkX));
      this.nextChunkX += CHUNK_SIZE;
    }
    while (this.chunks.length > 0 && this.chunks[0].endX < vx - CHUNK_SIZE * 4) {
      const ch = this.chunks.shift()!;
      this.sm.scene.remove(ch.mesh); ch.mesh.geometry.dispose(); (ch.mesh.material as THREE.Material).dispose();
      this.world.removeBody(ch.body);
      ch.decorations.forEach(d => { this.sm.scene.remove(d); });
      ch.collectibles.forEach(c => { this.sm.scene.remove(c.mesh); });
    }
  }

  // ─── Biome ────────────────────────────────────────────
  private updateBiome(): void {
    const { biome, nextBiome, t } = this.getBiomeBlend(this.distance);
    const blend = (a: number, b: number) => new THREE.Color(a).lerp(new THREE.Color(b), t);
    this.skyMat.uniforms['topColor'].value.copy(blend(biome.skyTop, nextBiome.skyTop));
    this.skyMat.uniforms['bottomColor'].value.copy(blend(biome.skyBottom, nextBiome.skyBottom));
    this.sm.scene.background = blend(biome.skyBottom, nextBiome.skyBottom);
    const fog = this.sm.scene.fog as THREE.Fog;
    fog.color.copy(blend(biome.fogColor, nextBiome.fogColor));
    fog.near = lerp(biome.fogNear, nextBiome.fogNear, t);
    fog.far = lerp(biome.fogFar, nextBiome.fogFar, t);
    this.ambientLight.intensity = lerp(biome.ambientIntensity, nextBiome.ambientIntensity, t);
    this.sunLight.color.copy(blend(biome.sunColor, nextBiome.sunColor));
    this.sunLight.intensity = lerp(biome.sunIntensity, nextBiome.sunIntensity, t);
    // Tint background mountains to match biome
    const groundBlend = blend(biome.groundColor, nextBiome.groundColor);
    for (let i = 0; i < this.bgLayers.length; i++) {
      const factor = 0.5 + i * 0.15;
      (this.bgLayers[i].mesh.material as THREE.MeshBasicMaterial).color
        .copy(groundBlend).multiplyScalar(factor);
    }
  }

  // ─── Input ────────────────────────────────────────────
  private bindInput(): void {
    window.addEventListener('keydown', (e) => {
      this.keys[e.key.toLowerCase()] = true;
      if ((e.key === ' ' || e.key === 'Escape') && this.state === 'playing') { e.preventDefault(); this.pauseGame(); }
      else if ((e.key === ' ' || e.key === 'Escape') && this.state === 'paused') { e.preventDefault(); this.resumeGame(); }
    });
    window.addEventListener('keyup', (e) => { this.keys[e.key.toLowerCase()] = false; });
    window.addEventListener('touchstart', (e) => {
      if (this.state === 'playing') {
        const x = e.touches[0].clientX;
        const y = e.touches[0].clientY;
        if (x < window.innerWidth * 0.3) this.keys['a'] = true;
        else if (x > window.innerWidth * 0.7) this.keys['d'] = true;
        else if (y < window.innerHeight * 0.4) this.keys['w'] = true;
        else if (y > window.innerHeight * 0.6) this.keys['s'] = true;
        else this.pauseGame();
      } else if (this.state === 'paused') this.resumeGame();
    });
    window.addEventListener('touchend', () => { this.keys['a'] = false; this.keys['d'] = false; this.keys['w'] = false; this.keys['s'] = false; });
  }

  private handleInput(): void {
    if (!this.vehicle || this.state !== 'playing') return;
    const cfg = VEHICLES[this.selVehicle];
    const rear = cfg.wheelCount === 4 ? [2, 3] : [1];
    const all = Array.from({ length: cfg.wheelCount }, (_, i) => i);

    const gas = this.keys['d'] || this.keys['arrowright'];
    const brake = this.keys['a'] || this.keys['arrowleft'];
    const leanFwd = this.keys['w'] || this.keys['arrowup'];
    const leanBack = this.keys['s'] || this.keys['arrowdown'];

    const speed = this.chassisBody.velocity.length();
    // axleLocal=(0,0,-1), direction×axle=(+1,0,0) → positive force = +X = forward
    if (gas && speed < cfg.maxSpeed) rear.forEach(i => this.vehicle.applyEngineForce(cfg.maxForce, i));
    else rear.forEach(i => this.vehicle.applyEngineForce(0, i));

    if (brake) all.forEach(i => this.vehicle.setBrake(cfg.maxBrake, i));
    else all.forEach(i => this.vehicle.setBrake(0, i));

    if (this.airborne) {
      // Lean control (only when airborne)
      const t = cfg.mass * 12;
      if (leanFwd) this.chassisBody.applyTorque(new CANNON.Vec3(0, 0, -t));
      if (leanBack) this.chassisBody.applyTorque(new CANNON.Vec3(0, 0, t));
    } else {
      // When grounded, strongly dampen Z rotation to prevent tipping over
      this.chassisBody.angularVelocity.z *= 0.85;
    }

    // Constrain to Z=0 plane (side-scroller)
    this.chassisBody.position.z *= 0.85;
    this.chassisBody.velocity.z *= 0.05;
    // Kill unwanted rotation axes (X=roll into screen, Y=yaw)
    this.chassisBody.angularVelocity.x *= 0.02;
    this.chassisBody.angularVelocity.y *= 0.02;
  }

  // ─── Flip Detection ───────────────────────────────────
  private detectFlips(dt: number): void {
    let grounded = 0;
    for (const info of this.vehicle.wheelInfos) { if (info.isInContact) grounded++; }
    this.airborne = grounded === 0;

    // Get the vehicle's up-vector to measure tilt
    const up = new CANNON.Vec3(0, 1, 0);
    this.chassisBody.quaternion.vmult(up, up);
    // Side-view rotation around world Z: atan2(up.x, up.y)
    const angle = Math.atan2(up.x, up.y);

    if (this.airborne) {
      if (!this.wasAirborne) {
        this.totalRotation = 0;
        this.lastAngle = angle;
        this.airTime = 0;
      }
      let delta = angle - this.lastAngle;
      if (delta > Math.PI) delta -= Math.PI * 2;
      if (delta < -Math.PI) delta += Math.PI * 2;
      this.totalRotation += delta;
      this.lastAngle = angle;
      this.airTime += dt;

      // Gentle auto-level when airborne (unless player is leaning)
      const leaning = this.keys['w'] || this.keys['arrowup'] || this.keys['s'] || this.keys['arrowdown'];
      if (!leaning) {
        this.chassisBody.angularVelocity.z *= 0.97;
        if (Math.abs(angle) > 0.3) {
          const levelTorque = -angle * VEHICLES[this.selVehicle].mass * 1.5;
          this.chassisBody.applyTorque(new CANNON.Vec3(0, 0, levelTorque));
        }
      }
    } else if (this.wasAirborne) {
      const landV = Math.abs(this.chassisBody.velocity.y);
      const fullFlips = Math.floor(Math.abs(this.totalRotation) / (Math.PI * 2));
      if (fullFlips >= 1) {
        const bonus = fullFlips * 50;
        this.coins += bonus;
        this.flipsInRun += fullFlips;
        const dir = this.totalRotation > 0 ? 'BACKFLIP' : 'FRONTFLIP';
        this.showTrick(`${fullFlips > 1 ? fullFlips + 'x ' : ''}${dir} +${bonus}`);
        try { SFX.driftCollect(); } catch { /* ok */ }
      } else if (this.airTime > 1.5) {
        const bonus = Math.floor(this.airTime * 10);
        this.coins += bonus;
        this.showTrick(`BIG AIR +${bonus}`);
        try { SFX.driftCollect(); } catch { /* ok */ }
      }
      if (landV > 4) {
        this.emitDust(this.chassisBody.position.x, this.chassisBody.position.y - 0.5, Math.min(25, Math.floor(landV * 3)));
        this.shake.shake(clamp(landV * 0.025, 0, 0.35));
        try { SFX.stackLand(); } catch { /* ok */ }
      }
    }

    // Crash detection: if upside-down AND nearly stopped, count time and trigger game over.
    // This works regardless of "airborne" (wheels may be in the air when upside-down).
    const vel = this.chassisBody.velocity.length();
    if (up.y < 0.15 && vel < 3) {
      this.crashTimer += dt;
      if (this.crashTimer > 0.8) this.gameOver();
    } else {
      this.crashTimer = 0;
    }

    // Auto-recovery: if tilted past ~60° while grounded, apply corrective torque
    if (!this.airborne && up.y > 0 && up.y < 0.5) {
      const mass = VEHICLES[this.selVehicle].mass;
      const correction = (up.x > 0 ? -1 : 1) * mass * 8;
      this.chassisBody.applyTorque(new CANNON.Vec3(0, 0, correction));
    }
    this.wasAirborne = this.airborne;
  }

  private checkCollectibles(): void {
    const px = this.chassisBody.position.x;
    const py = this.chassisBody.position.y;
    for (const ch of this.chunks) {
      for (const c of ch.collectibles) {
        if (c.collected) continue;
        const dx = px - c.mesh.position.x;
        const dy = py - c.mesh.position.y;
        if (dx * dx + dy * dy < 4) {
          c.collected = true;
          this.sm.scene.remove(c.mesh);
          if (c.type === 'coin') { this.coins++; try { SFX.driftCollect(); } catch { /* ok */ } }
          else { this.fuel = Math.min(100, this.fuel + 20); try { SFX.driftBoost(); } catch { /* ok */ } this.showTrick('FUEL +20%'); }
        }
      }
    }
  }

  private updateFuel(dt: number): void {
    const cfg = VEHICLES[this.selVehicle];
    const moving = Math.abs(this.chassisBody.velocity.x) > 1;
    this.fuel -= (moving ? cfg.fuelRate * 1.8 : cfg.fuelRate * 0.5) * dt;
    this.fuel = Math.max(0, this.fuel);
    if (this.fuel <= 0) this.gameOver();
  }

  private updateCamera(): void {
    const p = this.chassisBody.position;
    // Camera slightly behind (-1), above (+3), close Z (8–11)
    const tx = p.x - 1;
    const ty = p.y + 3.5;
    const tz = this.airborne ? 12 : 9;
    this.sm.camera.position.x = lerp(this.sm.camera.position.x, tx, 0.08);
    this.sm.camera.position.y = lerp(this.sm.camera.position.y, ty, 0.06);
    this.sm.camera.position.z = lerp(this.sm.camera.position.z, tz, 0.04);
    this.sm.camera.lookAt(new THREE.Vector3(p.x + 4, p.y + 0.5, 0));

    // Sky follows camera
    this.skyMesh.position.set(this.sm.camera.position.x, this.sm.camera.position.y, 0);

    // Sun follows vehicle
    this.sunLight.position.set(p.x + 20, p.y + 40, 20);
    this.sunLight.target.position.set(p.x, p.y, 0);
    this.sunLight.target.updateMatrixWorld();

    // Parallax background mountains
    for (const bg of this.bgLayers) {
      bg.mesh.position.x = p.x * (1 - bg.parallax);
    }
  }

  private syncMeshes(): void {
    const bp = this.chassisBody.position;
    const bq = this.chassisBody.quaternion;
    this.chassisMesh.position.set(bp.x, bp.y, bp.z);
    this.chassisMesh.quaternion.set(bq.x, bq.y, bq.z, bq.w);
    for (let i = 0; i < this.vehicle.wheelInfos.length; i++) {
      this.vehicle.updateWheelTransform(i);
      const wt = this.vehicle.wheelInfos[i].worldTransform;
      this.wheelMeshes[i].position.set(wt.position.x, wt.position.y, wt.position.z);
      this.wheelMeshes[i].quaternion.set(wt.quaternion.x, wt.quaternion.y, wt.quaternion.z, wt.quaternion.w);
    }
  }

  private animateCollectibles(): void {
    for (const ch of this.chunks) {
      for (const c of ch.collectibles) {
        if (c.collected) continue;
        if (c.type === 'coin') {
          c.mesh.rotation.y = this.elapsed * 2;
          c.mesh.position.y = c.baseY + Math.sin(this.elapsed * 3 + c.mesh.position.x) * 0.2;
        } else {
          c.mesh.position.y = c.baseY + Math.sin(this.elapsed * 2 + c.mesh.position.x) * 0.15;
        }
      }
    }
  }

  // ─── Tick ─────────────────────────────────────────────
  private tick(dt: number): void {
    this.elapsed += dt;
    if (this.state === 'paused') return;
    if (this.state === 'playing') {
      this.handleInput();
      this.world.step(1 / 60, dt, 3);
      this.syncMeshes();
      this.distance = Math.max(this.distance, this.chassisBody.position.x);
      this.speed = Math.abs(this.chassisBody.velocity.x) * 3.6;
      this.manageTerrain();
      this.updateBiome();
      this.detectFlips(dt);
      this.checkCollectibles();
      this.updateFuel(dt);
      this.updateCamera();
      if (!this.airborne && this.speed > 12 && Math.random() < 0.25) {
        this.emitDust(this.chassisBody.position.x - 1, this.chassisBody.position.y - 0.3, 2);
      }
      this.updateDust(dt);
      this.animateCollectibles();
      this.updateHUD();
      checkAchievement('buggy_500m', this.distance >= 500);
      checkAchievement('buggy_2000m', this.distance >= 2000);
      checkAchievement('buggy_flip3', this.flipsInRun >= 3);
      checkAchievement('buggy_coins100', this.coins >= 100);
      checkAchievement('all_games', true);

      // Safety: if vehicle falls far below terrain, game over
      const expectedY = terrainHeight(this.chassisBody.position.x, Math.max(0, this.chassisBody.position.x / 400));
      if (this.chassisBody.position.y < expectedY - 30) this.gameOver();
    }
    this.updateDust(dt);
  }

  // ─── HUD ──────────────────────────────────────────────
  private updateHUD(): void {
    this.distanceEl.textContent = `${Math.floor(this.distance)}m`;
    this.coinsEl.textContent = `🪙 ${this.coins}`;
    this.speedEl.textContent = `${Math.floor(this.speed)} km/h`;
    const pct = this.fuel / 100;
    this.fuelFillEl.style.width = `${pct * 100}%`;
    this.fuelFillEl.style.background = pct > 0.5 ? 'linear-gradient(90deg,#2ecc71,#27ae60)' : pct > 0.2 ? 'linear-gradient(90deg,#f39c12,#e67e22)' : 'linear-gradient(90deg,#e74c3c,#c0392b)';
    this.hud.setScore(Math.floor(this.distance));
  }

  private showTrick(text: string): void {
    this.trickEl.textContent = text;
    this.trickEl.style.opacity = '1';
    this.trickEl.style.transform = 'translate(-50%,-50%) scale(1.15)';
    setTimeout(() => { this.trickEl.style.transform = 'translate(-50%,-50%) scale(1)'; }, 150);
    setTimeout(() => { this.trickEl.style.opacity = '0'; }, 1500);
  }

  // ─── State ────────────────────────────────────────────
  private startGame(): void {
    this.state = 'playing';
    this.distance = 0; this.coins = 0; this.fuel = 100; this.flipsInRun = 0; this.speed = 0;
    this.airborne = false; this.wasAirborne = false; this.airTime = 0; this.totalRotation = 0; this.crashTimer = 0;

    // Clear terrain
    this.chunks.forEach(ch => {
      this.sm.scene.remove(ch.mesh); ch.mesh.geometry.dispose(); (ch.mesh.material as THREE.Material).dispose();
      this.world.removeBody(ch.body);
      ch.decorations.forEach(d => this.sm.scene.remove(d));
      ch.collectibles.forEach(c => this.sm.scene.remove(c.mesh));
    });
    this.chunks = [];
    this.nextChunkX = -60;

    this.buildVehicle();
    this.manageTerrain();
    this.updateCamera();

    this.menuEl.style.display = 'none';
    this.gameOverEl.style.display = 'none';
    this.showHUD(true);

    Storage.incrementGamesPlayed('dune-buggy');
    const mood = settings.get('gameMusicMood')['dune-buggy'] || 'default';
    Music.playMood(mood, 'dune-buggy');
  }

  private pauseGame(): void {
    if (this.state !== 'playing') return;
    this.state = 'paused';
    this.pauseEl.style.display = 'flex';
    if (Music.currentTrack) Music.currentTrack.setTempo(0);
  }

  private resumeGame(): void {
    if (this.state !== 'paused') return;
    this.state = 'playing';
    this.pauseEl.style.display = 'none';
    if (Music.currentTrack) Music.currentTrack.setTempo(120);
  }

  private gameOver(): void {
    if (this.state !== 'playing') return;
    this.state = 'gameover';
    this.showHUD(false);
    Music.stop();
    try { SFX.driftCrash(); } catch { /* ok */ }
    const best = Storage.getHighScore('dune-buggy');
    const dist = Math.floor(this.distance);
    const isNew = dist > best;
    if (isNew) Storage.setHighScore('dune-buggy', dist);
    const content = this.gameOverEl.querySelector('.go-content')!;
    content.innerHTML = `
      <div style="font-size:40px;margin-bottom:4px">${isNew ? '🏆' : '💥'}</div>
      <div style="font-size:22px;font-weight:800;margin-bottom:6px;color:${isNew ? '#ffd700' : '#e74c3c'}">${isNew ? 'NEW RECORD!' : 'GAME OVER'}</div>
      <div style="display:flex;gap:24px;justify-content:center;margin:16px 0">
        <div><div style="font-size:28px;font-weight:800;color:#fff">${dist}m</div><div style="font-size:11px;opacity:0.6">DISTANCE</div></div>
        <div><div style="font-size:28px;font-weight:800;color:#ffd700">${this.coins}</div><div style="font-size:11px;opacity:0.6">COINS</div></div>
        <div><div style="font-size:28px;font-weight:800;color:#58a6ff">${this.flipsInRun}</div><div style="font-size:11px;opacity:0.6">FLIPS</div></div>
      </div>
      <div style="font-size:13px;opacity:0.5;margin-bottom:16px">Best: ${Math.max(dist, best)}m</div>
      <button id="go-retry" style="padding:12px 36px;background:linear-gradient(135deg,#e67e22,#f39c12);border:none;border-radius:10px;color:#fff;font-size:16px;font-weight:700;cursor:pointer;margin-right:8px">RETRY</button>
      <button id="go-menu" style="padding:12px 24px;background:rgba(255,255,255,0.1);border:1px solid rgba(255,255,255,0.2);border-radius:10px;color:#fff;font-size:14px;cursor:pointer">MENU</button>`;
    this.gameOverEl.style.display = 'flex';
    this.gameOverEl.querySelector('#go-retry')?.addEventListener('click', () => this.startGame());
    this.gameOverEl.querySelector('#go-menu')?.addEventListener('click', () => this.showMenu());
  }

  private showMenu(): void {
    this.state = 'menu'; this.menuEl.style.display = 'flex'; this.gameOverEl.style.display = 'none'; this.pauseEl.style.display = 'none'; this.showHUD(false); Music.stop();
  }

  private showHUD(show: boolean): void {
    const d = show ? 'block' : 'none';
    [this.distanceEl, this.fuelBarEl, this.coinsEl, this.speedEl, this.trickEl].forEach(el => { el.style.display = d; });
  }

  private async goHome(): Promise<void> { Music.stop(); await this.fade.fadeOut(); window.location.href = '../'; }

  // ─── UI ───────────────────────────────────────────────
  private buildUI(): void {
    const css = document.createElement('style');
    css.textContent = `
      @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700;800;900&display=swap');
      *{font-family:'Inter','Segoe UI',sans-serif}
      .db-menu{position:fixed;inset:0;z-index:30;display:flex;flex-direction:column;align-items:center;justify-content:center;background:linear-gradient(135deg,rgba(26,18,6,0.95),rgba(15,25,35,0.95));backdrop-filter:blur(12px);color:#e6edf3}
      .db-menu h1{font-size:36px;font-weight:900;margin-bottom:4px;background:linear-gradient(135deg,#e67e22,#ffd700);-webkit-background-clip:text;-webkit-text-fill-color:transparent}
      .db-menu .subtitle{font-size:14px;opacity:0.5;margin-bottom:24px}
      .vehicle-cards{display:flex;gap:12px;margin-bottom:24px;flex-wrap:wrap;justify-content:center}
      .v-card{width:140px;padding:14px;border-radius:12px;border:2px solid rgba(255,255,255,0.1);background:rgba(255,255,255,0.04);cursor:pointer;text-align:center;transition:all 0.25s}
      .v-card:hover{border-color:rgba(255,255,255,0.3);transform:translateY(-2px)}
      .v-card.active{border-color:#e67e22;background:rgba(230,126,34,0.15);box-shadow:0 0 20px rgba(230,126,34,0.2)}
      .v-card .v-icon{font-size:32px;margin-bottom:6px}.v-card .v-name{font-size:14px;font-weight:700}.v-card .v-desc{font-size:11px;opacity:0.5;margin-top:4px}
      .db-start{padding:14px 48px;border:none;border-radius:12px;background:linear-gradient(135deg,#e67e22,#f39c12);color:#fff;font-size:18px;font-weight:800;cursor:pointer;transition:all 0.3s;letter-spacing:1px;margin-bottom:12px}
      .db-start:hover{transform:scale(1.05);box-shadow:0 4px 24px rgba(230,126,34,0.4)}
      .db-back{background:none;border:1px solid rgba(255,255,255,0.2);color:#e6edf3;padding:8px 20px;border-radius:8px;cursor:pointer;font-size:13px;transition:all 0.2s}
      .db-back:hover{border-color:rgba(255,255,255,0.4)}
      .how-to-play{margin-top:20px;padding:16px 20px;background:rgba(255,255,255,0.04);border-radius:10px;max-width:400px;text-align:left}
      .how-to-play h3{font-size:13px;font-weight:700;margin-bottom:8px;color:#e67e22}.how-to-play p{font-size:12px;opacity:0.6;margin-bottom:4px;line-height:1.6}
      .db-pause{position:fixed;inset:0;z-index:35;display:none;flex-direction:column;align-items:center;justify-content:center;background:rgba(0,0,0,0.7);backdrop-filter:blur(8px);color:#e6edf3}
      .db-pause .p-icon{font-size:48px;margin-bottom:8px}.db-pause h2{font-size:28px;font-weight:900;margin-bottom:20px}
      .pause-btns button{padding:10px 28px;border-radius:10px;border:none;font-size:14px;font-weight:700;cursor:pointer;margin:0 6px;transition:all 0.2s}
      .db-go{position:fixed;inset:0;z-index:35;display:none;flex-direction:column;align-items:center;justify-content:center;background:rgba(0,0,0,0.8);backdrop-filter:blur(12px);color:#e6edf3}
      .go-content{text-align:center}
      .db-hud-dist{position:fixed;top:16px;left:50%;transform:translateX(-50%);z-index:20;font-size:32px;font-weight:900;color:#fff;text-shadow:0 2px 12px rgba(0,0,0,0.5);display:none}
      .db-hud-fuel{position:fixed;top:16px;right:16px;z-index:20;width:120px;height:14px;background:rgba(0,0,0,0.4);border-radius:7px;overflow:hidden;border:1px solid rgba(255,255,255,0.15);display:none}
      .db-hud-fuel-fill{height:100%;width:100%;border-radius:7px;transition:width 0.3s,background 0.5s}
      .db-hud-coins{position:fixed;top:16px;left:16px;z-index:20;font-size:18px;font-weight:700;color:#ffd700;text-shadow:0 2px 8px rgba(0,0,0,0.5);display:none}
      .db-hud-speed{position:fixed;bottom:16px;right:16px;z-index:20;font-size:14px;font-weight:600;color:rgba(255,255,255,0.5);display:none}
      .db-hud-trick{position:fixed;top:40%;left:50%;transform:translate(-50%,-50%);z-index:25;font-size:28px;font-weight:900;color:#ffd700;text-shadow:0 0 20px rgba(255,215,0,0.8);opacity:0;transition:opacity 0.3s,transform 0.2s;pointer-events:none;display:none}
    `;
    document.head.appendChild(css);

    this.menuEl = document.createElement('div');
    this.menuEl.className = 'db-menu';
    this.menuEl.innerHTML = `
      <h1>DUNE BUGGY</h1><div class="subtitle">Hill Climb Racing in 3D</div>
      <div class="vehicle-cards">
        ${(Object.keys(VEHICLES) as VehicleType[]).map(k => {
          const v = VEHICLES[k];
          return `<div class="v-card ${k === this.selVehicle ? 'active' : ''}" data-vehicle="${k}"><div class="v-icon">${v.icon}</div><div class="v-name">${v.name}</div><div class="v-desc">${v.desc}</div></div>`;
        }).join('')}
      </div>
      <button class="db-start" id="db-start">START</button>
      <button class="db-back" id="db-back">← Back to Arcade</button>
      <div class="how-to-play"><h3>HOW TO PLAY</h3><p>→ / D — Accelerate</p><p>← / A — Brake / Reverse</p><p>↑↓ / W/S — Lean forward/back (in air)</p><p>Space — Pause</p><p>Collect coins & fuel. Do flips for bonus points!</p></div>`;
    document.body.appendChild(this.menuEl);
    this.menuEl.querySelectorAll('.v-card').forEach(el => {
      el.addEventListener('click', () => {
        this.selVehicle = (el as HTMLElement).dataset['vehicle'] as VehicleType;
        this.savePreferences();
        this.menuEl.querySelectorAll('.v-card').forEach(c => c.classList.remove('active'));
        el.classList.add('active');
        try { SFX.uiClick(); } catch { /* ok */ }
      });
    });
    this.menuEl.querySelector('#db-start')!.addEventListener('click', () => this.startGame());
    this.menuEl.querySelector('#db-back')!.addEventListener('click', () => this.goHome());

    this.pauseEl = document.createElement('div');
    this.pauseEl.className = 'db-pause';
    this.pauseEl.innerHTML = `<div class="p-icon">⏸️</div><h2>PAUSED</h2><div class="pause-btns"><button id="pause-resume" style="background:linear-gradient(135deg,#e67e22,#f39c12);color:#fff">RESUME</button><button id="pause-quit" style="background:rgba(255,255,255,0.1);color:#e6edf3;border:1px solid rgba(255,255,255,0.2)">QUIT</button></div>`;
    document.body.appendChild(this.pauseEl);
    this.pauseEl.querySelector('#pause-resume')!.addEventListener('click', () => this.resumeGame());
    this.pauseEl.querySelector('#pause-quit')!.addEventListener('click', () => this.showMenu());

    this.gameOverEl = document.createElement('div');
    this.gameOverEl.className = 'db-go';
    this.gameOverEl.innerHTML = '<div class="go-content"></div>';
    document.body.appendChild(this.gameOverEl);

    this.distanceEl = document.createElement('div'); this.distanceEl.className = 'db-hud-dist'; document.body.appendChild(this.distanceEl);
    this.fuelBarEl = document.createElement('div'); this.fuelBarEl.className = 'db-hud-fuel';
    this.fuelFillEl = document.createElement('div'); this.fuelFillEl.className = 'db-hud-fuel-fill';
    this.fuelBarEl.appendChild(this.fuelFillEl); document.body.appendChild(this.fuelBarEl);
    this.coinsEl = document.createElement('div'); this.coinsEl.className = 'db-hud-coins'; document.body.appendChild(this.coinsEl);
    this.speedEl = document.createElement('div'); this.speedEl.className = 'db-hud-speed'; document.body.appendChild(this.speedEl);
    this.trickEl = document.createElement('div'); this.trickEl.className = 'db-hud-trick'; document.body.appendChild(this.trickEl);
  }
}

window.addEventListener('DOMContentLoaded', () => { new DuneBuggyGame(); });
