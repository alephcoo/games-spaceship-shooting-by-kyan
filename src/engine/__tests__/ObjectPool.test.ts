import { describe, expect, it } from 'vitest';
import { ObjectPool, type Poolable } from '../ObjectPool';

interface DummyItem extends Poolable {
  id: number;
}

describe('ObjectPool', () => {
  it('pre-allocates fixed capacity and tracks active items densely', () => {
    const pool = new ObjectPool<DummyItem>(3, (id) => ({ active: false, id }));
    expect(pool.activeCount).toBe(0);
    expect(pool.allItems).toHaveLength(3);

    const a = pool.acquire();
    const b = pool.acquire();
    const c = pool.acquire();
    const overflow = pool.acquire();

    expect(a?.active).toBe(true);
    expect(b?.active).toBe(true);
    expect(c?.active).toBe(true);
    expect(overflow).toBeNull();
    expect(pool.activeCount).toBe(3);
  });

  it('swap-removes released items and recycles them cleanly', () => {
    const pool = new ObjectPool<DummyItem>(3, (id) => ({ active: false, id }));
    const a = pool.acquire()!;
    const b = pool.acquire()!;
    const c = pool.acquire()!;

    // Release middle item (index 1)
    const middleId = pool.active[1].id;
    pool.releaseAt(1);

    expect(pool.activeCount).toBe(2);
    expect([a, b, c].find((item) => item.id === middleId)?.active).toBe(false);

    const recycled = pool.acquire();
    expect(recycled).not.toBeNull();
    expect(recycled?.id).toBe(middleId);
    expect(pool.activeCount).toBe(3);

    pool.clear();
    expect(pool.activeCount).toBe(0);
    expect(pool.allItems.every((item) => !item.active)).toBe(true);
  });
});

