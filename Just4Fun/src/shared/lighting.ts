// Reusable lighting rigs for different game themes
import * as THREE from 'three';

export function setupDramaticLighting(scene: THREE.Scene): {
  ambient: THREE.AmbientLight;
  key: THREE.DirectionalLight;
  rim: THREE.DirectionalLight;
  fill: THREE.PointLight;
} {
  const ambient = new THREE.AmbientLight(0x111133, 0.5);
  const key = new THREE.DirectionalLight(0xffffff, 2.0);
  key.position.set(5, 10, 5);
  key.castShadow = true;
  key.shadow.mapSize.setScalar(2048);
  key.shadow.camera.near = 0.1;
  key.shadow.camera.far = 100;
  key.shadow.camera.left = -20;
  key.shadow.camera.right = 20;
  key.shadow.camera.top = 20;
  key.shadow.camera.bottom = -20;
  key.shadow.bias = -0.001;

  const rim = new THREE.DirectionalLight(0x4488ff, 1.0);
  rim.position.set(-5, 3, -10);

  const fill = new THREE.PointLight(0xff44aa, 1.0, 30);
  fill.position.set(-5, 5, 5);

  scene.add(ambient, key, rim, fill);
  return { ambient, key, rim, fill };
}

export function setupSpaceLighting(scene: THREE.Scene): {
  ambient: THREE.AmbientLight;
  sun: THREE.DirectionalLight;
} {
  const ambient = new THREE.AmbientLight(0x112244, 0.3);
  const sun = new THREE.DirectionalLight(0xffeedd, 1.5);
  sun.position.set(10, 5, 10);
  sun.castShadow = false;
  scene.add(ambient, sun);
  return { ambient, sun };
}

export function setupHorrorLighting(scene: THREE.Scene): {
  ambient: THREE.AmbientLight;
  moon: THREE.DirectionalLight;
} {
  const ambient = new THREE.AmbientLight(0x050508, 0.2);
  const moon = new THREE.DirectionalLight(0x4466aa, 0.3);
  moon.position.set(-5, 15, -5);
  moon.castShadow = true;
  moon.shadow.mapSize.setScalar(2048);
  moon.shadow.camera.near = 0.1;
  moon.shadow.camera.far = 80;
  moon.shadow.camera.left = -30;
  moon.shadow.camera.right = 30;
  moon.shadow.camera.top = 30;
  moon.shadow.camera.bottom = -30;
  moon.shadow.bias = -0.001;
  scene.add(ambient, moon);
  return { ambient, moon };
}

export function setupWarmLighting(scene: THREE.Scene): {
  ambient: THREE.AmbientLight;
  sun: THREE.DirectionalLight;
  fill: THREE.HemisphereLight;
} {
  const ambient = new THREE.AmbientLight(0xffeedd, 0.4);
  const sun = new THREE.DirectionalLight(0xfff5e0, 2.0);
  sun.position.set(8, 12, 8);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(2048);
  sun.shadow.camera.near = 0.1;
  sun.shadow.camera.far = 100;
  sun.shadow.camera.left = -20;
  sun.shadow.camera.right = 20;
  sun.shadow.camera.top = 20;
  sun.shadow.camera.bottom = -20;
  sun.shadow.bias = -0.001;
  const fill = new THREE.HemisphereLight(0x88aaff, 0x443322, 0.5);
  scene.add(ambient, sun, fill);
  return { ambient, sun, fill };
}

export function setupMinimalLighting(scene: THREE.Scene): {
  ambient: THREE.AmbientLight;
  key: THREE.DirectionalLight;
  hemi: THREE.HemisphereLight;
} {
  const ambient = new THREE.AmbientLight(0xffffff, 0.3);
  const key = new THREE.DirectionalLight(0xffffff, 1.5);
  key.position.set(5, 10, 5);
  key.castShadow = true;
  key.shadow.mapSize.setScalar(1024);
  key.shadow.camera.near = 0.1;
  key.shadow.camera.far = 100;
  key.shadow.camera.left = -20;
  key.shadow.camera.right = 20;
  key.shadow.camera.top = 20;
  key.shadow.camera.bottom = -20;
  key.shadow.bias = -0.001;
  const hemi = new THREE.HemisphereLight(0x88bbff, 0xffddaa, 0.5);
  scene.add(ambient, key, hemi);
  return { ambient, key, hemi };
}

export function createFlashlight(scene: THREE.Scene): THREE.SpotLight {
  const light = new THREE.SpotLight(0xffffff, 3, 20, Math.PI / 6, 0.4, 1.5);
  light.castShadow = true;
  light.shadow.mapSize.setScalar(1024);
  light.shadow.camera.near = 0.1;
  light.shadow.camera.far = 20;
  light.shadow.bias = -0.002;
  scene.add(light);
  scene.add(light.target);
  return light;
}

export function createNeonLight(
  scene: THREE.Scene,
  color: number,
  intensity: number,
  position: THREE.Vector3,
  distance = 10
): THREE.PointLight {
  const light = new THREE.PointLight(color, intensity, distance, 2);
  light.position.copy(position);
  scene.add(light);
  return light;
}
