// Positions on the board, seen from above. x runs along the board, z points to the front.

export interface Point {
  x: number;
  z: number;
}

/** Turns a point around (0, 0). Matches turning a part around its vertical axis in 3D. */
export function turned(point: Point, quarterTurns: number): Point {
  const turns = ((quarterTurns % 4) + 4) % 4;
  let { x, z } = point;
  // `|| 0` turns -0 into 0, so positions can be compared as text.
  for (let i = 0; i < turns; i++) [x, z] = [z, -x || 0];
  return { x, z };
}

export const shifted = (points: Point[], by: Point): Point[] =>
  points.map(({ x, z }) => ({ x: x + by.x, z: z + by.z }));

export const center = (points: Point[]): Point => ({
  x: points.reduce((sum, point) => sum + point.x, 0) / points.length,
  z: points.reduce((sum, point) => sum + point.z, 0) / points.length,
});

export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
