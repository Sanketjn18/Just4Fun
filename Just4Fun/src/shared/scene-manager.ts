// Three.js scene, camera, renderer bootstrap with auto-resize
import * as THREE from 'three';

export interface SceneConfig {
  canvas?: HTMLCanvasElement;
  antialias?: boolean;
  alpha?: boolean;
  shadowMap?: boolean;
  shadowType?: THREE.ShadowMapType;
  pixelRatio?: number;
  fov?: number;
  near?: number;
  far?: number;
}

export class SceneManager {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  private resizeObserver: ResizeObserver;

  constructor(config: SceneConfig = {}) {
    // Scene
    this.scene = new THREE.Scene();

    // Camera
    this.camera = new THREE.PerspectiveCamera(
      config.fov ?? 60,
      window.innerWidth / window.innerHeight,
      config.near ?? 0.1,
      config.far ?? 2000
    );

    // Renderer
    this.renderer = new THREE.WebGLRenderer({
      canvas: config.canvas,
      antialias: config.antialias ?? true,
      alpha: config.alpha ?? false,
      powerPreference: 'high-performance',
    });

    this.renderer.setPixelRatio(config.pixelRatio ?? Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;

    if (config.shadowMap !== false) {
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = config.shadowType ?? THREE.PCFSoftShadowMap;
    }

    // Append canvas if not provided
    if (!config.canvas) {
      document.body.appendChild(this.renderer.domElement);
      this.renderer.domElement.style.position = 'fixed';
      this.renderer.domElement.style.top = '0';
      this.renderer.domElement.style.left = '0';
      this.renderer.domElement.style.width = '100%';
      this.renderer.domElement.style.height = '100%';
      this.renderer.domElement.style.zIndex = '0';
    }

    // Auto-resize
    this.resizeObserver = new ResizeObserver(this._onResize);
    this.resizeObserver.observe(document.documentElement);
  }

  private _onResize = (): void => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  render(): void {
    this.renderer.render(this.scene, this.camera);
  }

  dispose(): void {
    this.resizeObserver.disconnect();
    this.renderer.dispose();
  }
}
