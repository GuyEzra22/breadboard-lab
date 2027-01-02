// The flat board that a small module is built on. Everything is measured from its middle.
import * as THREE from 'three';
import { add, mat } from './build';

const HOLE_RADIUS = 0.6;

interface Board {
  size: { w: number; d: number };
  thickness: number;
  /** The height of its upper side. */
  top: number;
  color: string;
  /** The middles of the holes for screws. */
  holes: [x: number, z: number][];
}
export function moduleBoard(group: THREE.Object3D, { size, thickness, top, color, holes }: Board) {
  const [w, d] = [size.w / 2, size.d / 2];
  const outline = new THREE.Shape([
    new THREE.Vector2(-w, -d),
    new THREE.Vector2(w, -d),
    new THREE.Vector2(w, d),
    new THREE.Vector2(-w, d),
  ]);
  for (const [x, z] of holes)
    outline.holes.push(new THREE.Path().absarc(x, z, HOLE_RADIUS, 0, Math.PI * 2));
  const solid = new THREE.ExtrudeGeometry(outline, { depth: thickness, bevelEnabled: false });
  add(group, solid, mat(color, { roughness: 0.4 }), 0, top, 0).rotation.x = Math.PI / 2;
}
