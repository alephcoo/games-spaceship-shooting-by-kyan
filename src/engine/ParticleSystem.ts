import * as THREE from 'three';
import { ObjectPool, type Poolable } from './ObjectPool';

interface SparkParticle extends Poolable {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  drag: number;
  age: number;
  maxAge: number;
  scaleX: number;
  scaleZ: number;
  r: number;
  g: number;
  b: number;
}

interface ShockwaveRing extends Poolable {
  x: number;
  y: number;
  z: number;
  startScale: number;
  endScale: number;
  age: number;
  maxAge: number;
  r: number;
  g: number;
  b: number;
}

interface DebrisShard extends Poolable {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  vrx: number;
  vry: number;
  vrz: number;
  scale: number;
  age: number;
  maxAge: number;
  r: number;
  g: number;
  b: number;
}

/**
 * GPU-instanced, zero-allocation particle system managing plasma sparks,
 * expanding energy shockwave rings, and tumbling metallic hull debris.
 */
export class ParticleSystem {
  private readonly sparks: ObjectPool<SparkParticle>;
  private readonly rings: ObjectPool<ShockwaveRing>;
  private readonly debris: ObjectPool<DebrisShard>;

  private readonly sparkMesh: THREE.InstancedMesh;
  private readonly ringMesh: THREE.InstancedMesh;
  private readonly debrisMesh: THREE.InstancedMesh;

  private readonly scratchObj = new THREE.Object3D();
  private readonly scratchColor = new THREE.Color();

