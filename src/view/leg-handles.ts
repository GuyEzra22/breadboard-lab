// The orange balls on the legs of the selected part. Drag one to move only that leg.
import * as THREE from 'three';
import { dispose, H } from './build';
import type { DrawnPart } from './placed-parts';

export class LegHandles {
  readonly group = new THREE.Group();

  show(part: DrawnPart | undefined) {
    while (this.group.children.length) dispose(this.group.children[0]!);
    if (!part || (part.def.legs !== 'bendy' && part.def.legs !== 'wire')) return;
    part.spots.forEach(({ x, y, z }, leg) => {
      const material = new THREE.MeshBasicMaterial({
        color: '#ffb21a',
        depthTest: false,
        transparent: true,
      });
      material.userData.own = true;
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.44, 24, 16), material);
      ball.position.set(x, H + 0.3 + y, z);
      ball.renderOrder = 10;
      ball.userData.leg = leg;
      this.group.add(ball);
    });
  }
}
