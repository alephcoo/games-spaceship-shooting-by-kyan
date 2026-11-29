import * as THREE from 'three';
import type { ArenaBounds } from '../engine/types';
import { buildPlayerShip, type PlayerShipRig } from '../graphics/ProceduralShipBuilder';
import type { ParticleSystem } from '../engine/ParticleSystem';

export interface DamageResult {
  absorbedByShield: boolean;
  hullDamaged: boolean;
  destroyed: boolean;
  shieldDelta: number;
  hullDelta: number;
}

export class PlayerShip {
  readonly rig: PlayerShipRig;

  x = 0;
  y = 0;
  z = 6.5;
  vx = 0;
  vz = 0;

  targetX = 0;
  targetZ = 6.5;
  inputMode: 'pointer' | 'keyboard' = 'pointer';

  readonly hitboxRadius = 0.42;

  maxShield = 100;
  shield = 100;
  maxHull = 100;
  hull = 100;

  shieldRegenDelay = 3.0;
  shieldRegenRate = 18;
  timeSinceHit = 10;
  shieldRecharging = false;

  invulnTimer = 0;
  fireCooldown = 0;

  weaponTier = 1;
  weaponTierTimer = 0;

  specialMaxCooldown = 11.5;
  specialCooldown = 0;
  overdriveDuration = 3.6;
  overdriveTimeLeft = 0;
  overdriveActive = false;

  private shieldHitAge = 10;
  private shieldHitStrength = 0;
  private thrusterTrailTimer = 0;
  private visible = true;

  constructor(scene: THREE.Scene) {
    this.rig = buildPlayerShip();
    this.rig.root.position.set(this.x, this.y, this.z);
    scene.add(this.rig.root);
  }

  reset(): void {
    this.x = 0;
    this.y = 0;
    this.z = 6.5;
    this.vx = 0;
    this.vz = 0;
    this.targetX = 0;
    this.targetZ = 6.5;
    this.shield = this.maxShield;
    this.hull = this.maxHull;
    this.timeSinceHit = 10;
    this.shieldRecharging = false;
    this.invulnTimer = 0;
    this.fireCooldown = 0;
    this.weaponTier = 1;
    this.weaponTierTimer = 0;
    this.specialCooldown = 0;
    this.overdriveTimeLeft = 0;
    this.overdriveActive = false;
    this.shieldHitAge = 10;
    this.shieldHitStrength = 0;
    this.visible = true;
    this.rig.root.visible = true;
    this.rig.hullGroup.visible = true;
    this.rig.root.position.set(this.x, this.y, this.z);
    this.rig.hullGroup.rotation.set(0, 0, 0);
  }

  setVisible(visible: boolean): void {
    this.visible = visible;
    this.rig.root.visible = visible;
  }

  setPointerTarget(tx: number, tz: number, bounds: ArenaBounds): void {
    this.inputMode = 'pointer';
    this.targetX = Math.max(bounds.minX, Math.min(bounds.maxX, tx));
    this.targetZ = Math.max(bounds.minZ, Math.min(bounds.maxZ, tz));
  }

  updateTitleIdle(elapsed: number): void {
    this.x = 0;
    this.z = 0;
    this.rig.root.position.set(0, Math.sin(elapsed * 1.6) * 0.28, 0);
    this.rig.hullGroup.rotation.z = Math.sin(elapsed * 0.9) * 0.11;
    this.rig.hullGroup.rotation.x = Math.cos(elapsed * 1.1) * 0.05;

    this.rig.diegeticMat.uniforms.uVisible.value = 0.0;
    this.rig.shieldMat.uniforms.uTime.value = elapsed;
    this.rig.shieldMat.uniforms.uIntensity.value = 0.06;
    this.rig.shieldMat.uniforms.uHitStrength.value = 0.0;
    (this.rig.hitboxDot.material as THREE.MeshBasicMaterial).opacity = 0;

    for (const cone of this.rig.thrusters) {
      const flicker = 0.72 + Math.sin(elapsed * 28) * 0.1;
      cone.scale.set(0.85, 0.85, flicker);
    }
  }

