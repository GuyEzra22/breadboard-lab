// See-through parts: the one in your hand, and the one the guide asks for.
import * as THREE from 'three';
import type { PartDef, Props } from '../parts/types';
import { dispose, H } from './build';
import { glide, isStill } from './motion';
import { buildPart, type BuildPoint } from './shape';

/** ok: it fits here. bad: it doesn't. float: not over the board yet. */
export type GhostState = 'ok' | 'bad' | 'float';

const RED = '#ff3b30';
const GREEN = '#37e39a';

/** The part you are placing or moving. It glides, so it feels held. */
export class Ghost {
  private current: { group: THREE.Group; key: string; goal: THREE.Vector3 } | null = null;

  constructor(private board: THREE.Object3D) {}

  get group() {
    return this.current?.group;
  }

  show(def: PartDef, points: BuildPoint[], rot: number, props: Props, state: GhostState) {
    const first = points[0]!;
    const shape = points.map(({ x, y = 0, z }) => [x - first.x, y, z - first.z]);
    const key = JSON.stringify([def.id, shape, rot, props, state]);
    const goal = new THREE.Vector3(first.x, H + (first.y ?? 0) + liftOf(def, state), first.z);
    if (this.current?.key === key) {
      this.current.goal.copy(goal);
      return;
    }

    const lastPosition = this.current?.group.position.clone();
    this.hide();
    const group = buildPart(def, points, rot, props);
    if (state === 'bad') tint(group, 0.55, RED);
    else tint(group, 0.92);
    group.position.copy(lastPosition && def.legs !== 'wire' ? lastPosition : goal);
    this.board.add(group);
    this.current = { group, key, goal };
  }
  hide() {
    if (this.current) dispose(this.current.group);
    this.current = null;
  }

  /** Returns true while it is still gliding. */
  update(seconds: number): boolean {
    if (!this.current) return false;
    const { group, goal } = this.current;
    if (group.position.distanceTo(goal) <= 0.005) return false;
    group.position.lerp(goal, isStill() ? 1 : glide(seconds, 26));
    return true;
  }
}

function liftOf(def: PartDef, state: GhostState): number {
  if (state === 'float') return 3.2;
  return def.legs === 'wire' ? 0 : 0.9;
}

/** Shows where the guide wants a part to go. It bobs up and down to catch the eye. */
export class Hologram {
  group: THREE.Group | null = null;
  private restingHeight = 0;
  private age = 0;

  constructor(private board: THREE.Object3D) {}

  show(def: PartDef, points: BuildPoint[], props: Props) {
    this.hide();
    this.group = buildPart(def, points, 0, props);
    this.restingHeight = this.group.position.y;
    tint(this.group, 0.3, GREEN);
    this.board.add(this.group);
  }
  hide() {
    if (this.group) dispose(this.group);
    this.group = null;
  }

  /** Returns true while it is moving. */
  update(seconds: number): boolean {
    if (!this.group || isStill()) return false;
    this.age += seconds;
    this.group.position.y = this.restingHeight + 0.5 + Math.sin(this.age * 3) * 0.35;
    return true;
  }
}

function tint(group: THREE.Group, opacity: number, color?: string) {
  group.traverse(object => {
    if (!(object instanceof THREE.Mesh)) return;
    const original = object.material as THREE.MeshStandardMaterial;
    const material = original.clone();
    material.userData = { own: true };
    material.transparent = true;
    material.opacity = Math.min(opacity, original.opacity);
    if (color) {
      material.color.set(color);
      material.map = null;
      material.emissive?.set(color).multiplyScalar(0.35);
      material.metalness = 0;
    }
    if (original.userData.own) original.dispose();
    object.material = material;
    object.castShadow = !color;
  });
}
