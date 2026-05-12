// Unified input manager: keyboard + mouse + touch + 3D raycasting
import * as THREE from 'three';

export interface SwipeEvent {
  direction: 'left' | 'right' | 'up' | 'down';
  deltaX: number;
  deltaY: number;
  velocity: number;
  startX: number;
  startY: number;
  endX: number;
  endY: number;
}

export interface SlashEvent {
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  angle: number; // radians
  length: number;
  velocity: number;
}

type InputEventMap = {
  keydown: (key: string, e: KeyboardEvent) => void;
  keyup: (key: string, e: KeyboardEvent) => void;
  click: (pos: THREE.Vector2, e: MouseEvent | TouchEvent) => void;
  swipe: (swipe: SwipeEvent) => void;
  slash: (slash: SlashEvent) => void;
  drag: (start: THREE.Vector2, current: THREE.Vector2) => void;
  dragend: (start: THREE.Vector2, end: THREE.Vector2) => void;
};

export class InputManager {
  private keys = new Set<string>();
  private listeners: Map<string, Set<(...args: unknown[]) => void>> = new Map();
  private mouse = new THREE.Vector2();
  private raycaster = new THREE.Raycaster();

  // Touch tracking
  private touchStart?: { x: number; y: number; time: number };
  private isDragging = false;
  private dragStart?: THREE.Vector2;

  constructor() {
    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    window.addEventListener('click', this._onClick);
    window.addEventListener('mousedown', this._onMouseDown);
    window.addEventListener('mouseup', this._onMouseUp);
    window.addEventListener('touchstart', this._onTouchStart, { passive: true });
    window.addEventListener('touchend', this._onTouchEnd, { passive: true });
    window.addEventListener('touchmove', this._onTouchMove, { passive: true });
    window.addEventListener('mousemove', this._onMouseMove);
  }

  isKeyDown(key: string): boolean {
    return this.keys.has(key.toLowerCase());
  }

  isKeyDownAny(...keys: string[]): boolean {
    return keys.some(k => this.keys.has(k.toLowerCase()));
  }

  getMouseNDC(): THREE.Vector2 {
    return this.mouse.clone();
  }

  getRaycast(camera: THREE.Camera, objects: THREE.Object3D[]): THREE.Intersection[] {
    this.raycaster.setFromCamera(this.mouse, camera);
    return this.raycaster.intersectObjects(objects, true);
  }

  on<K extends keyof InputEventMap>(event: K, listener: InputEventMap[K]): () => void {
    if (!this.listeners.has(event)) this.listeners.set(event, new Set());
    this.listeners.get(event)!.add(listener as (...args: unknown[]) => void);
    return () => this.off(event, listener);
  }

  off<K extends keyof InputEventMap>(event: K, listener: InputEventMap[K]): void {
    this.listeners.get(event)?.delete(listener as (...args: unknown[]) => void);
  }

  private emit(event: string, ...args: unknown[]): void {
    this.listeners.get(event)?.forEach(l => l(...args));
  }

  private _onKeyDown = (e: KeyboardEvent): void => {
    this.keys.add(e.key.toLowerCase());
    this.emit('keydown', e.key.toLowerCase(), e);
  };

  private _onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.key.toLowerCase());
    this.emit('keyup', e.key.toLowerCase(), e);
  };

  private _onClick = (e: MouseEvent): void => {
    this._updateMouse(e.clientX, e.clientY);
    this.emit('click', this.mouse.clone(), e);
  };

  private _onMouseDown = (e: MouseEvent): void => {
    this._updateMouse(e.clientX, e.clientY);
    this.isDragging = true;
    this.dragStart = new THREE.Vector2(e.clientX, e.clientY);
  };

  private _onMouseMove = (e: MouseEvent): void => {
    this._updateMouse(e.clientX, e.clientY);
    if (this.isDragging && this.dragStart) {
      this.emit('drag', this.dragStart.clone(), new THREE.Vector2(e.clientX, e.clientY));
    }
  };

  private _onMouseUp = (e: MouseEvent): void => {
    if (this.isDragging && this.dragStart) {
      const endPos = new THREE.Vector2(e.clientX, e.clientY);
      const dx = endPos.x - this.dragStart.x;
      const dy = endPos.y - this.dragStart.y;
      const len = Math.sqrt(dx * dx + dy * dy);
      const angle = Math.atan2(dy, dx);
      this.emit('slash', {
        startX: this.dragStart.x, startY: this.dragStart.y,
        endX: endPos.x, endY: endPos.y,
        angle, length: len, velocity: len / 0.1,
      });
      this.emit('dragend', this.dragStart.clone(), endPos);
    }
    this.isDragging = false;
    this.dragStart = undefined;
  };

  private _onTouchStart = (e: TouchEvent): void => {
    const t = e.touches[0];
    this.touchStart = { x: t.clientX, y: t.clientY, time: performance.now() };
    this.dragStart = new THREE.Vector2(t.clientX, t.clientY);
    this.isDragging = true;
  };

  private _onTouchMove = (e: TouchEvent): void => {
    if (!this.isDragging || !this.dragStart) return;
    const t = e.touches[0];
    this.emit('drag', this.dragStart.clone(), new THREE.Vector2(t.clientX, t.clientY));
  };

  private _onTouchEnd = (e: TouchEvent): void => {
    if (!this.touchStart) return;
    const touch = e.changedTouches[0];
    const dx = touch.clientX - this.touchStart.x;
    const dy = touch.clientY - this.touchStart.y;
    const dt = (performance.now() - this.touchStart.time) / 1000;
    const len = Math.sqrt(dx * dx + dy * dy);

    this._updateMouse(touch.clientX, touch.clientY);
    this.emit('click', this.mouse.clone(), e);

    if (len > 30) {
      const velocity = len / dt;
      const angle = Math.atan2(dy, dx);
      const absDx = Math.abs(dx);
      const absDy = Math.abs(dy);

      const swipe: SwipeEvent = {
        direction: absDx > absDy
          ? (dx > 0 ? 'right' : 'left')
          : (dy > 0 ? 'down' : 'up'),
        deltaX: dx, deltaY: dy, velocity,
        startX: this.touchStart.x, startY: this.touchStart.y,
        endX: touch.clientX, endY: touch.clientY,
      };
      this.emit('swipe', swipe);

      if (this.dragStart) {
        this.emit('slash', {
          startX: this.dragStart.x, startY: this.dragStart.y,
          endX: touch.clientX, endY: touch.clientY,
          angle, length: len, velocity,
        });
      }
    }

    if (this.dragStart) {
      this.emit('dragend', this.dragStart.clone(), new THREE.Vector2(touch.clientX, touch.clientY));
    }

    this.touchStart = undefined;
    this.isDragging = false;
    this.dragStart = undefined;
  };

  private _updateMouse(clientX: number, clientY: number): void {
    this.mouse.x = (clientX / window.innerWidth) * 2 - 1;
    this.mouse.y = -(clientY / window.innerHeight) * 2 + 1;
  }

  dispose(): void {
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    window.removeEventListener('click', this._onClick);
    window.removeEventListener('mousedown', this._onMouseDown);
    window.removeEventListener('mouseup', this._onMouseUp);
    window.removeEventListener('touchstart', this._onTouchStart);
    window.removeEventListener('touchend', this._onTouchEnd);
    window.removeEventListener('touchmove', this._onTouchMove);
    window.removeEventListener('mousemove', this._onMouseMove);
    this.listeners.clear();
    this.keys.clear();
  }
}
