// Cannon-es physics wrapper with Three.js mesh sync
import * as THREE from 'three';
import * as CANNON from 'cannon-es';

export { CANNON };

export class PhysicsWorld {
  world: CANNON.World;
  private bodies: Array<{ body: CANNON.Body; mesh: THREE.Object3D }> = [];

  constructor(gravity = -20) {
    this.world = new CANNON.World({
      gravity: new CANNON.Vec3(0, gravity, 0),
      allowSleep: true,
    });
    this.world.broadphase = new CANNON.SAPBroadphase(this.world);
    this.world.defaultContactMaterial.friction = 0.3;
    this.world.defaultContactMaterial.restitution = 0.3;
  }

  addBody(body: CANNON.Body, mesh: THREE.Object3D): void {
    this.world.addBody(body);
    this.bodies.push({ body, mesh });
  }

  removeBody(body: CANNON.Body): void {
    this.world.removeBody(body);
    this.bodies = this.bodies.filter(b => b.body !== body);
  }

  step(dt: number): void {
    this.world.step(1 / 60, dt, 3);
    // Sync Three.js meshes to physics bodies
    for (const { body, mesh } of this.bodies) {
      mesh.position.copy(body.position as unknown as THREE.Vector3);
      mesh.quaternion.copy(body.quaternion as unknown as THREE.Quaternion);
    }
  }

  createBox(
    halfExtents: CANNON.Vec3,
    position: CANNON.Vec3,
    mass = 1,
    material?: CANNON.Material
  ): CANNON.Body {
    const shape = new CANNON.Box(halfExtents);
    const body = new CANNON.Body({ mass, material });
    body.addShape(shape);
    body.position.copy(position);
    return body;
  }

  createSphere(
    radius: number,
    position: CANNON.Vec3,
    mass = 1
  ): CANNON.Body {
    const shape = new CANNON.Sphere(radius);
    const body = new CANNON.Body({ mass });
    body.addShape(shape);
    body.position.copy(position);
    return body;
  }

  createPlane(position = new CANNON.Vec3(0, 0, 0)): CANNON.Body {
    const body = new CANNON.Body({ mass: 0 });
    body.addShape(new CANNON.Plane());
    body.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
    body.position.copy(position);
    this.world.addBody(body);
    return body;
  }

  dispose(): void {
    this.bodies = [];
  }
}
