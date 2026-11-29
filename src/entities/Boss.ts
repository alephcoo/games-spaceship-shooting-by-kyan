import * as THREE from 'three';
import type { ArenaBounds, BossHudState, TelegraphLineItem } from '../engine/types';
import { buildBossMesh, type BossMeshRig } from '../graphics/ProceduralShipBuilder';
import type { ProjectileSystem } from './Projectiles';
import type { ParticleSystem } from '../engine/ParticleSystem';

export interface BossLaserBeam {
  active: boolean;
  x1: number;
  z1: number;
  x2: number;
  z2: number;
}

const BOSS_PROFILES = [
  { name: 'VALKYRIE-IX', subtitle: 'SIEGE INTERCEPTOR CORVETTE' },
  { name: 'HYPERION', subtitle: 'HEAVY ORBITAL DREADNOUGHT' },
  { name: 'OMEGA ARCHON', subtitle: 'APEX SINGULARITY CARRIER' },
];

/**
 * Multi-phase Sector Boss entity featuring articulated turrets, phase shield breaks,
 * radial plasma curtains, and sweeping dual rail-lasers with clear telegraphs.
 */
export class BossEntity {
  private rig: BossMeshRig | null = null;
  private readonly scene: THREE.Scene;

  // Dual 3D laser beam meshes
  private readonly beamMeshes: THREE.Mesh[] = [];
  readonly activeBeams: BossLaserBeam[] = [
    { active: false, x1: 0, z1: 0, x2: 0, z2: 0 },
    { active: false, x1: 0, z1: 0, x2: 0, z2: 0 },
  ];

  active = false;
  tier = 1;
  name = 'VALKYRIE-IX';
  subtitle = 'SIEGE INTERCEPTOR CORVETTE';

  x = 0;
  y = 0;
  z = -28;
  vx = 0;
  radius = 3.4;

  hp = 1400;
  maxHp = 1400;
  phase: 1 | 2 | 3 = 1;

  private age = 0;
  private hitFlashTimer = 0;
  private shieldHitAge = 10;
  private shieldHitStrength = 0;
  private stunTimer = 0;

  private patternTimer = 1.6;
  private radialTimer = 2.4;
  private spiralOffset = 0;

  // Sweeping laser state
  private laserState: 'idle' | 'telegraph' | 'firing' = 'idle';
  private laserTimer = 0;
  private laserBaseAngle = Math.PI / 2;
  private laserSweepDir = 1;

