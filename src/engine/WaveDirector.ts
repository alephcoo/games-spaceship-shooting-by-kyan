import type { ArenaBounds, EnemyKind, WaveBannerState } from './types';
import type { EnemyManager, EnemySpawnSpec } from '../entities/EnemyTypes';
import type { BossEntity } from '../entities/Boss';

interface WaveScript {
  title: string;
  subtitle: string;
  isBoss: boolean;
  bossTier?: number;
  spawns: EnemySpawnSpec[];
}

/**
 * Progressive wave director pacing accessible early formations into tactical
 * multi-archetype crossfires and multi-phase Sector Boss battles.
 */
export class WaveDirector {
  wave = 0;
  wavesCleared = 0;

  private pendingSpawns: EnemySpawnSpec[] = [];
  private spawnElapsed = 0;
  private betweenWaveTimer = 0;
  private waitingNextWave = true;

  banner: WaveBannerState = {
    visible: false,
    wave: 1,
    title: 'ORBITAL PERIMETER',
    subtitle: 'HOSTILE SIGNATURES DETECTED',
    isBoss: false,
  };
  private bannerTimer = 0;

  reset(): void {
    this.wave = 0;
    this.wavesCleared = 0;
    this.pendingSpawns = [];
    this.spawnElapsed = 0;
    this.betweenWaveTimer = 0.65;
    this.waitingNextWave = true;
    this.banner.visible = false;
    this.bannerTimer = 0;
  }