  update(
    dt: number,
    elapsed: number,
    bounds: ArenaBounds,
    keyDirX: number,
    keyDirZ: number,
    particles: ParticleSystem,
    dangerProximity: number,
    onShieldRechargeStart: () => void
  ): void {
    if (!this.visible) return;

    // Movement: smooth pointer follow OR responsive WASD/Arrow velocity
    if (keyDirX !== 0 || keyDirZ !== 0) {
      this.inputMode = 'keyboard';
    }

    if (this.inputMode === 'pointer') {
      const followRate = 1 - Math.exp(-15.5 * dt);
      const prevX = this.x;
      const prevZ = this.z;
      this.x += (this.targetX - this.x) * followRate;
      this.z += (this.targetZ - this.z) * followRate;
      const invDt = dt > 0.0001 ? 1 / dt : 60;
      this.vx = (this.x - prevX) * invDt;
      this.vz = (this.z - prevZ) * invDt;
    } else {
      const maxSpeed = this.overdriveActive ? 26 : 21;
      const len = Math.hypot(keyDirX, keyDirZ);
      const nx = len > 0 ? keyDirX / len : 0;
      const nz = len > 0 ? keyDirZ / len : 0;
      const desiredVx = nx * maxSpeed;
      const desiredVz = nz * maxSpeed;
      const accel = len > 0 ? 1 - Math.exp(-14 * dt) : 1 - Math.exp(-11 * dt);
      this.vx += (desiredVx - this.vx) * accel;
      this.vz += (desiredVz - this.vz) * accel;
      this.x += this.vx * dt;
      this.z += this.vz * dt;
      this.targetX = this.x;
      this.targetZ = this.z;
    }

    // Clamp cleanly inside visible arena
    this.x = Math.max(bounds.minX, Math.min(bounds.maxX, this.x));
    this.z = Math.max(bounds.minZ, Math.min(bounds.maxZ, this.z));

    this.rig.root.position.set(this.x, this.y, this.z);

    // Dynamic ship bank/roll & pitch based on velocity
    const targetRoll = Math.max(-0.55, Math.min(0.55, -this.vx * 0.032));
    const targetPitch = Math.max(-0.24, Math.min(0.24, -this.vz * 0.016));
    const rotBlend = 1 - Math.exp(-13 * dt);
    this.rig.hullGroup.rotation.z += (targetRoll - this.rig.hullGroup.rotation.z) * rotBlend;
    this.rig.hullGroup.rotation.x += (targetPitch - this.rig.hullGroup.rotation.x) * rotBlend;

    // Cooldowns & timers
    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    if (this.fireCooldown > 0) this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    if (this.specialCooldown > 0) this.specialCooldown = Math.max(0, this.specialCooldown - dt);

    if (this.overdriveActive) {
      this.overdriveTimeLeft -= dt;
      if (this.overdriveTimeLeft <= 0) {
        this.overdriveActive = false;
        this.overdriveTimeLeft = 0;
      }
    }

    if (this.weaponTier > 1) {
      this.weaponTierTimer -= dt;
      if (this.weaponTierTimer <= 0) {
        this.weaponTier = 1;
        this.weaponTierTimer = 0;
      }
    }

    // Shield regeneration
    this.timeSinceHit += dt;
    if (this.shield < this.maxShield && this.timeSinceHit >= this.shieldRegenDelay) {
      if (!this.shieldRecharging) {
        this.shieldRecharging = true;
        onShieldRechargeStart();
      }
      this.shield = Math.min(this.maxShield, this.shield + this.shieldRegenRate * dt);
    } else {
      this.shieldRecharging = false;
    }

    // Invulnerability hull blink (subtle, never completely invisible)
    if (this.invulnTimer > 0) {
      this.rig.hullGroup.visible = Math.floor(elapsed * 26) % 2 === 0;
    } else {
      this.rig.hullGroup.visible = true;
    }

    // Thruster visual + plasma particles
    const speedBoost = Math.max(0, -this.vz * 0.025);
    const overdriveScale = this.overdriveActive ? 1.85 : 1.0;
    for (const cone of this.rig.thrusters) {
      const flicker = (0.85 + Math.sin(elapsed * 42 + this.x) * 0.15 + speedBoost) * overdriveScale;
      cone.scale.set(
        this.overdriveActive ? 1.35 : 1.0,
        this.overdriveActive ? 1.35 : 1.0,
        Math.max(0.55, flicker)
      );
    }

    this.thrusterTrailTimer += dt;
    const trailInterval = this.overdriveActive ? 0.018 : 0.032;
    if (this.thrusterTrailTimer >= trailInterval) {
      this.thrusterTrailTimer = 0;
      particles.emitEngineTrail(this.x - 0.31, this.y, this.z + 1.05, this.overdriveActive);
      particles.emitEngineTrail(this.x + 0.31, this.y, this.z + 1.05, this.overdriveActive);

      // Wingtip ion contrails during sharp banking or overdrive
      if (this.overdriveActive || Math.abs(this.vx) > 9.5) {
        const bankY = Math.sin(this.rig.hullGroup.rotation.z) * 1.18;
        particles.emitSpark(
          this.x - 1.18,
          this.y - bankY,
          this.z + 0.78,
          0,
          0,
          12,
          0.2,
          1.4,
          2.2,
          0.16,
          0.06,
          0.55,
          0.92
        );
        particles.emitSpark(
          this.x + 1.18,
          this.y + bankY,
          this.z + 0.78,
          0,
          0,
          12,
          0.2,
          1.4,
          2.2,
          0.16,
          0.06,
          0.55,
          0.92
        );
      }
    }

    // Shield shader update
    this.shieldHitAge += dt;
    this.rig.shieldMat.uniforms.uTime.value = elapsed;
    this.rig.shieldMat.uniforms.uHitAge.value = this.shieldHitAge;
    this.rig.shieldMat.uniforms.uHitStrength.value = this.shieldHitStrength;
    const baseShieldGlow =
      this.shield <= 0
        ? 0.0
        : this.shieldRecharging
          ? 0.16 + 0.08 * Math.sin(elapsed * 8)
          : this.overdriveActive
            ? 0.22
            : 0.04;
    this.rig.shieldMat.uniforms.uIntensity.value = baseShieldGlow;

    // Accent trim color shift during Overdrive
    const trimMat = this.rig.accentMats[0];
    if (this.overdriveActive) {
      trimMat.emissive.setHex(0xfde047);
      trimMat.emissiveIntensity = 3.2;
    } else {
      trimMat.emissive.setHex(0x22d3ee);
      trimMat.emissiveIntensity = 2.4;
    }

    // Subtle hitbox core crystal lights up when bullets approach
    const hitboxMat = this.rig.hitboxDot.material as THREE.MeshBasicMaterial;
    hitboxMat.opacity = Math.min(0.85, dangerProximity * 0.85);

    // Diegetic 3D curved arc gauges beneath ship
    const specialReadyRatio = this.overdriveActive
      ? 1.0
      : Math.max(0, Math.min(1, 1 - this.specialCooldown / this.specialMaxCooldown));
    this.rig.diegeticMat.uniforms.uTime.value = elapsed;
    this.rig.diegeticMat.uniforms.uShield.value = this.shield / this.maxShield;
    this.rig.diegeticMat.uniforms.uHull.value = this.hull / this.maxHull;
    this.rig.diegeticMat.uniforms.uSpecial.value = specialReadyRatio;
    this.rig.diegeticMat.uniforms.uOverdriveActive.value = this.overdriveActive ? 1.0 : 0.0;
    this.rig.diegeticMat.uniforms.uShieldRecharging.value = this.shieldRecharging ? 1.0 : 0.0;
    this.rig.diegeticMat.uniforms.uVisible.value = 1.0;
  }

