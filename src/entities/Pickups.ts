import * as THREE from 'three';
import { ObjectPool, type Poolable } from '../engine/ObjectPool';
import type { PickupKind } from '../engine/types';

export interface PickupEntity extends Poolable {
  kind: PickupKind;
  x: number;
  z: number;
  vx: number;
  vz: number;
  age: number;
  maxAge: number;
  magnetized: boolean;
}

/**
 * Pooled magnetic energy/loot pickups rendered in a single InstancedMesh draw call.
 */
export class PickupSystem {
  readonly pool: ObjectPool<PickupEntity>;
  private readonly mesh: THREE.InstancedMesh;
  private readonly scratchObj = new THREE.Object3D();
  private readonly scratchColor = new THREE.Color();

  constructor(scene: THREE.Scene) {
    const cap = 96;
    this.pool = new ObjectPool<PickupEntity>(cap, () => ({
      active: false,
      kind: 'energy',
      x: 0,
      z: 0,
      vx: 0,
      vz: 4,
      age: 0,
      maxAge: 10,
      magnetized: false,
    }));

    const geo = new THREE.OctahedronGeometry(0.42, 0);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      toneMapped: false,
    });
    this.mesh = new THREE.InstancedMesh(geo, mat, cap);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.mesh.setColorAt(0, this.scratchColor.setRGB(1, 1, 1));
    scene.add(this.mesh);
  }

  spawn(kind: PickupKind, x: number, z: number): void {
    const item = this.pool.acquire();
    if (!item) return;
    item.kind = kind;
    item.x = x;
    item.z = z;
    const ang = Math.random() * Math.PI * 2;
    item.vx = Math.cos(ang) * 2.5;
    item.vz = Math.sin(ang) * 1.8 + 2.8;
    item.age = 0;
    item.maxAge = 10.5;
    item.magnetized = false;
  }

  update(
    dt: number,
    elapsed: number,
    playerX: number,
    playerZ: number,
    magnetRadius: number
  ): void {
    const active = this.pool.active;
    const magSq = magnetRadius * magnetRadius;

    for (let i = active.length - 1; i >= 0; i--) {
      const p = active[i];
      p.age += dt;
      if (p.age >= p.maxAge || p.z > 18) {
        this.pool.releaseAt(i);
        continue;
      }

      const dx = playerX - p.x;
      const dz = playerZ - p.z;
      const distSq = dx * dx + dz * dz;

      if (distSq < magSq) {
        p.magnetized = true;
      }

      if (p.magnetized) {
        const dist = Math.sqrt(distSq) || 0.001;
        const pullSpeed = 28;
        p.vx += ((dx / dist) * pullSpeed - p.vx) * Math.min(1, dt * 11);
        p.vz += ((dz / dist) * pullSpeed - p.vz) * Math.min(1, dt * 11);
      } else {
        p.vx *= Math.pow(0.92, dt * 60);
        p.vz += (3.8 - p.vz) * Math.min(1, dt * 2.5);
      }

      p.x += p.vx * dt;
      p.z += p.vz * dt;
    }

    this.mesh.count = active.length;
    for (let i = 0; i < active.length; i++) {
      const p = active[i];
      const bob = Math.sin(elapsed * 5 + i) * 0.14;
      const blink = p.age > p.maxAge - 2.2 ? (Math.sin(elapsed * 24) > 0 ? 1 : 0.35) : 1;
      const s = (p.kind === 'energy' ? 0.72 : 0.96) * blink;

      this.scratchObj.position.set(p.x, bob, p.z);
      this.scratchObj.rotation.set(elapsed * 2.2 + i, elapsed * 3.4, 0);
      this.scratchObj.scale.set(s, s * 1.25, s);
      this.scratchObj.updateMatrix();
      this.mesh.setMatrixAt(i, this.scratchObj.matrix);

      if (p.kind === 'energy') {
        this.scratchColor.setRGB(0.35, 2.2, 2.8);
      } else if (p.kind === 'shield') {
        this.scratchColor.setRGB(0.35, 2.8, 1.45);
      } else if (p.kind === 'weapon') {
        this.scratchColor.setRGB(1.85, 0.75, 3.0);
      } else {
        this.scratchColor.setRGB(2.9, 2.2, 0.35);
      }
      this.mesh.setColorAt(i, this.scratchColor);
    }

    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  clear(): void {
    this.pool.clear();
    this.mesh.count = 0;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}

