// Shared material library - PBR, glow, shader, ink materials
import * as THREE from 'three';

// Fresnel / rim glow shader
const FresnelShader = {
  uniforms: {
    color: { value: new THREE.Color(0x00ffff) },
    power: { value: 2.0 },
    intensity: { value: 1.5 },
    glowColor: { value: new THREE.Color(0x00ffff) },
  },
  vertexShader: `
    varying vec3 vNormal;
    varying vec3 vViewDir;
    void main() {
      vNormal = normalize(normalMatrix * normal);
      vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
      vViewDir = normalize(-mvPos.xyz);
      gl_Position = projectionMatrix * mvPos;
    }
  `,
  fragmentShader: `
    uniform vec3 color;
    uniform float power;
    uniform float intensity;
    uniform vec3 glowColor;
    varying vec3 vNormal;
    varying vec3 vViewDir;
    void main() {
      float fresnel = pow(1.0 - max(dot(vNormal, vViewDir), 0.0), power);
      vec3 finalColor = mix(color, glowColor, fresnel) * (1.0 + fresnel * intensity);
      gl_FragColor = vec4(finalColor, 1.0);
    }
  `,
};

// Atmosphere/planet rim shader
const AtmosphereShader = {
  uniforms: {
    atmosphereColor: { value: new THREE.Color(0x4488ff) },
    intensity: { value: 1.0 },
  },
  vertexShader: `
    varying vec3 vNormal;
    varying vec3 vViewDir;
    void main() {
      vNormal = normalize(normalMatrix * normal);
      vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
      vViewDir = normalize(-mvPos.xyz);
      gl_Position = projectionMatrix * mvPos;
    }
  `,
  fragmentShader: `
    uniform vec3 atmosphereColor;
    uniform float intensity;
    varying vec3 vNormal;
    varying vec3 vViewDir;
    void main() {
      float fresnel = pow(1.0 - max(dot(vNormal, vViewDir), 0.0), 3.0);
      gl_FragColor = vec4(atmosphereColor * fresnel * intensity, fresnel * 0.8);
    }
  `,
};

// Vertex displacement (pulse) shader
export const PulseShader = {
  uniforms: {
    time: { value: 0 },
    amplitude: { value: 0.1 },
    frequency: { value: 2.0 },
    color: { value: new THREE.Color(0xff0088) },
    emissiveIntensity: { value: 2.0 },
  },
  vertexShader: `
    uniform float time;
    uniform float amplitude;
    uniform float frequency;
    varying vec3 vNormal;
    void main() {
      vNormal = normal;
      vec3 newPos = position + normal * sin(position.y * frequency + time) * amplitude;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(newPos, 1.0);
    }
  `,
  fragmentShader: `
    uniform vec3 color;
    uniform float emissiveIntensity;
    varying vec3 vNormal;
    void main() {
      gl_FragColor = vec4(color * emissiveIntensity, 1.0);
    }
  `,
};

export const Materials = {
  // Neon glowing emissive material
  neonGlow(color: number, intensity = 0.8): THREE.MeshStandardMaterial {
    return new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: intensity,
    });
  },

  // Shiny PBR metallic
  metallic(color: number, roughness = 0.2, metalness = 0.9): THREE.MeshStandardMaterial {
    return new THREE.MeshStandardMaterial({ color, roughness, metalness });
  },

  // Glass/crystal with transparency
  crystal(color: number, opacity = 0.85): THREE.MeshPhysicalMaterial {
    return new THREE.MeshPhysicalMaterial({
      color,
      transparent: true,
      opacity,
      roughness: 0.05,
      metalness: 0.0,
      transmission: 0.5,
      thickness: 1.0,
      ior: 1.5,
      reflectivity: 0.9,
    });
  },

  // Ink wash (flat with slight texture)
  inkWash(color: number): THREE.MeshToonMaterial {
    return new THREE.MeshToonMaterial({ color });
  },

  // Soft pastel PBR
  pastel(color: number): THREE.MeshStandardMaterial {
    return new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0.0 });
  },

  // Road surface with reflectivity
  wetRoad(): THREE.MeshStandardMaterial {
    return new THREE.MeshStandardMaterial({
      color: 0x111122,
      roughness: 0.1,
      metalness: 0.8,
      envMapIntensity: 1.0,
    });
  },

  // Planet surface
  planet(color: number): THREE.MeshStandardMaterial {
    return new THREE.MeshStandardMaterial({
      color,
      roughness: 0.8,
      metalness: 0.0,
    });
  },

  // Atmosphere rim shader material
  atmosphere(color: number): THREE.ShaderMaterial {
    return new THREE.ShaderMaterial({
      uniforms: {
        atmosphereColor: { value: new THREE.Color(color) },
        intensity: { value: 1.0 },
      },
      vertexShader: AtmosphereShader.vertexShader,
      fragmentShader: AtmosphereShader.fragmentShader,
      blending: THREE.AdditiveBlending,
      side: THREE.BackSide,
      transparent: true,
      depthWrite: false,
    });
  },

  // Fresnel rim glow
  fresnelGlow(baseColor: number, glowColor: number): THREE.ShaderMaterial {
    return new THREE.ShaderMaterial({
      uniforms: {
        color: { value: new THREE.Color(baseColor) },
        glowColor: { value: new THREE.Color(glowColor) },
        power: { value: 2.0 },
        intensity: { value: 1.5 },
      },
      vertexShader: FresnelShader.vertexShader,
      fragmentShader: FresnelShader.fragmentShader,
    });
  },

  // Additive glow sprite
  glowSprite(color: number): THREE.SpriteMaterial {
    return new THREE.SpriteMaterial({
      color,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
  },

  // Transparent/ghost
  ghost(color: number, opacity = 0.5): THREE.MeshStandardMaterial {
    return new THREE.MeshStandardMaterial({
      color,
      transparent: true,
      opacity,
      depthWrite: false,
    });
  },
};

// Starfield geometry helper
export function createStarfield(count = 3000, radius = 500): THREE.Points {
  const positions = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    const r = radius * (0.5 + Math.random() * 0.5);
    positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    positions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
    positions[i * 3 + 2] = r * Math.cos(phi);
    sizes[i] = Math.random() * 2 + 0.5;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('size', new THREE.BufferAttribute(sizes, 1));

  const mat = new THREE.PointsMaterial({
    color: 0xffffff,
    size: 1,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0.8,
    depthWrite: false,
  });
  return new THREE.Points(geo, mat);
}
