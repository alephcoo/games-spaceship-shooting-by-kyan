import * as THREE from 'three';
import { ObjectPool, type Poolable } from '../engine/ObjectPool';
import type { ArenaBounds, EnemyKind, TelegraphLineItem } from '../engine/types';
import { buildEnemyMesh, type EnemyMeshRig } from '../graphics/ProceduralShipBuilder';
import type { ProjectileSystem } from './Projectiles';
import type { ParticleSystem } from '../engine/ParticleSystem';

export interface EnemyEntity extends Poolable {
  kind: EnemyKind;
  rig: EnemyMeshRig;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  anchorX: number;
  anchorZ: number;
  hp: number;
  maxHp: number;
  radius: number;
  scoreValue: number;
  age: number;
  fireTimer: number;
  telegraphTimer: number;
  state: 'enter' | 'combat' | 'telegraph' | 'charge';
  chargeVx: number;
  chargeVz: number;
  lockX: number;
  lockZ: number;
  hitFlashTimer: number;
  stunTimer: number;
  yaw: number;
  seed: number;
  spiralAngle: number;
}

export interface EnemySpawnSpec {
  kind: EnemyKind;
  x: number;
  z: number;
  anchorX?: number;
  anchorZ?: number;
  hpScale?: number;
  delay?: number;
}

/**
 * Manages pre-allocated pools of all 4 standard enemy archetypes with distinct silhouettes,
 * clear attack telegraphing, hit-flash feedback, and zero runtime mesh allocations.
 */
export class EnemyManager {
  readonly pools: Record<EnemyKind, ObjectPool<EnemyEntity>>;
  private readonly kinds: EnemyKind[] = ['scout', 'striker', 'orbiter', 'charger'];

  constructor(scene: THREE.Scene) {
    const capacities: Record<EnemyKind, number> = {
      scout: 30,
      striker: 18,
      orbiter: 12,
      charger: 14,
    };

    const createPool = (kind: EnemyKind, cap: number) =>
      new ObjectPool<EnemyEntity>(cap, () => {
        const rig = buildEnemyMesh(kind);
        rig.root.visible = false;
        scene.add(rig.root);
        return {
          active: false,
          kind,
          rig,
          x: 0,
          y: 0,
          z: -30,
          vx: 0,
          vz: 0,
          anchorX: 0,
          anchorZ: -8,
          hp: 30,
          maxHp: 30,
          radius: 1.0,
          scoreValue: 100,
          age: 0,
          fireTimer: 1.5,
          telegraphTimer: 0,
          state: 'enter',
          chargeVx: 0,
          chargeVz: 0,
          lockX: 0,
          lockZ: 0,
          hitFlashTimer: 0,
          stunTimer: 0,
          yaw: Math.PI,
          seed: 0,
          spiralAngle: 0,
        };
      });

    this.pools = {
      scout: createPool('scout', capacities.scout),
      striker: createPool('striker', capacities.striker),
      orbiter: createPool('orbiter', capacities.orbiter),
      charger: createPool('charger', capacities.charger),
    };
  }

  spawn(
    kind: EnemyKind,
    x: number,
    z: number,
    anchorX: number,
    anchorZ: number,
    hpScale = 1.0
  ): EnemyEntity | null {
    const e = this.pools[kind].acquire();
    if (!e) return null;

    e.x = x;
    e.y = 0;
    e.z = z;
    e.vx = 0;
    e.vz = 0;
    e.anchorX = anchorX;
    e.anchorZ = anchorZ;
    e.age = 0;
    e.hitFlashTimer = 0;
    e.stunTimer = 0;
    e.seed = Math.random() * 100;
    e.spiralAngle = Math.random() * Math.PI * 2;
    e.state = 'enter';
    e.telegraphTimer = 0;
    e.yaw = Math.PI; // Facing +Z toward player

    if (kind === 'scout') {
      e.maxHp = Math.round(28 * hpScale);
      e.radius = 0.95;
      e.scoreValue = 120;
      e.fireTimer = 1.1 + Math.random() * 0.8;
    } else if (kind === 'striker') {
      e.maxHp = Math.round(78 * hpScale);
      e.radius = 1.35;
      e.scoreValue = 280;
      e.fireTimer = 1.6 + Math.random() * 0.7;
    } else if (kind === 'orbiter') {
      e.maxHp = Math.round(125 * hpScale);
      e.radius = 1.45;
      e.scoreValue = 420;
      e.fireTimer = 1.9 + Math.random() * 0.6;
    } else {
      // charger
      e.maxHp = Math.round(52 * hpScale);
      e.radius = 1.05;
      e.scoreValue = 260;
      e.fireTimer = 1.0 + Math.random() * 0.5;
    }

    e.hp = e.maxHp;
    e.rig.root.position.set(e.x, e.y, e.z);
    e.rig.root.rotation.set(0, e.yaw, 0);
    e.rig.root.visible = true;
    e.rig.hullMat.emissive.setHex(0x000000);
    e.rig.hullMat.emissiveIntensity = 0;
    return e;
  }