  constructor(scene: THREE.Scene) {
    // 1. Plasma & Spark Pool (1600 instances -> 1 draw call)
    const sparkCapacity = 1600;
    this.sparks = new ObjectPool<SparkParticle>(sparkCapacity, () => ({
      active: false,
      x: 0,
      y: 0,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      drag: 0.96,
      age: 0,
      maxAge: 0.5,
      scaleX: 0.1,
      scaleZ: 0.4,
      r: 1,
      g: 1,
      b: 1,
    }));

    const sparkGeo = new THREE.OctahedronGeometry(0.5, 0);
    const sparkMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    this.sparkMesh = new THREE.InstancedMesh(sparkGeo, sparkMat, sparkCapacity);
    this.sparkMesh.frustumCulled = false;
    this.sparkMesh.count = 0;
    this.sparkMesh.setColorAt(0, this.scratchColor.setRGB(1, 1, 1));
    scene.add(this.sparkMesh);

    // 2. Shockwave Ring Pool (64 instances -> 1 draw call)
    const ringCapacity = 64;
    this.rings = new ObjectPool<ShockwaveRing>(ringCapacity, () => ({
      active: false,
      x: 0,
      y: 0,
      z: 0,
      startScale: 0.5,
      endScale: 6.0,
      age: 0,
      maxAge: 0.45,
      r: 0.2,
      g: 0.9,
      b: 1.0,
    }));

    const ringGeo = new THREE.TorusGeometry(1, 0.055, 8, 40);
    ringGeo.rotateX(Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    this.ringMesh = new THREE.InstancedMesh(ringGeo, ringMat, ringCapacity);
    this.ringMesh.frustumCulled = false;
    this.ringMesh.count = 0;
    this.ringMesh.setColorAt(0, this.scratchColor.setRGB(1, 1, 1));
    scene.add(this.ringMesh);

    // 3. Tumbling Hull Debris Pool (240 instances -> 1 draw call)
    const debrisCapacity = 240;
    this.debris = new ObjectPool<DebrisShard>(debrisCapacity, () => ({
      active: false,
      x: 0,
      y: 0,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      rx: 0,
      ry: 0,
      rz: 0,
      vrx: 0,
      vry: 0,
      vrz: 0,
      scale: 0.2,
      age: 0,
      maxAge: 0.9,
      r: 0.6,
      g: 0.7,
      b: 0.85,
    }));

    const debrisGeo = new THREE.TetrahedronGeometry(0.45, 0);
    const debrisMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      metalness: 0.85,
      roughness: 0.28,
    });
    this.debrisMesh = new THREE.InstancedMesh(debrisGeo, debrisMat, debrisCapacity);
    this.debrisMesh.frustumCulled = false;
    this.debrisMesh.count = 0;
    this.debrisMesh.setColorAt(0, this.scratchColor.setRGB(1, 1, 1));
    scene.add(this.debrisMesh);
  }

  emitSpark(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    r: number,
    g: number,
    b: number,
    maxAge = 0.35,
    scaleX = 0.14,
    scaleZ = 0.45,
    drag = 0.94
  ): void {
    const p = this.sparks.acquire();
    if (!p) return;
    p.x = x;
    p.y = y;
    p.z = z;
    p.vx = vx;
    p.vy = vy;
    p.vz = vz;
    p.r = r;
    p.g = g;
    p.b = b;
    p.age = 0;
    p.maxAge = maxAge;
    p.scaleX = scaleX;
    p.scaleZ = scaleZ;
    p.drag = drag;
  }

  emitEngineTrail(x: number, y: number, z: number, overdrive: boolean): void {
    const spread = overdrive ? 0.9 : 0.45;
    const speedZ = overdrive ? 15 + Math.random() * 6 : 9 + Math.random() * 4;
    const r = overdrive ? 0.45 : 0.18;
    const g = overdrive ? 2.1 : 1.5;
    const b = overdrive ? 3.2 : 2.6;

    this.emitSpark(
      x + (Math.random() - 0.5) * 0.16,
      y + (Math.random() - 0.5) * 0.08,
      z,
      (Math.random() - 0.5) * spread,
      (Math.random() - 0.5) * 0.3,
      speedZ,
      r,
      g,
      b,
      overdrive ? 0.26 : 0.18,
      overdrive ? 0.16 : 0.11,
      overdrive ? 0.95 : 0.55,
      0.92
    );
  }

  emitHitSparks(x: number, y: number, z: number, r = 0.4, g = 1.8, b = 2.6, count = 8): void {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 4 + Math.random() * 10;
      this.emitSpark(
        x,
        y,
        z,
        Math.cos(ang) * spd,
        (Math.random() - 0.5) * 5,
        Math.sin(ang) * spd,
        r,
        g,
        b,
        0.2 + Math.random() * 0.18,
        0.1,
        0.48,
        0.9
      );
    }
  }

  emitShockwave(
    x: number,
    y: number,
    z: number,
    startScale: number,
    endScale: number,
    r: number,
    g: number,
    b: number,
    maxAge = 0.42
  ): void {
    const ring = this.rings.acquire();
    if (!ring) return;
    ring.x = x;
    ring.y = y;
    ring.z = z;
    ring.startScale = startScale;
    ring.endScale = endScale;
    ring.age = 0;
    ring.maxAge = maxAge;
    ring.r = r;
    ring.g = g;
    ring.b = b;
  }

  emitExplosion(
    x: number,
    y: number,
    z: number,
    size: 'small' | 'medium' | 'boss',
    primaryR = 2.6,
    primaryG = 1.15,
    primaryB = 0.35
  ): void {
    const sparkCount = size === 'boss' ? 120 : size === 'medium' ? 42 : 22;
    const debrisCount = size === 'boss' ? 42 : size === 'medium' ? 16 : 8;
    const speedBase = size === 'boss' ? 22 : size === 'medium' ? 13 : 9;

    // Core shockwave rings
    this.emitShockwave(
      x,
      y,
      z,
      0.4,
      size === 'boss' ? 14 : size === 'medium' ? 5.2 : 3.2,
      primaryR,
      primaryG,
      primaryB,
      size === 'boss' ? 0.65 : 0.38
    );

    if (size === 'boss') {
      this.emitShockwave(x, y + 0.1, z, 0.8, 19, 0.4, 2.2, 3.0, 0.85);
    }

    for (let i = 0; i < sparkCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = (Math.random() - 0.5) * Math.PI * 0.7;
      const spd = (0.35 + Math.random() * 0.85) * speedBase;
      const hot = Math.random() > 0.45;
      this.emitSpark(
        x + (Math.random() - 0.5) * 0.6,
        y + (Math.random() - 0.5) * 0.4,
        z + (Math.random() - 0.5) * 0.6,
        Math.cos(theta) * Math.cos(phi) * spd,
        Math.sin(phi) * spd * 0.65,
        Math.sin(theta) * Math.cos(phi) * spd,
        hot ? primaryR * 1.25 : 2.8,
        hot ? primaryG * 1.2 : 2.3,
        hot ? primaryB : 1.1,
        (size === 'boss' ? 0.6 : 0.32) + Math.random() * 0.35,
        size === 'boss' ? 0.24 : 0.15,
        size === 'boss' ? 1.15 : 0.7,
        0.92
      );
    }

    for (let i = 0; i < debrisCount; i++) {
      const shard = this.debris.acquire();
      if (!shard) break;
      const ang = Math.random() * Math.PI * 2;
      const spd = (0.3 + Math.random() * 0.8) * (speedBase * 0.68);
      shard.x = x;
      shard.y = y;
      shard.z = z;
      shard.vx = Math.cos(ang) * spd;
      shard.vy = (Math.random() - 0.3) * spd * 0.55;
      shard.vz = Math.sin(ang) * spd;
      shard.rx = Math.random() * 6;
      shard.ry = Math.random() * 6;
      shard.rz = Math.random() * 6;
      shard.vrx = (Math.random() - 0.5) * 14;
      shard.vry = (Math.random() - 0.5) * 14;
      shard.vrz = (Math.random() - 0.5) * 14;
      shard.scale = (size === 'boss' ? 0.55 : 0.26) + Math.random() * 0.34;
      shard.age = 0;
      shard.maxAge = (size === 'boss' ? 1.1 : 0.65) + Math.random() * 0.35;
      shard.r = 0.55;
      shard.g = 0.65;
      shard.b = 0.78;
    }
  }

  update(dt: number): void {
    const dragPow = Math.pow(0.05, dt);

    // Update sparks
    const activeSparks = this.sparks.active;
    for (let i = activeSparks.length - 1; i >= 0; i--) {
      const p = activeSparks[i];
      p.age += dt;
      if (p.age >= p.maxAge) {
        this.sparks.releaseAt(i);
        continue;
      }

      const factor = Math.pow(p.drag, dt * 60);
      p.vx *= factor;
      p.vy *= factor;
      p.vz *= factor;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
    }

    const sparkCount = activeSparks.length;
    this.sparkMesh.count = sparkCount;
    for (let i = 0; i < sparkCount; i++) {
      const p = activeSparks[i];
      const life = 1 - p.age / p.maxAge;
      const fade = life * life;
      this.scratchObj.position.set(p.x, p.y, p.z);
      // Orient spark along velocity direction
      const spdSq = p.vx * p.vx + p.vy * p.vy + p.vz * p.vz;
      if (spdSq > 0.01) {
        this.scratchObj.lookAt(p.x + p.vx, p.y + p.vy, p.z + p.vz);
      }
      this.scratchObj.scale.set(
        p.scaleX * (0.4 + life * 0.8),
        p.scaleX * (0.4 + life * 0.8),
        p.scaleZ * (0.35 + life * 0.95)
      );
      this.scratchObj.updateMatrix();
      this.sparkMesh.setMatrixAt(i, this.scratchObj.matrix);
      this.scratchColor.setRGB(p.r * fade, p.g * fade, p.b * fade);
      this.sparkMesh.setColorAt(i, this.scratchColor);
    }
    this.sparkMesh.instanceMatrix.needsUpdate = true;
    if (this.sparkMesh.instanceColor) this.sparkMesh.instanceColor.needsUpdate = true;

    // Update shockwave rings
    const activeRings = this.rings.active;
    for (let i = activeRings.length - 1; i >= 0; i--) {
      const r = activeRings[i];
      r.age += dt;
      if (r.age >= r.maxAge) {
        this.rings.releaseAt(i);
      }
    }

    const ringCount = activeRings.length;
    this.ringMesh.count = ringCount;
    for (let i = 0; i < ringCount; i++) {
      const r = activeRings[i];
      const t = r.age / r.maxAge;
      const eased = 1 - (1 - t) * (1 - t) * (1 - t);
      const scale = r.startScale + (r.endScale - r.startScale) * eased;
      const fade = (1 - t) * (1 - t);
      this.scratchObj.position.set(r.x, r.y, r.z);
      this.scratchObj.rotation.set(0, 0, 0);
      this.scratchObj.scale.set(scale, Math.max(0.2, 1.4 - t), scale);
      this.scratchObj.updateMatrix();
      this.ringMesh.setMatrixAt(i, this.scratchObj.matrix);
      this.scratchColor.setRGB(r.r * fade, r.g * fade, r.b * fade);
      this.ringMesh.setColorAt(i, this.scratchColor);
    }
    this.ringMesh.instanceMatrix.needsUpdate = true;
    if (this.ringMesh.instanceColor) this.ringMesh.instanceColor.needsUpdate = true;

    // Update tumbling debris shards
    const activeDebris = this.debris.active;
    for (let i = activeDebris.length - 1; i >= 0; i--) {
      const d = activeDebris[i];
      d.age += dt;
      if (d.age >= d.maxAge) {
        this.debris.releaseAt(i);
        continue;
      }
      const damp = 1 - (1 - dragPow) * 0.25;
      d.vx *= damp;
      d.vy *= damp;
      d.vz *= damp;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.z += d.vz * dt;
      d.rx += d.vrx * dt;
      d.ry += d.vry * dt;
      d.rz += d.vrz * dt;
    }

    const debrisCount = activeDebris.length;
    this.debrisMesh.count = debrisCount;
    for (let i = 0; i < debrisCount; i++) {
      const d = activeDebris[i];
      const life = 1 - d.age / d.maxAge;
      const s = d.scale * Math.min(1, life * 2.2);
      this.scratchObj.position.set(d.x, d.y, d.z);
      this.scratchObj.rotation.set(d.rx, d.ry, d.rz);
      this.scratchObj.scale.set(s, s, s);
      this.scratchObj.updateMatrix();
      this.debrisMesh.setMatrixAt(i, this.scratchObj.matrix);
      this.scratchColor.setRGB(d.r, d.g, d.b);
      this.debrisMesh.setColorAt(i, this.scratchColor);
    }
    this.debrisMesh.instanceMatrix.needsUpdate = true;
    if (this.debrisMesh.instanceColor) this.debrisMesh.instanceColor.needsUpdate = true;
  }

  clear(): void {
    this.sparks.clear();
    this.rings.clear();
    this.debris.clear();
    this.sparkMesh.count = 0;
    this.ringMesh.count = 0;
    this.debrisMesh.count = 0;
  }

  dispose(): void {
    this.sparkMesh.geometry.dispose();
    (this.sparkMesh.material as THREE.Material).dispose();
    this.ringMesh.geometry.dispose();
    (this.ringMesh.material as THREE.Material).dispose();
    this.debrisMesh.geometry.dispose();
    (this.debrisMesh.material as THREE.Material).dispose();
  }
}

