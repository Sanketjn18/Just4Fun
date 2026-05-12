// Post-processing pipeline using Three.js EffectComposer
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { FilmPass } from 'three/examples/jsm/postprocessing/FilmPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { settings } from './settings';

export interface PostProcessingConfig {
  bloom?: { strength?: number; radius?: number; threshold?: number } | false;
  filmGrain?: boolean;
  vignette?: boolean;
  chromaticAberration?: boolean;
  customPasses?: ShaderPass[];
}

// Vignette shader
const VignetteShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    offset: { value: 0.95 },
    darkness: { value: 1.6 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float offset;
    uniform float darkness;
    varying vec2 vUv;
    void main() {
      vec4 texel = texture2D(tDiffuse, vUv);
      vec2 uv = (vUv - vec2(0.5)) * vec2(offset);
      float vignette = 1.0 - dot(uv, uv) * darkness;
      gl_FragColor = vec4(texel.rgb * vignette, texel.a);
    }
  `,
};

// Chromatic aberration shader
const ChromaticAberrationShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    amount: { value: 0.002 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float amount;
    varying vec2 vUv;
    void main() {
      vec2 dir = vUv - 0.5;
      float dist = length(dir) * amount;
      vec2 offset = normalize(dir) * dist;
      float r = texture2D(tDiffuse, vUv + offset).r;
      float g = texture2D(tDiffuse, vUv).g;
      float b = texture2D(tDiffuse, vUv - offset).b;
      gl_FragColor = vec4(r, g, b, 1.0);
    }
  `,
};

export class PostProcessor {
  composer: EffectComposer;
  bloomPass?: UnrealBloomPass;
  vignettePass?: ShaderPass;
  chromaticPass?: ShaderPass;
  private _chromaticAmount = 0.002;

  constructor(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.Camera,
    config: PostProcessingConfig = {}
  ) {
    this.composer = new EffectComposer(renderer);
    this.composer.addPass(new RenderPass(scene, camera));

    // Bloom
    const bloomEnabled = config.bloom !== false;
    if (bloomEnabled) {
      const bloomCfg = typeof config.bloom === 'object' && config.bloom ? config.bloom : {};
      const bloomStrength = bloomCfg.strength ?? settings.bloomStrength;
      this.bloomPass = new UnrealBloomPass(
        new THREE.Vector2(window.innerWidth, window.innerHeight),
        bloomStrength,
        bloomCfg.radius ?? 0.4,
        bloomCfg.threshold ?? 0.1
      );
      this.composer.addPass(this.bloomPass);
    }

    // Film grain
    if (config.filmGrain) {
      const filmPass = new FilmPass(0.3);
      this.composer.addPass(filmPass);
    }

    // Vignette
    if (config.vignette) {
      this.vignettePass = new ShaderPass(VignetteShader);
      this.composer.addPass(this.vignettePass);
    }

    // Chromatic aberration
    if (config.chromaticAberration) {
      this.chromaticPass = new ShaderPass(ChromaticAberrationShader);
      this.composer.addPass(this.chromaticPass);
    }

    // Custom passes
    config.customPasses?.forEach(p => this.composer.addPass(p));

    // Output
    this.composer.addPass(new OutputPass());

    // Handle resize
    window.addEventListener('resize', this._onResize);
  }

  private _onResize = (): void => {
    this.composer.setSize(window.innerWidth, window.innerHeight);
    this.bloomPass?.resolution.set(window.innerWidth, window.innerHeight);
  };

  setBloomStrength(strength: number): void {
    if (this.bloomPass) this.bloomPass.strength = strength;
  }

  setChromaticAmount(amount: number): void {
    this._chromaticAmount = amount;
    if (this.chromaticPass) {
      this.chromaticPass.uniforms['amount'].value = amount;
    }
  }

  setVignetteDarkness(darkness: number): void {
    if (this.vignettePass) {
      this.vignettePass.uniforms['darkness'].value = darkness;
    }
  }

  render(): void {
    this.composer.render();
  }

  dispose(): void {
    window.removeEventListener('resize', this._onResize);
    this.composer.dispose();
  }
}
