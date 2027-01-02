// Where the camera stands for each view.
import * as THREE from 'three';
import { boundsOf, V } from './build';
import type { CameraRig, Shot } from './camera';
import type { Hologram } from './ghost';
import { HELD_AT, HELD_SIZE } from './hand';
import type { DrawnPart, PlacedParts } from './placed-parts';

export type ViewName = 'home' | 'top' | 'front' | 'side' | 'fit';

/** Where the camera looks from. */
const DIRECTIONS: Record<ViewName, THREE.Vector3> = {
  home: V(-0.16, 1, 0.92),
  fit: V(-0.16, 1, 0.92),
  top: V(0, 1, 0.001),
  front: V(0, 0.09, 1),
  side: V(1, 0.12, 0),
};

export class Shots {
  constructor(
    private rig: CameraRig,
    private parts: PlacedParts,
    private hologram: Hologram,
  ) {}

  /** The board and everything around it, from left to right. */
  extent() {
    const bounds = new THREE.Box3(V(-33, 0, -11), V(33, 0, 11));
    for (const { group } of this.parts.drawn.values()) bounds.expandByObject(group);
    if (this.hologram.group) bounds.expandByObject(this.hologram.group);
    return { middle: (bounds.min.x + bounds.max.x) / 2, width: bounds.max.x - bounds.min.x };
  }
  home(isHeld: boolean): Shot {
    if (isHeld) return this.held('home');
    const { middle, width } = this.extent();
    return this.rig.frame(DIRECTIONS.home, V(middle, 1, 0.6), width + 6, 31);
  }
  /** `isHeld`: the board is in the hand. */
  of(name: ViewName, isHeld: boolean, selected?: DrawnPart): Shot {
    if (isHeld) return this.held(name);
    if (name === 'fit' && selected) return this.closeUp(selected);
    if (name === 'top') return this.rig.frame(DIRECTIONS.top, V(0, 0, 0), 68, 24);
    if (name === 'front') return this.rig.frame(DIRECTIONS.front, V(0, 4, 0), 68, 14);
    if (name === 'side') return this.rig.frame(DIRECTIONS.side, V(0, 4, 0), 28, 16);
    return this.home(isHeld);
  }
  private held(name: ViewName): Shot {
    const { width, height } = HELD_SIZE;
    return this.rig.frame(DIRECTIONS[name], HELD_AT.clone(), width, height);
  }
  private closeUp({ group }: DrawnPart): Shot {
    const bounds = boundsOf(group);
    const size = Math.max(11, bounds.getSize(V(0, 0, 0)).length() * 1.4);
    return this.rig.frame(V(-0.3, 0.75, 1), bounds.getCenter(V(0, 0, 0)), size, size * 0.8);
  }
}
