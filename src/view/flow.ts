// Dots that run along the wires and parts where current flows. More current means faster dots.
import * as THREE from 'three';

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
        const ends = points.slice(1).map((p, i) => (length += p.distanceTo(points[i]!)));
        const strength = Math.sqrt(amps / 0.0136);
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
    const M = new THREE.Matrix4();
    const p = new THREE.Vector3();
    let n = 0;
    for (const t of this.tracks)
      for (let k = 0; k < t.dots; k++) {
        const s = (this.time * t.speed + (k * t.length) / t.dots) % t.length;
        let i = 0;
        while (i < t.ends.length - 1 && t.ends[i]! < s) i++;
        const from = i ? t.ends[i - 1]! : 0;
        p.lerpVectors(
          t.points[i]!,
          t.points[i + 1]!,
          (s - from) / Math.max(1e-6, t.ends[i]! - from),
        );
        // Smaller up close, so the dots don't cover the parts.
        const size = t.size * Math.min(1, Math.max(0.35, p.distanceTo(this.eye) / 60));
        this.mesh.setMatrixAt(n++, M.makeScale(size, size, size).setPosition(p));
      }
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
