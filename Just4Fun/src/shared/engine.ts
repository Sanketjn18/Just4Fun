// Core game loop with fixed timestep and interpolation
import * as THREE from 'three';

export type UpdateFn = (dt: number, elapsed: number) => void;
export type RenderFn = (alpha: number) => void;

const FIXED_DT = 1 / 60;
const MAX_DELTA = 0.25; // cap to avoid spiral of death

export class GameEngine {
  private clock = new THREE.Clock();
  private accumulator = 0;
  private elapsed = 0;
  private running = false;
  private rafId = 0;
  private updateFns: UpdateFn[] = [];
  private renderFns: RenderFn[] = [];
  private fpsFrames = 0;
  private fpsTimer = 0;
  public fps = 0;

  onUpdate(fn: UpdateFn): () => void {
    this.updateFns.push(fn);
    return () => { this.updateFns = this.updateFns.filter(f => f !== fn); };
  }

  onRender(fn: RenderFn): () => void {
    this.renderFns.push(fn);
    return () => { this.renderFns = this.renderFns.filter(f => f !== fn); };
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.clock.start();
    this._loop();
  }

  stop(): void {
    this.running = false;
    cancelAnimationFrame(this.rafId);
    this.clock.stop();
  }

  private _loop = (): void => {
    if (!this.running) return;
    this.rafId = requestAnimationFrame(this._loop);

    let delta = this.clock.getDelta();
    if (delta > MAX_DELTA) delta = MAX_DELTA;

    this.accumulator += delta;
    this.elapsed += delta;

    // FPS tracking
    this.fpsFrames++;
    this.fpsTimer += delta;
    if (this.fpsTimer >= 0.5) {
      this.fps = Math.round(this.fpsFrames / this.fpsTimer);
      this.fpsFrames = 0;
      this.fpsTimer = 0;
    }

    // Fixed update steps
    while (this.accumulator >= FIXED_DT) {
      this.updateFns.forEach(fn => fn(FIXED_DT, this.elapsed));
      this.accumulator -= FIXED_DT;
    }

    // Render with interpolation alpha
    const alpha = this.accumulator / FIXED_DT;
    this.renderFns.forEach(fn => fn(alpha));
  };
}