  update(
    dt: number,
    bounds: ArenaBounds,
    enemies: EnemyManager,
    boss: BossEntity,
    onBannerTriggered: (isBoss: boolean) => void
  ): void {
    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) {
        this.banner.visible = false;
      }
    }

    // Drain staggered spawns
    if (this.pendingSpawns.length > 0) {
      this.spawnElapsed += dt;
      for (let i = this.pendingSpawns.length - 1; i >= 0; i--) {
        const spec = this.pendingSpawns[i];
        if ((spec.delay ?? 0) <= this.spawnElapsed) {
          enemies.spawn(
            spec.kind,
            spec.x,
            spec.z,
            spec.anchorX ?? spec.x,
            spec.anchorZ ?? -7.5,
            spec.hpScale ?? 1.0
          );
          this.pendingSpawns.splice(i, 1);
        }
      }
      return;
    }

    // Check if current wave is cleared
    if (!this.waitingNextWave) {
      if (enemies.getActiveCount() === 0 && !boss.active) {
        this.wavesCleared = this.wave;
        this.waitingNextWave = true;
        this.betweenWaveTimer = 1.45;
      }
      return;
    }

    this.betweenWaveTimer -= dt;
    if (this.betweenWaveTimer <= 0) {
      this.waitingNextWave = false;
      this.startNextWave(bounds, boss, onBannerTriggered);
    }
  }

  private startNextWave(
    bounds: ArenaBounds,
    boss: BossEntity,
    onBannerTriggered: (isBoss: boolean) => void
  ): void {
    this.wave++;
    this.spawnElapsed = 0;
    const script = this.buildWaveScript(this.wave, bounds);

    this.banner = {
      visible: true,
      wave: this.wave,
      title: script.title,
      subtitle: script.subtitle,
      isBoss: script.isBoss,
    };
    this.bannerTimer = script.isBoss ? 3.4 : 2.6;
    onBannerTriggered(script.isBoss);

    if (script.isBoss && script.bossTier) {
      boss.spawn(script.bossTier);
    }
    this.pendingSpawns = script.spawns;
  }

  private buildWaveScript(waveNum: number, bounds: ArenaBounds): WaveScript {
    const w = Math.max(8, bounds.maxX - 2.2);
    const hpScale = 1 + (waveNum - 1) * 0.14;
    const spawns: EnemySpawnSpec[] = [];

    // Every 3rd wave is a multi-phase Sector Boss + escort drones!
    if (waveNum % 3 === 0) {
      const bossTier = Math.floor(waveNum / 3);
      const titles = ['VALKYRIE-IX CORVETTE', 'HYPERION DREADNOUGHT', 'OMEGA ARCHON'];
      const title = titles[(bossTier - 1) % titles.length];

      // Flank escorts arrive slightly after boss entrance
      spawns.push(
        { kind: 'scout', x: -w * 0.72, z: -26, delay: 4.5, hpScale },
        { kind: 'scout', x: w * 0.72, z: -26, delay: 4.5, hpScale },
        { kind: 'charger', x: -w * 0.55, z: -26, anchorX: -w * 0.55, anchorZ: -11, delay: 11.5, hpScale },
        { kind: 'charger', x: w * 0.55, z: -26, anchorX: w * 0.55, anchorZ: -11, delay: 14.5, hpScale }
      );

      return {
        title,
        subtitle: `WARNING // SECTOR ${bossTier} DREADNOUGHT DETECTED`,
        isBoss: true,
        bossTier,
        spawns,
      };
    }

    if (waveNum === 1) {
      // Accessible, inviting opening wave: V-formation scouts + single striker
      for (let i = 0; i < 5; i++) {
        const offset = (i - 2) * (w * 0.34);
        spawns.push({
          kind: 'scout',
          x: offset,
          z: -25 - Math.abs(i - 2) * 2.4,
          delay: 0.4 + i * 0.28,
          hpScale: 0.9,
        });
      }
      spawns.push(
        { kind: 'striker', x: -w * 0.4, z: -26, anchorX: -w * 0.38, anchorZ: -8.2, delay: 3.4, hpScale: 0.9 },
        { kind: 'striker', x: w * 0.4, z: -26, anchorX: w * 0.38, anchorZ: -8.2, delay: 4.1, hpScale: 0.9 }
      );
      return {
        title: 'ORBITAL PERIMETER',
        subtitle: 'WAVE 01 // INTERCEPTOR SQUADRON',
        isBoss: false,
        spawns,
      };
    }

    if (waveNum === 2) {
      // Introduce rail-dasher Charger + crossfire Strikers
      for (let i = 0; i < 4; i++) {
        spawns.push({
          kind: 'scout',
          x: (i % 2 === 0 ? -1 : 1) * w * (0.3 + i * 0.14),
          z: -26,
          delay: 0.3 + i * 0.45,
          hpScale,
        });
      }
      spawns.push(
        { kind: 'striker', x: 0, z: -27, anchorX: 0, anchorZ: -8.5, delay: 2.0, hpScale },
        { kind: 'charger', x: -w * 0.55, z: -27, anchorX: -w * 0.55, anchorZ: -11.5, delay: 3.8, hpScale },
        { kind: 'charger', x: w * 0.55, z: -27, anchorX: w * 0.55, anchorZ: -11.5, delay: 4.6, hpScale },
        { kind: 'striker', x: -w * 0.48, z: -27, anchorX: -w * 0.45, anchorZ: -7.5, delay: 5.8, hpScale },
        { kind: 'striker', x: w * 0.48, z: -27, anchorX: w * 0.45, anchorZ: -7.5, delay: 6.2, hpScale }
      );
      return {
        title: 'PHALANX SWEEP',
        subtitle: 'WAVE 02 // LANCER RAIL-STRIKERS INBOUND',
        isBoss: false,
        spawns,
      };
    }

    // Wave 4, 5, 7, 8, ... Escalating tactical compositions
    const waveNames: Array<[string, string]> = [
      ['NEBULA CROSSFIRE', 'SENTINEL GYRO-GUNSHIPS ENGAGED'],
      ['IRON TEMPEST', 'HEAVY VANGUARD ASSAULT'],
      ['SOLAR VORTEX', 'HIGH-DENSITY FORMATION DETECTED'],
      ['ECLIPSE PROTOCOL', 'ELITE ORBITAL INTERCEPTORS'],
    ];
    const [title, sub] = waveNames[(waveNum - 4) % waveNames.length];
    const extraCount = Math.min(8, Math.floor(waveNum * 0.75));

    // Orbiters
    const orbiterCount = waveNum >= 5 ? 2 : 1;
    for (let i = 0; i < orbiterCount; i++) {
      const side = orbiterCount === 1 ? 0 : i === 0 ? -w * 0.42 : w * 0.42;
      spawns.push({
        kind: 'orbiter',
        x: side,
        z: -27,
        anchorX: side,
        anchorZ: -8.8,
        delay: 0.6 + i * 1.1,
        hpScale,
      });
    }

    // Strikers
    const strikerCount = 2 + Math.min(3, Math.floor(waveNum / 3));
    for (let i = 0; i < strikerCount; i++) {
      const lane = ((i / Math.max(1, strikerCount - 1)) * 2 - 1) * w * 0.65;
      spawns.push({
        kind: 'striker',
        x: lane,
        z: -27,
        anchorX: lane,
        anchorZ: -7.2 - (i % 2) * 2.2,
        delay: 1.5 + i * 0.75,
        hpScale,
      });
    }

    // Chargers & Scouts mixed waves
    const totalFlankers = 4 + extraCount;
    for (let i = 0; i < totalFlankers; i++) {
      const kind: EnemyKind = i % 3 === 1 ? 'charger' : 'scout';
      const xPos = (Math.sin(i * 2.1 + waveNum) * 0.78) * w;
      spawns.push({
        kind,
        x: xPos,
        z: -26,
        anchorX: xPos,
        anchorZ: kind === 'charger' ? -11.5 : -7.5,
        delay: 2.2 + i * 0.62,
        hpScale,
      });
    }

    return {
      title,
      subtitle: `WAVE ${String(waveNum).padStart(2, '0')} // ${sub}`,
      isBoss: false,
      spawns,
    };
  }
}

