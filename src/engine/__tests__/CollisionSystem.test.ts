import { describe, expect, it } from 'vitest';
import { pointToSegmentDistSq } from '../CollisionSystem';

describe('pointToSegmentDistSq', () => {
  it('computes perpendicular distance to interior of segment', () => {
    const distSq = pointToSegmentDistSq(3, 4, 0, 0, 10, 0);
    expect(distSq).toBeCloseTo(16, 6);
  });

  it('clamps to nearest endpoint when point projects outside segment', () => {
    const distStartSq = pointToSegmentDistSq(-3, 4, 0, 0, 10, 0);
    expect(distStartSq).toBeCloseTo(25, 6);

    const distEndSq = pointToSegmentDistSq(13, 4, 0, 0, 10, 0);
    expect(distEndSq).toBeCloseTo(25, 6);
  });

  it('handles degenerate zero-length segments safely', () => {
    const distSq = pointToSegmentDistSq(3, 4, 0, 0, 0, 0);
    expect(distSq).toBeCloseTo(25, 6);
  });
});