  constructor(scene: THREE.Scene) {
    this.scene = scene;

    const beamGeo = new THREE.CylinderGeometry(0.18, 0.18, 1, 8);
    beamGeo.rotateX(Math.PI / 2);
    beamGeo.translate(0, 0, 0.5); // Extends from 0 to +1 along Z
    const beamMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(3.2, 0.45, 0.9),
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });

    for (let i = 0; i < 2; i++) {
      const m = new THREE.Mesh(beamGeo, beamMat);
      m.visible = false;
      this.scene.add(m);
      this.beamMeshes.push(m);
    }
  }

  spawn(bossTier: number): void {
    if (this.rig) {
      this.scene.remove(this.rig.root);
    }
    this.tier = bossTier;
    this.rig = buildBossMesh(bossTier);
    this.rig.root.rotation.y = Math.PI; // Face +Z toward player
    this.scene.add(this.rig.root);

    const profile = BOSS_PROFILES[(bossTier - 1) % BOSS_PROFILES.length];
    this.name =
      bossTier > BOSS_PROFILES.length
        ? `${profile.name} MK-${bossTier}`
        : profile.name;
    this.subtitle = profile.subtitle;

    this.maxHp = 1350 + (bossTier - 1) * 780;
    this.hp = this.maxHp;
    this.phase = 1;

    this.active = true;
    this.x = 0;
    this.y = 0;
    this.z = -28;
    this.vx = 0;
    this.age = 0;
    this.hitFlashTimer = 0;
    this.stunTimer = 0;
    this.patternTimer = 1.6;
    this.radialTimer = 2.1;
    this.laserState = 'idle';
    this.laserTimer = 4.2;
    this.hideBeams();
  }

  private hideBeams(): void {
    for (let i = 0; i < 2; i++) {
      this.beamMeshes[i].visible = false;
      this.activeBeams[i].active = false;
    }
  }

  applyDamage(
    amount: number,
    hitX: number,
    hitZ: number
  ): { phaseChanged: boolean; defeated: boolean } {
    if (!this.active) return { phaseChanged: false, defeated: false };

    this.hp = Math.max(0, this.hp - amount);
    this.hitFlashTimer = 0.08;

    if (this.rig) {
      const dx = hitX - this.x;
      const dz = hitZ - this.z;
      const len = Math.hypot(dx, dz) || 1;
      this.rig.shieldMat.uniforms.uHitDir.value.set(dx / len, 0.2, dz / len).normalize();
      this.shieldHitAge = 0;
      this.shieldHitStrength = 0.85;
    }

    const ratio = this.hp / this.maxHp;
    const prevPhase = this.phase;
    if (ratio <= 0.25) {
      this.phase = 3;
    } else if (ratio <= 0.6) {
      this.phase = 2;
    } else {
      this.phase = 1;
    }

    const phaseChanged = this.phase !== prevPhase && this.hp > 0;
    if (phaseChanged) {
      this.shieldHitAge = 0;
      this.shieldHitStrength = 1.8;
      this.laserState = 'idle';
      this.laserTimer = 1.6;
      this.hideBeams();
    }

    return {
      phaseChanged,
      defeated: this.hp <= 0,
    };
  }

  applyStun(duration: number): void {
    if (!this.active) return;
    this.stunTimer = Math.max(this.stunTimer, duration * 0.55);
  }

  update(
    dt: number,
    elapsed: number,
    playerX: number,
    playerZ: number,
    bounds: ArenaBounds,
    projectiles: ProjectileSystem,
    particles: ParticleSystem,
    telegraphs: TelegraphLineItem[],
    onTelegraphSound: () => void
  ): void {
    if (!this.active || !this.rig) return;

    this.age += dt;
    this.shieldHitAge += dt;

    // Hit flash
    if (this.hitFlashTimer > 0) {
      this.hitFlashTimer = Math.max(0, this.hitFlashTimer - dt);
      const f = this.hitFlashTimer / 0.08;
      this.rig.hullMat.emissive.setRGB(0.6 * f, 0.9 * f, 1.0 * f);
      this.rig.hullMat.emissiveIntensity = 1.8 * f;
    } else {
      this.rig.hullMat.emissive.setHex(0x000000);
      this.rig.hullMat.emissiveIntensity = 0;
    }

    // Shield shader update
    this.rig.shieldMat.uniforms.uTime.value = elapsed;
    this.rig.shieldMat.uniforms.uHitAge.value = this.shieldHitAge;
    this.rig.shieldMat.uniforms.uHitStrength.value = this.shieldHitStrength;
    this.rig.shieldMat.uniforms.uIntensity.value = this.phase === 3 ? 0.16 : 0.08;

    // Rotate core crystal
    this.rig.coreGroup.rotation.y += dt * (this.phase === 3 ? 4.2 : 2.1);

    // Smooth entry from deep space
    const targetZ = -10.2;
    if (this.z < targetZ - 0.3) {
      this.z += (targetZ - this.z) * Math.min(1, dt * 2.5);
      this.rig.root.position.set(this.x, this.y, this.z);
      this.hideBeams();
      return;
    }

    if (this.stunTimer > 0) {
      this.stunTimer = Math.max(0, this.stunTimer - dt);
      this.hideBeams();
      this.rig.root.position.set(this.x + Math.sin(elapsed * 50) * 0.12, this.y, this.z);
      return;
    }

    // Lateral sweeping motion (scales up in Phase 2 & 3)
    const strafeAmp = Math.max(4, bounds.maxX - 5.5);
    const strafeFreq = this.phase === 3 ? 0.95 : this.phase === 2 ? 0.72 : 0.52;
    const targetX = Math.sin(this.age * strafeFreq) * strafeAmp;
    this.vx = (targetX - this.x) * 2.6;
    this.x += this.vx * dt;
    this.z = targetZ + Math.cos(this.age * 1.1) * 0.8;

    this.rig.root.position.set(this.x, this.y, this.z);
    this.rig.bodyGroup.rotation.z = Math.max(-0.22, Math.min(0.22, -this.vx * 0.018));

    // Aim turrets smoothly toward player (unless firing sweeping rail-lasers)
    const aimAngle = Math.atan2(playerX - this.x, playerZ - this.z);
    if (this.laserState === 'idle') {
      this.rig.leftTurret.rotation.y = aimAngle;
      this.rig.rightTurret.rotation.y = aimAngle;
    }

    // Pattern 1: Turret aimed volleys
    this.patternTimer -= dt;
    if (this.patternTimer <= 0) {
      this.patternTimer = this.phase === 3 ? 1.15 : this.phase === 2 ? 1.45 : 1.75;
      const turretOffsets = [-1.95, 1.95];
      for (const txOff of turretOffsets) {
        const sx = this.x + txOff;
        const sz = this.z + 0.7;
        const dx = playerX - sx;
        const dz = playerZ - sz;
        const base = Math.atan2(dz, dx);
        const count = this.phase >= 2 ? 3 : 2;
        const spread = 0.16;
        for (let k = 0; k < count; k++) {
          const offset = (k - (count - 1) / 2) * spread;
          const a = base + offset;
          const spd = 14.5 + this.tier * 1.1;
          projectiles.spawnEnemyBolt(
            sx,
            sz,
            Math.cos(a) * spd,
            Math.sin(a) * spd,
            18,
            0.36,
            2.9,
            0.45,
            0.55
          );
        }
      }
    }

    // Pattern 2: Radial Bullet Curtains with readable lanes
    this.radialTimer -= dt;
    if (this.radialTimer <= 0) {
      this.radialTimer = this.phase === 3 ? 2.1 : this.phase === 2 ? 2.6 : 3.1;
      const spokes = this.phase === 3 ? 12 : this.phase === 2 ? 10 : 8;
      const spd = 10.5 + this.tier * 0.8;
      for (let i = 0; i < spokes; i++) {
        const ang = this.spiralOffset + (i * Math.PI * 2) / spokes;
        projectiles.spawnEnemyBolt(
          this.x,
          this.z + 0.5,
          Math.cos(ang) * spd,
          Math.sin(ang) * spd,
          16,
          0.35,
          2.6,
          0.4,
          2.9
        );
      }
      this.spiralOffset += 0.35;
      particles.emitShockwave(this.x, 0.2, this.z, 0.8, 3.8, 2.4, 0.4, 1.8, 0.35);
    }

    // Pattern 3 (Phase 2+): Twin Sweeping Rail-Lasers with generous telegraph
    if (this.phase >= 2) {
      this.laserTimer -= dt;
      if (this.laserState === 'idle' && this.laserTimer <= 0) {
        this.laserState = 'telegraph';
        this.laserTimer = 1.05;
        this.laserSweepDir = Math.random() > 0.5 ? 1 : -1;
        this.laserBaseAngle = Math.PI / 2 - this.laserSweepDir * 0.45;
        onTelegraphSound();
      } else if (this.laserState === 'telegraph') {
        const prog = 1 - Math.max(0, this.laserTimer / 1.05);
        for (const side of [-1, 1]) {
          const sx = this.x + side * 1.95;
          const sz = this.z + 0.6;
          const ang = this.laserBaseAngle + side * 0.14;
          telegraphs.push({
            x1: sx,
            z1: sz,
            x2: sx + Math.cos(ang) * 38,
            z2: sz + Math.sin(ang) * 38,
            color: 'rgba(244, 63, 94, 0.95)',
            progress: prog,
            width: 3.2,
          });
        }
        if (this.laserTimer <= 0) {
          this.laserState = 'firing';
          this.laserTimer = 1.35;
        }
      } else if (this.laserState === 'firing') {
        const t = 1 - Math.max(0, this.laserTimer / 1.35);
        const sweep = this.laserBaseAngle + this.laserSweepDir * t * 0.9;
        const beamLen = 40;

        for (let idx = 0; idx < 2; idx++) {
          const side = idx === 0 ? -1 : 1;
          const sx = this.x + side * 1.95;
          const sz = this.z + 0.6;
          const ang = sweep + side * 0.14;
          const ex = sx + Math.cos(ang) * beamLen;
          const ez = sz + Math.sin(ang) * beamLen;

          this.activeBeams[idx].active = true;
          this.activeBeams[idx].x1 = sx;
          this.activeBeams[idx].z1 = sz;
          this.activeBeams[idx].x2 = ex;
          this.activeBeams[idx].z2 = ez;

          const mesh = this.beamMeshes[idx];
          mesh.visible = true;
          mesh.position.set(sx, 0.15, sz);
          mesh.lookAt(ex, 0.15, ez);
          const pulse = 1 + Math.sin(elapsed * 45) * 0.22;
          mesh.scale.set(pulse, pulse, beamLen);
        }

        if (this.laserTimer <= 0) {
          this.laserState = 'idle';
          this.laserTimer = this.phase === 3 ? 3.2 : 4.4;
          this.hideBeams();
        }
      }
    }
  }

  getHudState(): BossHudState {
    return {
      active: this.active,
      name: this.name,
      subtitle: this.subtitle,
      hp: this.hp,
      maxHp: this.maxHp,
      phase: this.phase,
      hitFlash: this.hitFlashTimer > 0 ? 1 : 0,
    };
  }

  clear(): void {
    this.active = false;
    this.hideBeams();
    if (this.rig) {
      this.scene.remove(this.rig.root);
      this.rig = null;
    }
  }

  dispose(): void {
    this.clear();
    for (const m of this.beamMeshes) {
      this.scene.remove(m);
    }
    if (this.beamMeshes[0]) {
      this.beamMeshes[0].geometry.dispose();
      (this.beamMeshes[0].material as THREE.Material).dispose();
    }
  }
}

