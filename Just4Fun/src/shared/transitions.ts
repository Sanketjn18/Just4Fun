// 3D screen transition effects (fade, warp, zoom)
import * as THREE from 'three';
import { Easing, lerp } from './utils';

export class FadeTransition {
  private overlay: HTMLElement;
  private duration: number;

  constructor(duration = 0.5) {
    this.duration = duration;
    this.overlay = document.createElement('div');
    this.overlay.style.cssText = `
      position: fixed; inset: 0; z-index: 999;
      background: #000; opacity: 0; pointer-events: none;
      transition: opacity ${duration}s ease;
    `;
    document.body.appendChild(this.overlay);
  }

  fadeOut(): Promise<void> {
    return new Promise(resolve => {
      this.overlay.style.pointerEvents = 'all';
      this.overlay.style.opacity = '1';
      setTimeout(resolve, this.duration * 1000);
    });
  }

  fadeIn(): Promise<void> {
    return new Promise(resolve => {
      this.overlay.style.opacity = '0';
      setTimeout(() => {
        this.overlay.style.pointerEvents = 'none';
        resolve();
      }, this.duration * 1000);
    });
  }

  async crossFade(action: () => void): Promise<void> {
    await this.fadeOut();
    action();
    await this.fadeIn();
  }

  dispose(): void {
    this.overlay.remove();
  }
}

export class CameraTransition {
  private animating = false;
  private elapsed = 0;
  private duration = 1;
  private startPos = new THREE.Vector3();
  private endPos = new THREE.Vector3();
  private startTarget = new THREE.Vector3();
  private endTarget = new THREE.Vector3();
  private onComplete?: () => void;
  private lookAtTarget = new THREE.Vector3();

  constructor(private camera: THREE.PerspectiveCamera) {}

  moveTo(
    targetPos: THREE.Vector3,
    lookAt: THREE.Vector3,
    duration = 1.5,
    onComplete?: () => void
  ): void {
    this.startPos.copy(this.camera.position);
    this.endPos.copy(targetPos);
    this.startTarget.copy(this.lookAtTarget);
    this.endTarget.copy(lookAt);
    this.duration = duration;
    this.elapsed = 0;
    this.animating = true;
    this.onComplete = onComplete;
  }

  update(dt: number): void {
    if (!this.animating) return;
    this.elapsed += dt;
    const t = Math.min(this.elapsed / this.duration, 1);
    const eased = Easing.easeInOutCubic(t);

    this.camera.position.lerpVectors(this.startPos, this.endPos, eased);
    this.lookAtTarget.lerpVectors(this.startTarget, this.endTarget, eased);
    this.camera.lookAt(this.lookAtTarget);

    if (t >= 1) {
      this.animating = false;
      this.onComplete?.();
    }
  }

  isAnimating(): boolean {
    return this.animating;
  }
}

// Camera shake
export class CameraShake {
  private intensity = 0;
  private decay = 5;
  private enabled = true;

  setEnabled(v: boolean): void { this.enabled = v; }

  shake(intensity: number): void {
    if (!this.enabled) return;
    this.intensity = Math.max(this.intensity, intensity);
  }

  update(dt: number, camera: THREE.Camera): void {
    if (this.intensity <= 0.001) return;
    const offset = new THREE.Vector3(
      (Math.random() - 0.5) * this.intensity,
      (Math.random() - 0.5) * this.intensity,
      0
    );
    camera.position.add(offset);
    this.intensity *= Math.exp(-this.decay * dt);
    if (this.intensity < 0.001) this.intensity = 0;
  }
}
