import * as THREE from 'three';
import { metal, tube, V } from '../build';
import type { LiveState, Place, Shape, ShapeInput } from '../shape';
import { BASE, housing, lensMaterial } from './led';

const MIDDLE = 1.5;
const MILKY = '#f1f4f5';
/** The legs come closer together at the top. */
const topOf = (x: number) => MIDDLE + (x - MIDDLE) * 0.5;

const shape: Shape = group => {
  housing(group, MIDDLE, lensMaterial(MILKY));
  for (const x of [0, 1, 2, 3]) {
    const top = topOf(x);
    const path = [V(x, -1.2, 0), V(x, 0.2, 0), V(top, BASE - 0.5, 0), V(top, BASE + 1.2, 0)];
    tube(group, path, 0.1, metal());
  }
};
export default shape;

export function live(group: THREE.Group, { reading }: LiveState) {
  const lens = group.getObjectByName('lens') as THREE.Mesh;
  const material = lens.material as THREE.MeshPhysicalMaterial;
  const light = reading?.light ?? 0;
  material.emissive.set(reading?.color ?? '#000');
  material.emissiveIntensity = light * 2.6;
}

export function route(_: ShapeInput, from: string, to: string, at: Place) {
  const up = (id: string) => {
    const x = topOf(at(id).x);
    return [at(id), at(id).setY(0.2), V(x, 1.4, 0), V(x, 3.3, 0)];
  };
  return [...up(from), ...up(to).reverse()];
}
