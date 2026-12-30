// Dots that run along the wires and parts where current flows. More current means faster dots.
import * as THREE from 'three';
import { TYPICAL_LED_AMPS } from '../sim/model';

export interface FlowPath {
  points: THREE.Vector3[];
  amps: number;
}
interface Track {
  points: THREE.Vector3[];
  ends: number[];
  length: number;
  speed: number;
  dots: number;
  size: number;
}
const MAX = 2400;
const GAP = 1.7;

export class FlowView {
  readonly mesh: THREE.InstancedMesh;
  private tracks: Track[] = [];
  private time = 0;
  private eye = new THREE.Vector3(0, 80, 60);
  constructor() {
    this.mesh = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.19, 10, 8),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color('#ffe93b').multiplyScalar(1.5),
        depthTest: false,
        transparent: true,
      }),
      MAX,
    );
    this.mesh.renderOrder = 9;
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
  }
  set(paths: FlowPath[]) {
    let left = MAX;
    this.tracks = paths
      .filter(p => p.amps > 2e-5)
      .map(({ points, amps }) => {
        let length = 0;
        const ends = points.slice(1).map((point, i) => (length += point.distanceTo(points[i]!)));
        const strength = Math.sqrt(amps / TYPICAL_LED_AMPS);
        const dots = Math.min(left, Math.max(1, Math.round(length / GAP)));
        left -= dots;
        return {
          points,
          ends,
          length,
          dots,
          speed: Math.min(26, 1.6 + 6.5 * strength),
          size: Math.min(1.7, 0.65 + 0.35 * strength),
        };
      })
      .filter(t => t.length > 0.01);
    this.place();
  }
  get active() {
    return this.tracks.length > 0 && this.mesh.visible;
  }
  update(dt: number, eye: THREE.Vector3) {
    this.time += dt;
    this.eye.copy(eye);
    this.place();
  }
  private place() {
    const matrix = new THREE.Matrix4();
    const point = new THREE.Vector3();
    let n = 0;
    for (const track of this.tracks)
      for (let k = 0; k < track.dots; k++) {
        const s = (this.time * track.speed + (k * track.length) / track.dots) % track.length;
        let i = 0;
        while (i < track.ends.length - 1 && track.ends[i]! < s) i++;
        const from = i ? track.ends[i - 1]! : 0;
        point.lerpVectors(
          track.points[i]!,
          track.points[i + 1]!,
          (s - from) / Math.max(1e-6, track.ends[i]! - from),
        );
        // Smaller up close, so the dots don't cover the parts.
        const size = track.size * Math.min(1, Math.max(0.35, point.distanceTo(this.eye) / 60));
        this.mesh.setMatrixAt(n++, matrix.makeScale(size, size, size).setPosition(point));
      }
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
