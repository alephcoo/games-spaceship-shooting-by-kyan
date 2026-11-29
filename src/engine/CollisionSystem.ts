import type { BossEntity } from '../entities/Boss';
import type { EnemyManager } from '../entities/EnemyTypes';
import type { PickupSystem } from '../entities/Pickups';
import type { PlayerShip } from '../entities/PlayerShip';
import type { ProjectileSystem } from '../entities/Projectiles';
import type { PickupKind } from './types';

export interface CollisionCallbacks {
  onEnemyHit: (x: number, z: number, damage: number, critical: boolean, killed: boolean, scoreGain: number, panX: number) => void;
  onBossHit: (x: number, z: number, damage: number, critical: boolean, phaseChanged: boolean, defeated: boolean, panX: number) => void;
  onPlayerDamaged: (absorbedByShield: boolean, hullDamaged: boolean, destroyed: boolean, amount: number) => void;
  onPickupCollected: (kind: PickupKind, x: number, z: number) => void;
}

export function pointToSegmentDistSq(
  px: number,
  pz: number,
  x1: number,
  z1: number,
  x2: number,
  z2: number
): number {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const lenSq = dx * dx + dz * dz;
  if (lenSq < 0.00001) {
    const ox = px - x1;
    const oz = pz - z1;
    return ox * ox + oz * oz;
  }
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (pz - z1) * dz) / lenSq));
  const cx = x1 + t * dx;
  const cz = z1 + t * dz;
  const ox = px - cx;
  const oz = pz - cz;
  return ox * ox + oz * oz;
}

export interface CollisionResolveResult {
  dangerProximity: number;
  grazed: boolean;
}

/**
 * Handles all XZ-plane hitbox collisions, magnetic pickups, sweeping boss laser beams,
 * and measures bullet proximity for the diegetic core hitbox & graze bonus.
 */
export class CollisionSystem {
  private hitsRecorded = 0;

  resetStats(): void {
    this.hitsRecorded = 0;
  }

  getHitsRecorded(): number {
    return this.hitsRecorded;
  }

