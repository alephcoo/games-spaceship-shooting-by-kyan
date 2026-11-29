import { describe, expect, it, vi } from 'vitest';
import { WaveDirector } from '../WaveDirector';
import type { ArenaBounds } from '../types';
import type { EnemyManager } from '../../entities/EnemyTypes';
import type { BossEntity } from '../../entities/Boss';

describe('WaveDirector', () => {
  const bounds: ArenaBounds = { minX: -16, maxX: 16, minZ: -13, maxZ: 10 };

  it('starts Wave 1 cleanly and triggers a Sector Boss every 3rd wave', () => {
    const director = new WaveDirector();
    const spawnedKinds: string[] = [];
    let activeEnemies = 0;

    const mockEnemies = {
      spawn: vi.fn((kind: string) => {
        spawnedKinds.push(kind);
        activeEnemies++;
        return null;
      }),
      getActiveCount: vi.fn(() => activeEnemies),
    } as unknown as EnemyManager;

    const mockBoss = {
      active: false,
      spawn: vi.fn(() => {
        mockBoss.active = true;
      }),
    } as unknown as BossEntity;

    const bannerSpy = vi.fn();

    // Advance past initial between-wave delay (0.65s) -> triggers Wave 1
    director.update(0.7, bounds, mockEnemies, mockBoss, bannerSpy);
    expect(director.wave).toBe(1);
    expect(director.banner.isBoss).toBe(false);
    expect(bannerSpy).toHaveBeenCalledWith(false);

    // Drain Wave 1 staggered spawns (over 5s)
    for (let i = 0; i < 6; i++) {
      director.update(1.0, bounds, mockEnemies, mockBoss, bannerSpy);
    }
    expect(spawnedKinds).toContain('scout');
    expect(spawnedKinds).toContain('striker');

    // Clear Wave 1 and advance to Wave 2
    activeEnemies = 0;
    director.update(0.1, bounds, mockEnemies, mockBoss, bannerSpy);
    expect(director.wavesCleared).toBe(1);
    director.update(1.5, bounds, mockEnemies, mockBoss, bannerSpy);
    expect(director.wave).toBe(2);

    // Drain Wave 2 spawns
    for (let i = 0; i < 8; i++) {
      director.update(1.0, bounds, mockEnemies, mockBoss, bannerSpy);
    }
    expect(spawnedKinds).toContain('charger');

    // Clear Wave 2 and advance to Wave 3 (Boss Wave!)
    activeEnemies = 0;
    director.update(0.1, bounds, mockEnemies, mockBoss, bannerSpy);
    expect(director.wavesCleared).toBe(2);
    director.update(1.5, bounds, mockEnemies, mockBoss, bannerSpy);

    expect(director.wave).toBe(3);
    expect(director.banner.isBoss).toBe(true);
    expect(mockBoss.spawn).toHaveBeenCalledWith(1);
    expect(bannerSpy).toHaveBeenLastCalledWith(true);
  });
});

