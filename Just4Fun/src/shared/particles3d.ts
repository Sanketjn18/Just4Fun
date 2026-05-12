// High-performance 3D particle system using instanced meshes
import * as THREE from 'three';
import { randomFloat, lerp, lerpColor } from './utils';
import { settings } from './settings';

export interface ParticleConfig {
  count?: number;
  position?: THREE.Vector3;
  spread?: THREE.Vector3;
  velocity?: THREE.Vector3;
  velocitySpread?: THREE.Vector3;
  gravity?: number;
  lifetime?: number;
  lifetimeSpread?: number;
  sizeStart?: number;
  sizeEnd?: number;
  colorStart?: number;
  colorEnd?: number;
  opacityStart?: number;
  opacityEnd?: number;
  emissive?: boolean;
  geometry?: THREE.BufferGeometry;
}

interface Particle {
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  age: number;
  lifetime: number;
  sizeStart: number;
  sizeEnd: number;
  colorStart: number;
  colorEnd: number;
  opacityStart: number;
  opacityEnd: number;
  active: boolean;
}

const _dummy = new THREE.Object3D();
const _color = new THREE.Color();

export class ParticleSystem {
  mesh: THREE.InstancedMesh;
  private particles: Particle[] = [];
  private maxCount: number;

  constructor(
    scene: THREE.Scene,
    config: ParticleConfig = {}
  ) {
    const baseCount = config.count ?? 100;
    this.maxCount = Math.ceil(baseCount * settings.particleMultiplier);

    const geo = config.geometry ?? new THREE.SphereGeometry(0.05, 4, 4);
    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      transparent: true,
      depthWrite: false,
      blending: config.emissive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });

    this.mesh = new THREE.InstancedMesh(geo, mat, this.maxCount);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.castShadow = false;
    this.mesh.count = 0;
    scene.add(this.mesh);

    // Pre-allocate particles
    for (let i = 0; i < this.maxCount; i++) {
      this.particles.push({
        position: new THREE.Vector3(),
        velocity: new THREE.Vector3(),
        age: 0,
        lifetime: 1,
        sizeStart: 1,
        sizeEnd: 0,
        colorStart: 0xffffff,
        colorEnd: 0xffffff,
        opacityStart: 1,
        opacityEnd: 0,
        active: false,
      });
    }
  }

  emit(config: ParticleConfig = {}): void {
    const count = Math.ceil((config.count ?? 10) * settings.particleMultiplier);
    const origin = config.position ?? new THREE.Vector3();
    const spread = config.spread ?? new THREE.Vector3(0.5, 0.5, 0.5);
    const vel = config.velocity ?? new THREE.Vector3(0, 2, 0);
    const velSpread = config.velocitySpread ?? new THREE.Vector3(1, 1, 1);

    let spawned = 0;
    for (let i = 0; i < this.maxCount && spawned < count; i++) {
      const p = this.particles[i];
      if (p.active) continue;

      p.position.set(
        origin.x + randomFloat(-spread.x, spread.x),
        origin.y + randomFloat(-spread.y, spread.y),
        origin.z + randomFloat(-spread.z, spread.z)
      );
      p.velocity.set(
        vel.x + randomFloat(-velSpread.x, velSpread.x),
        vel.y + randomFloat(-velSpread.y, velSpread.y),
        vel.z + randomFloat(-velSpread.z, velSpread.z)
      );
      p.age = 0;
      p.lifetime = (config.lifetime ?? 1) + randomFloat(-(config.lifetimeSpread ?? 0.2), config.lifetimeSpread ?? 0.2);
      p.sizeStart = config.sizeStart ?? 1;
      p.sizeEnd = config.sizeEnd ?? 0;
      p.colorStart = config.colorStart ?? 0xffffff;
      p.colorEnd = config.colorEnd ?? config.colorStart ?? 0xffffff;
      p.opacityStart = config.opacityStart ?? 1;
      p.opacityEnd = config.opacityEnd ?? 0;
      p.active = true;
      spawned++;
    }
  }

  update(dt: number, gravity = -9.8): void {
    let activeCount = 0;

    for (let i = 0; i < this.maxCount; i++) {
      const p = this.particles[i];
      if (!p.active) continue;

      p.age += dt;
      if (p.age >= p.lifetime) {
        p.active = false;
        // Hide this instance
        _dummy.scale.setScalar(0);
        _dummy.updateMatrix();
        this.mesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }

      const t = p.age / p.lifetime;
      p.velocity.y += gravity * dt;
      p.position.addScaledVector(p.velocity, dt);

      const size = lerp(p.sizeStart, p.sizeEnd, t);
      _dummy.position.copy(p.position);
      _dummy.scale.setScalar(size);
      _dummy.updateMatrix();
      this.mesh.setMatrixAt(i, _dummy.matrix);

      const col = lerpColor(p.colorStart, p.colorEnd, t);
      _color.set(col);
      this.mesh.setColorAt(i, _color);

      activeCount++;
    }

    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    this.mesh.count = this.maxCount;
  }

  clear(): void {
    this.particles.forEach(p => { p.active = false; });
  }

  dispose(): void {
    this.clear();
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.parent?.remove(this.mesh);
  }
}

// Convenience burst emitter
export function burst(
  scene: THREE.Scene,
  position: THREE.Vector3,
  config: ParticleConfig = {}
): ParticleSystem {
  const sys = new ParticleSystem(scene, config);
  sys.emit({ ...config, position });
  return sys;
}