  resolve(
    player: PlayerShip,
    enemies: EnemyManager,
    boss: BossEntity,
    projectiles: ProjectileSystem,
    pickups: PickupSystem,
    arenaHalfWidth: number,
    callbacks: CollisionCallbacks
  ): CollisionResolveResult {
    const invHalfW = 1 / Math.max(10, arenaHalfWidth);

    // 1. Player bolts vs Enemies & Boss
    const pBolts = projectiles.playerPool.active;
    for (let bi = pBolts.length - 1; bi >= 0; bi--) {
      const bolt = pBolts[bi];
      let consumed = false;

      // Check Boss first if active
      if (boss.active) {
        const dx = bolt.x - boss.x;
        const dz = bolt.z - boss.z;
        const hitR = boss.radius + bolt.radius;
        if (dx * dx + dz * dz <= hitR * hitR) {
          this.hitsRecorded++;
          const res = boss.applyDamage(bolt.damage, bolt.x, bolt.z);
          callbacks.onBossHit(
            bolt.x,
            bolt.z,
            bolt.damage,
            bolt.overdrive,
            res.phaseChanged,
            res.defeated,
            bolt.x * invHalfW
          );

          if (bolt.pierceLeft > 0) {
            bolt.pierceLeft--;
            bolt.z -= 1.2; // Advance past hit edge
          } else {
            consumed = true;
          }
        }
      }

      if (consumed) {
        projectiles.playerPool.releaseAt(bi);
        continue;
      }

      // Check standard enemy pools
      enemies.forEachActive((enemy, kind, activeIdx) => {
        if (consumed) return;
        const dx = bolt.x - enemy.x;
        const dz = bolt.z - enemy.z;
        const hitR = enemy.radius + bolt.radius;
        if (dx * dx + dz * dz <= hitR * hitR) {
          this.hitsRecorded++;
          enemy.hp -= bolt.damage;
          enemy.hitFlashTimer = 0.1;
          const killed = enemy.hp <= 0;

          callbacks.onEnemyHit(
            bolt.x,
            bolt.z,
            bolt.damage,
            bolt.overdrive,
            killed,
            enemy.scoreValue,
            enemy.x * invHalfW
          );

          if (killed) {
            enemies.release(kind, activeIdx);
          }

          if (bolt.pierceLeft > 0) {
            bolt.pierceLeft--;
          } else {
            consumed = true;
          }
        }
      });

      if (consumed) {
        projectiles.playerPool.releaseAt(bi);
      }
    }

    // 2. Enemy bolts vs Generous Player Core Hitbox + Danger Proximity measurement
    let minDangerDistSq = 999;
    const eBolts = projectiles.enemyPool.active;
    for (let i = eBolts.length - 1; i >= 0; i--) {
      const bolt = eBolts[i];
      const dx = bolt.x - player.x;
      const dz = bolt.z - player.z;
      const distSq = dx * dx + dz * dz;
      if (distSq < minDangerDistSq) minDangerDistSq = distSq;

      const hitR = player.hitboxRadius + bolt.radius;
      if (distSq <= hitR * hitR) {
        const dmg = bolt.damage;
        const bx = bolt.x;
        const bz = bolt.z;
        projectiles.enemyPool.releaseAt(i);

        const res = player.applyDamage(dmg, bx, bz);
        if (res.absorbedByShield || res.hullDamaged || res.destroyed) {
          callbacks.onPlayerDamaged(res.absorbedByShield, res.hullDamaged, res.destroyed, dmg);
        }
      }
    }

    // 3. Boss sweeping rail-lasers vs Player
    if (boss.active) {
      for (const beam of boss.activeBeams) {
        if (!beam.active) continue;
        const distSq = pointToSegmentDistSq(
          player.x,
          player.z,
          beam.x1,
          beam.z1,
          beam.x2,
          beam.z2
        );
        if (distSq < minDangerDistSq) minDangerDistSq = distSq;

        const beamHitR = player.hitboxRadius + 0.32;
        if (distSq <= beamHitR * beamHitR) {
          const res = player.applyDamage(32, boss.x, boss.z);
          if (res.absorbedByShield || res.hullDamaged || res.destroyed) {
            callbacks.onPlayerDamaged(res.absorbedByShield, res.hullDamaged, res.destroyed, 32);
          }
        }
      }
    }

    // 4. Enemy hull ramming vs Player
    enemies.forEachActive((enemy, kind, activeIdx) => {
      const dx = enemy.x - player.x;
      const dz = enemy.z - player.z;
      const hitR = player.hitboxRadius + enemy.radius * 0.72;
      if (dx * dx + dz * dz <= hitR * hitR) {
        const res = player.applyDamage(28, enemy.x, enemy.z);
        enemy.hp -= 60;
        enemy.hitFlashTimer = 0.1;
        if (enemy.hp <= 0) {
          callbacks.onEnemyHit(
            enemy.x,
            enemy.z,
            60,
            false,
            true,
            enemy.scoreValue,
            enemy.x * invHalfW
          );
          enemies.release(kind, activeIdx);
        }
        if (res.absorbedByShield || res.hullDamaged || res.destroyed) {
          callbacks.onPlayerDamaged(res.absorbedByShield, res.hullDamaged, res.destroyed, 28);
        }
      }
    });

    // 5. Magnetic Pickups collection
    const pickupList = pickups.pool.active;
    const collectR = 1.25;
    const collectSq = collectR * collectR;
    for (let i = pickupList.length - 1; i >= 0; i--) {
      const p = pickupList[i];
      const dx = p.x - player.x;
      const dz = p.z - player.z;
      if (dx * dx + dz * dz <= collectSq) {
        const kind = p.kind;
        const px = p.x;
        const pz = p.z;
        pickups.pool.releaseAt(i);
        callbacks.onPickupCollected(kind, px, pz);
      }
    }

    const minDist = Math.sqrt(minDangerDistSq);
    const dangerProximity = minDist < 4.2 ? 1 - minDist / 4.2 : 0;
    const grazed = minDist > player.hitboxRadius + 0.28 && minDist < 1.38;
    return { dangerProximity, grazed };
  }
}

