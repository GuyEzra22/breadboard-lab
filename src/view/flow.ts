// Dots that run along the wires and parts where current flows. More current means faster dots.
import * as THREE from 'three';
import { TYPICAL_LED_AMPS } from '../sim/model';

export interface FlowPath {
  /** Tells this path apart from the others. */
  id: string;
  points: THREE.Vector3[];
  amps: number;
}

/** A path with its dots. */
interface Track {
  id: string;
  /** How far its dots have moved. */
  moved: number;
  points: THREE.Vector3[];
  /** Distance from the start to the end of each piece of the path. */
  pieceEnds: number[];
  length: number;
  speed: number;
  dots: number;
  dotSize: number;
}

const MAX_DOTS = 2400;
const DOT_GAP = 1.7;
const SMALLEST_SHOWN_AMPS = 2e-5;
/** Dots keep their full size from this far away. Closer up they shrink, so they don't cover the parts. */
const FULL_SIZE_DISTANCE = 60;

export class FlowView {
  readonly mesh = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.19, 10, 8),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color('#ffe93b').multiplyScalar(1.5),
      depthTest: false,
      transparent: true,
    }),
    MAX_DOTS,
  );
  private tracks: Track[] = [];
  private eye = new THREE.Vector3(0, 80, 60);

  constructor() {
    this.mesh.renderOrder = 9;
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
  }

  set(paths: FlowPath[]) {
    let dotsLeft = MAX_DOTS;
    // The current can change at any time. The dots must go on from where they are.
    const moved = new Map(this.tracks.map(track => [track.id, track.moved]));
    this.tracks = [];
    for (const path of paths) {
      if (path.amps <= SMALLEST_SHOWN_AMPS) continue;
      const track = makeTrack(path, dotsLeft);
      if (track.length <= 0.01) continue;
      track.moved = moved.get(path.id) ?? 0;
      this.tracks.push(track);
      dotsLeft -= track.dots;
    }
    this.placeDots();
  }

  /** Returns true while dots are moving. */
  update(seconds: number, eye: THREE.Vector3): boolean {
    if (!this.tracks.length) return false;
    for (const track of this.tracks) track.moved += seconds * track.speed;
    this.eye.copy(eye);
    this.placeDots();
    return true;
  }

  private placeDots() {
    const matrix = new THREE.Matrix4();
    const position = new THREE.Vector3();
    let count = 0;
    for (const track of this.tracks)
      for (let i = 0; i < track.dots; i++) {
        const start = (i * track.length) / track.dots;
        moveAlong(track, (track.moved + start) % track.length, position);
        const closeness = position.distanceTo(this.eye) / FULL_SIZE_DISTANCE;
        const size = track.dotSize * THREE.MathUtils.clamp(closeness, 0.35, 1);
        this.mesh.setMatrixAt(count++, matrix.makeScale(size, size, size).setPosition(position));
      }
    this.mesh.count = count;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

function makeTrack({ id, points, amps }: FlowPath, dotsLeft: number): Track {
  let length = 0;
  const pieceEnds = points.slice(1).map((point, i) => (length += point.distanceTo(points[i]!)));
  const strength = Math.sqrt(amps / TYPICAL_LED_AMPS);
  return {
    id,
    moved: 0,
    points,
    pieceEnds,
    length,
    dots: Math.min(dotsLeft, Math.max(1, Math.round(length / DOT_GAP))),
    speed: Math.min(26, 1.6 + 6.5 * strength),
    dotSize: Math.min(1.7, 0.65 + 0.35 * strength),
  };
}

function moveAlong({ points, pieceEnds }: Track, distance: number, out: THREE.Vector3) {
  const found = pieceEnds.findIndex(end => end >= distance);
  const piece = found < 0 ? pieceEnds.length - 1 : found;
  const start = pieceEnds[piece - 1] ?? 0;
  const share = (distance - start) / Math.max(1e-6, pieceEnds[piece]! - start);
  out.lerpVectors(points[piece]!, points[piece + 1]!, share);
}
