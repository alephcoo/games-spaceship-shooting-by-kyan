import * as THREE from 'three';
import { ObjectPool, type Poolable } from '../engine/ObjectPool';

export interface PlayerBolt extends Poolable {
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  damage: number;
  radius: number;
  overdrive: boolean;
  pierceLeft: number;
  age: number;
  maxAge: number;
}

export interface EnemyBolt extends Poolable {
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  radius: number;
  damage: number;
  age: number;
  maxAge: number;
  r: number;
  g: number;
  b: number;
}

/**
 * Pooled InstancedMesh projectile system rendering all player & enemy bolts
 * in 2 single GPU draw calls with zero per-frame allocations.
 */
export class ProjectileSystem {
  readonly playerPool: ObjectPool<PlayerBolt>;
  readonly enemyPool: ObjectPool<EnemyBolt>;

  private readonly playerMesh: THREE.InstancedMesh;
  private readonly enemyMesh: THREE.InstancedMesh;

  private readonly scratchObj = new THREE.Object3D();
  private readonly scratchColor = new THREE.Color();

  constructor(scene: THREE.Scene) {
    const pCap = 360;
    this.playerPool = new ObjectPool<PlayerBolt>(pCap, () => ({
      active: false,
      x: 0,
      y: 0,
      z: 0,
      vx: 0,
      vz: -40,
      damage: 14,
      radius: 0.36,
      overdrive: false,
      pierceLeft: 0,
      age: 0,
      maxAge: 1.5,
    }));

    const pGeo = new THREE.BoxGeometry(0.16, 0.14, 1.35);
    const pMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      toneMapped: false,
    });
    this.playerMesh = new THREE.InstancedMesh(pGeo, pMat, pCap);
    this.playerMesh.frustumCulled = false;
    this.playerMesh.count = 0;
    this.playerMesh.setColorAt(0, this.scratchColor.setRGB(1, 1, 1));
    scene.add(this.playerMesh);

    const eCap = 520;
    this.enemyPool = new ObjectPool<EnemyBolt>(eCap, () => ({
      active: false,
      x: 0,
      y: 0,
      z: 0,
      vx: 0,
      vz: 14,
      radius: 0.34,
      damage: 20,
      age: 0,
      maxAge: 6.0,
      r: 2.5,
      g: 0.45,
      b: 0.65,
    }));

    const eGeo = new THREE.OctahedronGeometry(0.32, 1);
    const eMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      toneMapped: false,
    });
    this.enemyMesh = new THREE.InstancedMesh(eGeo, eMat, eCap);
    this.enemyMesh.frustumCulled = false;
    this.enemyMesh.count = 0;
    this.enemyMesh.setColorAt(0, this.scratchColor.setRGB(1, 1, 1));
    scene.add(this.enemyMesh);
  }

  spawnPlayerBolt(
    x: number,
    z: number,
    vx: number,
    vz: number,
    damage: number,
    overdrive: boolean,
    pierce = 0
  ): void {
    const b = this.playerPool.acquire();
    if (!b) return;
    b.x = x;
    b.y = 0;
    b.z = z;
    b.vx = vx;
    b.vz = vz;
    b.damage = damage;
    b.radius = overdrive ? 0.48 : 0.36;
    b.overdrive = overdrive;
    b.pierceLeft = pierce;
    b.age = 0;
    b.maxAge = 1.4;
  }

  spawnEnemyBolt(
    x: number,
    z: number,
    vx: number,
    vz: number,
    damage = 18,
    radius = 0.34,
    r = 2.6,
    g = 0.42,
    b = 0.58
  ): void {
    const bolt = this.enemyPool.acquire();
    if (!bolt) return;
    bolt.x = x;
    bolt.y = 0;
    bolt.z = z;
    bolt.vx = vx;
    bolt.vz = vz;
    bolt.damage = damage;
    bolt.radius = radius;
    bolt.age = 0;
    bolt.maxAge = 6.5;
    bolt.r = r;
    bolt.g = g;
    bolt.b = b;
  }

  update(playerDt: number, worldDt: number, elapsed: number): void {
    // Player projectiles move at responsive speed even during EMP bullet-time
    const pActive = this.playerPool.active;
    for (let i = pActive.length - 1; i >= 0; i--) {
      const b = pActive[i];
      b.age += playerDt;
      b.x += b.vx * playerDt;
      b.z += b.vz * playerDt;
      if (b.age >= b.maxAge || b.z < -34 || b.z > 22 || Math.abs(b.x) > 36) {
        this.playerPool.releaseAt(i);
      }
    }

    this.playerMesh.count = pActive.length;
    for (let i = 0; i < pActive.length; i++) {
      const b = pActive[i];
      this.scratchObj.position.set(b.x, b.y, b.z);
      const yaw = Math.atan2(b.vx, b.vz);
      this.scratchObj.rotation.set(0, yaw, 0);
      if (b.overdrive) {
        this.scratchObj.scale.set(1.35, 1.35, 2.05);
        this.scratchColor.setRGB(1.4, 2.8, 3.2);
      } else {
        this.scratchObj.scale.set(1.0, 1.0, 1.0);
        this.scratchColor.setRGB(0.45, 2.2, 3.0);
      }
      this.scratchObj.updateMatrix();
      this.playerMesh.setMatrixAt(i, this.scratchObj.matrix);
      this.playerMesh.setColorAt(i, this.scratchColor);
    }
    this.playerMesh.instanceMatrix.needsUpdate = true;
    if (this.playerMesh.instanceColor) this.playerMesh.instanceColor.needsUpdate = true;

    // Enemy projectiles respect world time dilation
    const eActive = this.enemyPool.active;
    for (let i = eActive.length - 1; i >= 0; i--) {
      const b = eActive[i];
      b.age += worldDt;
      b.x += b.vx * worldDt;
      b.z += b.vz * worldDt;
      if (b.age >= b.maxAge || b.z < -36 || b.z > 22 || Math.abs(b.x) > 36) {
        this.enemyPool.releaseAt(i);
      }
    }

    this.enemyMesh.count = eActive.length;
    for (let i = 0; i < eActive.length; i++) {
      const b = eActive[i];
      const pulse = 1 + Math.sin(elapsed * 18 + i) * 0.14;
      const s = (b.radius / 0.32) * pulse;
      this.scratchObj.position.set(b.x, b.y, b.z);
      this.scratchObj.rotation.set(elapsed * 6 + i, elapsed * 5, 0);
      this.scratchObj.scale.set(s, s, s);
      this.scratchObj.updateMatrix();
      this.enemyMesh.setMatrixAt(i, this.scratchObj.matrix);
      this.scratchColor.setRGB(b.r, b.g, b.b);
      this.enemyMesh.setColorAt(i, this.scratchColor);
    }
    this.enemyMesh.instanceMatrix.needsUpdate = true;
    if (this.enemyMesh.instanceColor) this.enemyMesh.instanceColor.needsUpdate = true;
  }

  clear(): void {
    this.playerPool.clear();
    this.enemyPool.clear();
    this.playerMesh.count = 0;
    this.enemyMesh.count = 0;
  }

  dispose(): void {
    this.playerMesh.geometry.dispose();
    (this.playerMesh.material as THREE.Material).dispose();
    this.enemyMesh.geometry.dispose();
    (this.enemyMesh.material as THREE.Material).dispose();
  }
}