  getActiveCount(): number {
    let total = 0;
    for (const k of this.kinds) total += this.pools[k].activeCount;
    return total;
  }

  forEachActive(fn: (enemy: EnemyEntity, kind: EnemyKind, activeIndex: number) => void): void {
    for (const k of this.kinds) {
      const active = this.pools[k].active;
      for (let i = active.length - 1; i >= 0; i--) {
        fn(active[i], k, i);
      }
    }
  }

  release(kind: EnemyKind, activeIndex: number): void {
    const e = this.pools[kind].active[activeIndex];
    if (e) {
      e.rig.root.visible = false;
    }
    this.pools[kind].releaseAt(activeIndex);
  }

  update(
    dt: number,
    playerX: number,
    playerZ: number,
    bounds: ArenaBounds,
    projectiles: ProjectileSystem,
    particles: ParticleSystem,
    telegraphs: TelegraphLineItem[],
    onTelegraphSound: (panX: number) => void
  ): void {
    for (const kind of this.kinds) {
      const pool = this.pools[kind];
      const active = pool.active;

      for (let i = active.length - 1; i >= 0; i--) {
        const e = active[i];
        e.age += dt;

        // Hit flash decay
        if (e.hitFlashTimer > 0) {
          e.hitFlashTimer = Math.max(0, e.hitFlashTimer - dt);
          const f = e.hitFlashTimer / 0.1;
          e.rig.hullMat.emissive.setRGB(0.65 * f, 0.95 * f, 1.0 * f);
          e.rig.hullMat.emissiveIntensity = 2.0 * f;
        } else if (e.stunTimer > 0) {
          e.rig.hullMat.emissive.setRGB(0.15, 0.65, 0.95);
          e.rig.hullMat.emissiveIntensity = 1.2;
        } else {
          e.rig.hullMat.emissive.setHex(0x000000);
          e.rig.hullMat.emissiveIntensity = 0;
        }

        if (e.stunTimer > 0) {
          e.stunTimer = Math.max(0, e.stunTimer - dt);
          e.rig.root.position.set(
            e.x + Math.sin(e.age * 55) * 0.08,
            e.y,
            e.z
          );
          continue;
        }

        const panX = e.x / Math.max(10, bounds.maxX);

        if (kind === 'scout') {
          this.updateScout(e, dt, playerX, playerZ, projectiles, telegraphs);
        } else if (kind === 'striker') {
          this.updateStriker(e, dt, playerX, playerZ, bounds, projectiles, telegraphs, onTelegraphSound, panX);
        } else if (kind === 'orbiter') {
          this.updateOrbiter(e, dt, bounds, projectiles, telegraphs);
        } else {
          this.updateCharger(
            e,
            dt,
            playerX,
            playerZ,
            particles,
            telegraphs,
            onTelegraphSound,
            panX
          );
        }

        // Remove if scrolled past bottom of screen
        if (e.z > 18 || Math.abs(e.x) > 36) {
          this.release(kind, i);
          continue;
        }

        // Apply transforms with crisp banking
        e.rig.root.position.set(e.x, e.y, e.z);
        e.rig.root.rotation.y = e.yaw;
        const bank = Math.max(-0.45, Math.min(0.45, -e.vx * 0.04));
        e.rig.bodyGroup.rotation.z += (bank - e.rig.bodyGroup.rotation.z) * Math.min(1, dt * 10);

        if (e.rig.spinner) {
          e.rig.spinner.rotation.y += dt * 2.6;
        }
      }
    }
  }

