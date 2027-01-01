import { expect, it } from 'vitest';
import { combine, fromAngles, toAngles, turned, type Direction } from '../src/board/turn';

const rounded = (values: readonly number[]) => values.map(value => Math.round(value * 10) / 10 + 0);

it.each<Direction>([
  [0, 0, 0],
  [45, 0, 0],
  [-120, 30, 75],
  [10, -80, -170],
])('gives back the angles %d, %d and %d', (...angles) => {
  expect(rounded(toAngles(fromAngles(angles)))).toEqual(angles);
});

it('adds the first turn on top of the second', () => {
  const both = combine(fromAngles([0, 0, 90]), fromAngles([90, 0, 0]));
  // Around X, Y goes up. After that, turning flat leaves it up.
  expect(rounded(turned(both, [0, 1, 0]))).toEqual([0, 0, 1]);
});
