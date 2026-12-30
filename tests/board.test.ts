import { describe, expect, it } from 'vitest';
import { HOLES, hole, holeAt, joinedHoles, nearestHole, stripOf } from '../src/board/holes';

const joined = (id: string, split = false) =>
  joinedHoles(id, split)
    .map(found => found.id)
    .sort();

describe('the breadboard', () => {
  it('has 830 different holes in different places', () => {
    expect(HOLES).toHaveLength(830);
    expect(new Set(HOLES.map(found => found.id)).size).toBe(830);
    expect(new Set(HOLES.map(found => `${found.x},${found.z}`)).size).toBe(830);
  });
  it('joins a-e and f-j in each column, but not across the groove', () => {
    expect(joined('c15')).toEqual(['a15', 'b15', 'c15', 'd15', 'e15']);
    expect(joined('f15')).toEqual(['f15', 'g15', 'h15', 'i15', 'j15']);
    expect(stripOf('e15')).not.toBe(stripOf('e16'));
  });
  it('keeps the four rails separate', () => {
    for (const r of ['F+', 'F-', 'B+', 'B-']) expect(joined(`${r}7`)).toHaveLength(50);
    expect(new Set(['F+1', 'F-1', 'B+1', 'B-1'].map(h => stripOf(h))).size).toBe(4);
  });
  it('can split the rails in the middle', () => {
    expect(joined('F+25', true)).toHaveLength(25);
    expect(stripOf('F+25', true)).not.toBe(stripOf('F+26', true));
  });
  it('matches the positions in the reference model', () => {
    expect(hole('a15')).toMatchObject({ x: -17, z: 5.5 });
    expect(hole('F+1')).toMatchObject({ x: -29, z: 8.5 });
    expect(hole('F-50')).toMatchObject({ x: 29, z: 9.5 });
    expect(holeAt(-24, 8.5)).toBeUndefined(); // the gap after every 5 rail holes
  });
  it('snaps to the nearest hole, and to nothing when far away', () => {
    expect(nearestHole({ x: -16.8, z: 5.3 })?.id).toBe('a15');
    expect(nearestHole({ x: 0, z: 0 })).toBeUndefined();
    expect(nearestHole({ x: 80, z: 0 })).toBeUndefined();
  });
});