  private updateScout(
    e: EnemyEntity,
    dt: number,
    playerX: number,
    playerZ: number,
    projectiles: ProjectileSystem,
    telegraphs: TelegraphLineItem[]
  ): void {
    const prevX = e.x;
    e.x = e.anchorX + Math.sin(e.age * 2.4 + e.seed) * 3.2;
    e.vx = (e.x - prevX) / Math.max(dt, 0.001);
    e.vz = 5.4;
    e.z += e.vz * dt;

    // Aim subtly toward player
    const dx = playerX - e.x;
    const dz = playerZ - e.z;
    const targetYaw = Math.atan2(-dx, -dz);
    e.yaw = targetYaw;

    e.fireTimer -= dt;
    if (e.fireTimer <= 0.35 && e.fireTimer > 0 && e.z > -18 && e.z < playerZ - 2) {
      telegraphs.push({
        x1: e.x,
        z1: e.z,
        x2: e.x + (dx / (Math.hypot(dx, dz) || 1)) * 5.5,
        z2: e.z + (dz / (Math.hypot(dx, dz) || 1)) * 5.5,
        color: 'rgba(251, 146, 60, 0.45)',
        progress: 1 - e.fireTimer / 0.35,
        width: 1.5,
      });
    }

    if (e.fireTimer <= 0 && e.z > -18 && e.z < playerZ - 2) {
      e.fireTimer = 2.0 + Math.random() * 0.7;
      const dist = Math.hypot(dx, dz) || 1;
      const spd = 14.5;
      projectiles.spawnEnemyBolt(
        e.x,
        e.z + 0.7,
        (dx / dist) * spd,
        (dz / dist) * spd,
        16,
        0.32,
        2.8,
        1.1,
        0.25
      );
    }
  }

  private updateStriker(
    e: EnemyEntity,
    dt: number,
    playerX: number,
    playerZ: number,
    bounds: ArenaBounds,
    projectiles: ProjectileSystem,
    telegraphs: TelegraphLineItem[],
    onTelegraphSound: (panX: number) => void,
    panX: number
  ): void {
    if (e.state === 'enter') {
      const dz = e.anchorZ - e.z;
      const dx = e.anchorX - e.x;
      e.vx = dx * 2.8;
      e.vz = dz * 2.8;
      e.x += e.vx * dt;
      e.z += e.vz * dt;
      if (Math.abs(dz) < 0.45) {
        e.state = 'combat';
      }
    } else {
      // Smooth strafe across arena
      const targetX = Math.max(
        bounds.minX + 2,
        Math.min(bounds.maxX - 2, e.anchorX + Math.sin(e.age * 1.15 + e.seed) * 5.5)
      );
      e.vx = (targetX - e.x) * 3.0;
      e.x += e.vx * dt;
      e.z += Math.sin(e.age * 1.6) * 0.7 * dt;
    }

    const dx = playerX - e.x;
    const dz = playerZ - e.z;
    e.yaw = Math.atan2(-dx, -dz);

    if (e.state === 'combat') {
      e.fireTimer -= dt;
      if (e.fireTimer <= 0) {
        e.state = 'telegraph';
        e.telegraphTimer = 0.55;
        e.lockX = playerX;
        e.lockZ = playerZ;
        onTelegraphSound(panX);
      }
    } else if (e.state === 'telegraph') {
      e.telegraphTimer -= dt;
      const ldx = e.lockX - e.x;
      const ldz = e.lockZ - e.z;
      const len = Math.hypot(ldx, ldz) || 1;
      const prog = 1 - Math.max(0, e.telegraphTimer / 0.55);
      telegraphs.push({
        x1: e.x,
        z1: e.z,
        x2: e.x + (ldx / len) * 20,
        z2: e.z + (ldz / len) * 20,
        color: 'rgba(248, 113, 113, 0.7)',
        progress: prog,
        width: 2.0,
      });

      if (e.telegraphTimer <= 0) {
        e.state = 'combat';
        e.fireTimer = 2.4 + Math.random() * 0.6;
        const baseAng = Math.atan2(ldz, ldx);
        const spd = 15.5;
        for (const offset of [-0.22, 0, 0.22]) {
          const a = baseAng + offset;
          projectiles.spawnEnemyBolt(
            e.x,
            e.z + 0.8,
            Math.cos(a) * spd,
            Math.sin(a) * spd,
            19,
            0.35,
            2.9,
            0.38,
            0.45
          );
        }
      }
    }
  }

