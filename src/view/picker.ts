// Finds what is under the mouse.
import * as THREE from 'three';
import { H, V } from './build';
import type { CameraRig } from './camera';
import type { LegHandles } from './leg-handles';
import type { PlacedParts } from './placed-parts';

export type MousePosition = Pick<PointerEvent, 'clientX' | 'clientY'>;

const POST_REACH_PIXELS = 13;
const BOARD_SURFACE = new THREE.Plane(V(0, 1, 0), -H);

export class Picker {
  private ray = new THREE.Raycaster();

  constructor(
    private canvas: HTMLCanvasElement,
    private rig: CameraRig,
    private parts: PlacedParts,
    private handles: LegHandles,
    private screenOf: (loc: string) => { x: number; y: number },
  ) {}

  /** The line from the camera through the mouse. */
  rayAt({ clientX, clientY }: MousePosition): THREE.Raycaster {
    const { left, top, width, height } = this.canvas.getBoundingClientRect();
    const x = ((clientX - left) / width) * 2 - 1;
    const y = 1 - ((clientY - top) / height) * 2;
    this.ray.setFromCamera(new THREE.Vector2(x, y), this.rig.camera);
    return this.ray;
  }
  /** Which leg of the selected part is under the mouse. */
  leg(mouse: MousePosition): number | null {
    const [hit] = this.rayAt(mouse).intersectObjects(this.handles.group.children);
    return hit ? (hit.object.userData.leg as number) : null;
  }
  /** The part under the mouse. `action` is set on the bits you can press or switch. */
  part(mouse: MousePosition): { id: string; action?: string } | null {
    const groups = [...this.parts.drawn.values()]
      .map(part => part.group)
      .filter(group => group.visible);
    const [hit] = this.rayAt(mouse).intersectObjects(groups, true);
    if (!hit) return null;
    let object: THREE.Object3D | null = hit.object;
    while (object && !object.userData.itemId) object = object.parent;
    return object
      ? { id: object.userData.itemId as string, action: hit.object.userData.action }
      : null;
  }
  /** The metal pin nearest to the mouse, on any part. */
  post({ clientX, clientY }: MousePosition): string | null {
    let nearest: string | null = null;
    let nearestDistance = POST_REACH_PIXELS;
    for (const loc of this.parts.posts()) {
      const { x, y } = this.screenOf(loc);
      const distance = Math.hypot(x - clientX, y - clientY);
      if (distance >= nearestDistance) continue;
      nearestDistance = distance;
      nearest = loc;
    }
    return nearest;
  }
  /** Where the mouse points on the board's top surface. */
  surface(mouse: MousePosition): { x: number; z: number } | null {
    const point = this.rayAt(mouse).ray.intersectPlane(BOARD_SURFACE, V(0, 0, 0));
    return point && { x: point.x, z: point.z };
  }
}
