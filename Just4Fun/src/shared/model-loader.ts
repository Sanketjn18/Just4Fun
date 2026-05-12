// GLTF model loader with caching and fallback procedural geometry
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

const loader = new GLTFLoader();
const cache = new Map<string, THREE.Group>();
const pending = new Map<string, Promise<THREE.Group>>();

export async function loadModel(path: string): Promise<THREE.Group> {
  if (cache.has(path)) return cache.get(path)!.clone();
  if (pending.has(path)) return (await pending.get(path)!).clone();

  const promise = new Promise<THREE.Group>((resolve, reject) => {
    loader.load(path, (gltf) => {
      gltf.scene.traverse(child => {
        if ((child as THREE.Mesh).isMesh) {
          child.castShadow = true;
          child.receiveShadow = true;
        }
      });
      cache.set(path, gltf.scene);
      resolve(gltf.scene.clone());
    }, undefined, reject);
  });

  pending.set(path, promise);
  const result = await promise;
  pending.delete(path);
  return result;
}

// Fallback procedural geometries when models aren't available
export const Procedural = {
  vehicle(color = 0x00ffff): THREE.Group {
    const group = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({ color, roughness: 0.2, metalness: 0.8, emissive: color, emissiveIntensity: 0.3 });

    // Body
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.3, 1.8), bodyMat);
    body.position.y = 0.25;
    body.castShadow = true;

    // Cabin
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.25, 0.9), bodyMat);
    cabin.position.set(0, 0.52, -0.1);
    cabin.castShadow = true;

    // Wheels
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 0.8 });
    const wheelGeo = new THREE.CylinderGeometry(0.15, 0.15, 0.12, 12);
    const positions = [[-0.45, 0.15, 0.6], [0.45, 0.15, 0.6], [-0.45, 0.15, -0.6], [0.45, 0.15, -0.6]];
    positions.forEach(([x, y, z]) => {
      const wheel = new THREE.Mesh(wheelGeo, wheelMat);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(x, y, z);
      group.add(wheel);
    });

    group.add(body, cabin);
    return group;
  },

  demon(color = 0x880000): THREE.Group {
    const group = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.5, metalness: 0.1 });

    // Body
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 0.8, 8, 12), mat);
    body.position.y = 0.7;
    body.castShadow = true;

    // Head
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.25, 16, 12), mat);
    head.position.y = 1.5;
    head.castShadow = true;

    // Eyes
    const eyeMat = new THREE.MeshStandardMaterial({ color: 0xff0000, emissive: 0xff0000, emissiveIntensity: 0.8 });
    const eyeGeo = new THREE.SphereGeometry(0.05, 8, 8);
    const leftEye = new THREE.Mesh(eyeGeo, eyeMat);
    leftEye.position.set(-0.1, 1.55, 0.2);
    const rightEye = new THREE.Mesh(eyeGeo, eyeMat);
    rightEye.position.set(0.1, 1.55, 0.2);

    // Horns
    const hornMat = new THREE.MeshStandardMaterial({ color: 0x440000 });
    const hornGeo = new THREE.ConeGeometry(0.05, 0.3, 8);
    const leftHorn = new THREE.Mesh(hornGeo, hornMat);
    leftHorn.position.set(-0.15, 1.75, 0);
    leftHorn.rotation.z = -0.3;
    const rightHorn = new THREE.Mesh(hornGeo, hornMat);
    rightHorn.position.set(0.15, 1.75, 0);
    rightHorn.rotation.z = 0.3;

    group.add(body, head, leftEye, rightEye, leftHorn, rightHorn);
    return group;
  },

  satellite(): THREE.Group {
    const group = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0xcccccc, roughness: 0.2, metalness: 0.9 });
    const solarMat = new THREE.MeshStandardMaterial({ color: 0x1144aa, roughness: 0.5, metalness: 0.1, emissive: 0x1144aa, emissiveIntensity: 0.3 });

    const body = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.5), bodyMat);
    body.castShadow = true;

    const panelGeo = new THREE.BoxGeometry(0.8, 0.01, 0.3);
    const leftPanel = new THREE.Mesh(panelGeo, solarMat);
    leftPanel.position.x = -0.55;
    const rightPanel = new THREE.Mesh(panelGeo, solarMat);
    rightPanel.position.x = 0.55;

    const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.4), bodyMat);
    antenna.position.y = 0.35;

    group.add(body, leftPanel, rightPanel, antenna);
    return group;
  },

  crystal(color: number, height = 1.0): THREE.Mesh {
    const geo = new THREE.ConeGeometry(0.3, height, 6);
    const mat = new THREE.MeshPhysicalMaterial({
      color,
      transparent: true,
      opacity: 0.85,
      roughness: 0.05,
      metalness: 0.0,
      transmission: 0.4,
      thickness: 0.5,
      ior: 1.5,
      emissive: color,
      emissiveIntensity: 0.3,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    return mesh;
  },
};