  canTriggerSpecial(): boolean {
    return this.specialCooldown <= 0 && !this.overdriveActive;
  }

  activateSpecial(): boolean {
    if (!this.canTriggerSpecial()) return false;
    this.overdriveActive = true;
    this.overdriveTimeLeft = this.overdriveDuration;
    this.specialCooldown = this.specialMaxCooldown;
    // Brief grace shield boost on activation
    this.shield = Math.min(this.maxShield, this.shield + 20);
    this.invulnTimer = Math.max(this.invulnTimer, 0.75);
    return true;
  }

  shaveSpecialCooldown(seconds: number): void {
    if (this.overdriveActive) return;
    this.specialCooldown = Math.max(0, this.specialCooldown - seconds);
  }

  addShieldAndHull(shieldGain: number, hullGain: number): void {
    this.shield = Math.min(this.maxShield, this.shield + shieldGain);
    this.hull = Math.min(this.maxHull, this.hull + hullGain);
  }

  upgradeWeapon(): boolean {
    const upgraded = this.weaponTier < 3;
    this.weaponTier = Math.min(3, this.weaponTier + 1);
    this.weaponTierTimer = 16.0;
    return upgraded;
  }

  applyDamage(amount: number, sourceX: number, sourceZ: number): DamageResult {
    if (this.invulnTimer > 0) {
      return {
        absorbedByShield: false,
        hullDamaged: false,
        destroyed: false,
        shieldDelta: 0,
        hullDelta: 0,
      };
    }

    this.timeSinceHit = 0;
    this.shieldRecharging = false;

    const dx = sourceX - this.x;
    const dz = sourceZ - this.z;
    const len = Math.hypot(dx, dz) || 1;
    this.rig.shieldMat.uniforms.uHitDir.value.set(dx / len, 0.25, dz / len).normalize();
    this.shieldHitAge = 0;
    this.shieldHitStrength = 1.35;

    let remaining = amount;
    let shieldDelta = 0;
    let hullDelta = 0;

    if (this.shield > 0) {
      const absorbed = Math.min(this.shield, remaining);
      this.shield -= absorbed;
      remaining -= absorbed;
      shieldDelta = -absorbed;
    }

    if (remaining > 0) {
      this.hull = Math.max(0, this.hull - remaining);
      hullDelta = -remaining;
      this.invulnTimer = 0.9;
    } else {
      this.invulnTimer = 0.42;
    }

    return {
      absorbedByShield: shieldDelta < 0 && hullDelta === 0,
      hullDamaged: hullDelta < 0,
      destroyed: this.hull <= 0,
      shieldDelta,
      hullDelta,
    };
  }
}