  private updateOrbiter(
    e: EnemyEntity,
    dt: number,
    bounds: ArenaBounds,
    projectiles: ProjectileSystem,
    telegraphs: TelegraphLineItem[]
  ): void {
    if (e.state === 'enter') {
      const dz = e.anchorZ - e.z;
      const dx = e.anchorX - e.x;
      e.vx = dx * 2.2;
      e.vz = dz * 2.2;
      e.x += e.vx * dt;
      e.z += e.vz * dt;
      if (Math.abs(dz) < 0.5) e.state = 'combat';
    } else {
      const targetX = Math.max(
        bounds.minX + 2.5,
        Math.min(bounds.maxX - 2.5, e.anchorX + Math.cos(e.age * 0.9 + e.seed) * 4.2)
      );
      e.vx = (targetX - e.x) * 2.4;
      e.x += e.vx * dt;
      e.z += Math.sin(e.age * 1.4 + e.seed) * 0.85 * dt;
    }

    e.yaw = Math.PI;
    e.fireTimer -= dt;

    if (e.fireTimer <= 0.45 && e.fireTimer > 0) {
      e.rig.accentMat.emissiveIntensity = 4.0;
      const prog = 1 - e.fireTimer / 0.45;
      for (let k = 0; k < 6; k++) {
        const ang = e.spiralAngle + (k * Math.PI * 2) / 6;
        telegraphs.push({
          x1: e.x,
          z1: e.z,
          x2: e.x + Math.cos(ang) * 3.8,
          z2: e.z + Math.sin(ang) * 3.8,
          color: 'rgba(217, 70, 239, 0.55)',
          progress: prog,
          width: 1.5,
        });
      }
    } else {
      e.rig.accentMat.emissiveIntensity = 2.3;
    }

    if (e.fireTimer <= 0) {
      e.fireTimer = 2.5;
      const spd = 11.2;
      for (let k = 0; k < 6; k++) {
        const ang = e.spiralAngle + (k * Math.PI * 2) / 6;
        projectiles.spawnEnemyBolt(
          e.x,
          e.z,
          Math.cos(ang) * spd,
          Math.sin(ang) * spd,
          18,
          0.36,
          2.4,
          0.45,
          3.0
        );
      }
      e.spiralAngle += 0.38;
    }
  }

  private updateCharger(
    e: EnemyEntity,
    dt: number,
    playerX: number,
    playerZ: number,
    particles: ParticleSystem,
    telegraphs: TelegraphLineItem[],
    onTelegraphSound: (panX: number) => void,
    panX: number
  ): void {
    if (e.state === 'enter') {
      const dz = e.anchorZ - e.z;
      const dx = e.anchorX - e.x;
      e.vx = dx * 3.2;
      e.vz = dz * 3.2;
      e.x += e.vx * dt;
      e.z += e.vz * dt;
      e.yaw = Math.atan2(-(playerX - e.x), -(playerZ - e.z));
      if (Math.abs(dz) < 0.65) {
        e.state = 'telegraph';
        e.telegraphTimer = 0.85;
        e.lockX = playerX;
        e.lockZ = playerZ;
        onTelegraphSound(panX);
      }
    } else if (e.state === 'telegraph') {
      e.vx *= 0.85;
      e.telegraphTimer -= dt;
      // Track player slightly during first half of lock-on, then freeze aim cleanly so dodging feels fair!
      if (e.telegraphTimer > 0.38) {
        e.lockX += (playerX - e.lockX) * Math.min(1, dt * 5);
        e.lockZ += (playerZ - e.lockZ) * Math.min(1, dt * 5);
      }
      const dx = e.lockX - e.x;
      const dz = e.lockZ - e.z;
      const dist = Math.hypot(dx, dz) || 1;
      e.yaw = Math.atan2(-dx, -dz);

      telegraphs.push({
        x1: e.x,
        z1: e.z,
        x2: e.x + (dx / dist) * 34,
        z2: e.z + (dz / dist) * 34,
        color: 'rgba(244, 63, 94, 0.9)',
        progress: 1 - Math.max(0, e.telegraphTimer / 0.85),
        width: 2.6,
      });

      if (e.telegraphTimer <= 0) {
        e.state = 'charge';
        const dashSpeed = 33;
        e.chargeVx = (dx / dist) * dashSpeed;
        e.chargeVz = (dz / dist) * dashSpeed;
      }
    } else {
      // 'charge' dash!
      e.vx = e.chargeVx;
      e.vz = e.chargeVz;
      e.x += e.vx * dt;
      e.z += e.vz * dt;
      if (Math.random() < 0.75) {
        particles.emitSpark(
          e.x,
          0,
          e.z,
          -e.vx * 0.15 + (Math.random() - 0.5) * 2,
          0,
          -e.vz * 0.15,
          2.8,
          0.35,
          0.55,
          0.22,
          0.14,
          0.7,
          0.9
        );
      }
    }
  }

  clear(): void {
    for (const kind of this.kinds) {
      const active = this.pools[kind].active;
      for (let i = 0; i < active.length; i++) {
        active[i].rig.root.visible = false;
      }
      this.pools[kind].clear();
    }
  }

  dispose(): void {
    this.clear();
    for (const kind of this.kinds) {
      const all = this.pools[kind].allItems;
      for (let i = 0; i < all.length; i++) {
        all[i].rig.hullMat.dispose();
        all[i].rig.accentMat.dispose();
      }
    }
  }
}

