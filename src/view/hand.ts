// The board in your hand: it lifts up, and rings around it show which ways it can turn.
import * as THREE from 'three';
import type { Turn } from '../board/turn';
import { add, H, V } from './build';
import type { CameraRig } from './camera';
import { glide, isStill } from './motion';

export type Axis = 'x' | 'y' | 'z';
/** What the mouse holds: a ring at some point, or the board itself, which can turn any way. */
export type Grip = { axis: Axis; at: THREE.Vector3 } | 'board';

const RING_COLORS: Record<Axis, string> = { x: '#ff6a5e', y: '#4fdc8a', z: '#5cb6ff' };
/** Smaller than the board is long, so that it can be seen from close by. */
const RING_RADIUS = 25;
/** The room it needs on the screen. */
export const HELD_SIZE = { width: 68, height: 2 * RING_RADIUS + 4 };
/** Where the middle of the board is while it's held: high enough to stand it on its end. */
export const HELD_AT = V(0, 38, 0);
const LYING_AT = V(0, H / 2, 0);

const RADIANS_PER_PIXEL = 0.008;
/** Where a ring runs toward the eye, a small move of the mouse must not spin the board. In pixels. */
const MIN_PIXELS_PER_RADIAN = 35;

export class Hand {
  /** Everything that moves with the board. */
  readonly board = new THREE.Group();
  readonly rings = new THREE.Group();
  isHolding = false;
  private goal = new THREE.Quaternion();
  private axes = new THREE.Quaternion();
  private middle = LYING_AT.clone();
  private ringOf = new Map<THREE.Object3D, Axis>();

  constructor(private rig: CameraRig) {
    for (const axis of ['x', 'y', 'z'] as const) this.addRing(axis);
    this.rings.visible = false;
  }

  private addRing(axis: Axis) {
    const ring = new THREE.Group();
    const look = new THREE.MeshBasicMaterial({ color: RING_COLORS[axis], toneMapped: false });
    const line = new THREE.TorusGeometry(RING_RADIUS, 0.28, 10, 128);
    add(ring, line, look, 0, 0, 0).castShadow = false;
    // Wider than it looks, so that it's easy to grab.
    const reach = add(ring, new THREE.TorusGeometry(RING_RADIUS, 1.6, 6, 64), look, 0, 0, 0);
    reach.visible = false;
    this.ringOf.set(reach, axis);
    if (axis === 'x') ring.rotation.y = Math.PI / 2;
    if (axis === 'y') ring.rotation.x = Math.PI / 2;
    ring.name = axis;
    this.rings.add(ring);
  }

  /** null puts the board back on the table. `axes` says where X, Y and Z point on it. */
  hold(turn: Turn | null, axes: Turn) {
    this.isHolding = !!turn;
    this.rings.visible = this.isHolding;
    this.goal.fromArray(turn ?? [0, 0, 0, 1]);
    this.axes.fromArray(axes);
  }

  /** Returns true while the board is moving. */
  update(seconds: number): boolean {
    const middle = this.isHolding ? HELD_AT : LYING_AT;
    const { quaternion } = this.board;
    const isThere =
      this.middle.distanceTo(middle) < 0.01 && Math.abs(quaternion.dot(this.goal)) > 0.9999999;
    if (isThere && this.middle.equals(middle) && quaternion.equals(this.goal)) return false;
    const jump = isThere || isStill();
    this.middle.lerp(middle, jump ? 1 : glide(seconds, 8));
    quaternion.slerp(this.goal, jump ? 1 : glide(seconds, 24));
    if (jump) quaternion.copy(this.goal);
    this.place();
    return true;
  }
  private place() {
    const { board, rings } = this;
    board.position.copy(LYING_AT).negate().applyQuaternion(board.quaternion).add(this.middle);
    rings.position.copy(this.middle);
    rings.quaternion.copy(board.quaternion).multiply(this.axes);
  }

  /** Runs something while the board lies on the table. */
  whileLying(run: () => void) {
    const { board, rings } = this;
    const turn = board.quaternion.clone();
    const position = board.position.clone();
    const { visible } = rings;
    board.quaternion.identity();
    board.position.set(0, 0, 0);
    rings.visible = false;
    run();
    board.quaternion.copy(turn);
    board.position.copy(position);
    rings.visible = visible;
  }

  /** What the mouse would get hold of. Rings win, because the board is often behind them. */
  gripAt(ray: THREE.Raycaster): Grip | null {
    const [hit] = ray.intersectObjects([...this.ringOf.keys()], false);
    if (hit) {
      const at = hit.point.clone().sub(this.middle);
      return { axis: this.ringOf.get(hit.object)!, at: at.applyQuaternion(this.turn().invert()) };
    }
    return ray.intersectObject(this.board).length ? 'board' : null;
  }
  lightUp(grip: Grip | null) {
    for (const ring of this.rings.children) {
      const isLit = !!grip && grip !== 'board' && grip.axis === ring.name;
      const { material } = ring.children[0] as THREE.Mesh<
        THREE.TorusGeometry,
        THREE.MeshBasicMaterial
      >;
      material.color.set(isLit ? '#ffffff' : RING_COLORS[ring.name as Axis]);
    }
  }
  private turn = () => this.goal.clone();

  /** How the board lies after the mouse pulled the grip this many pixels. */
  pull(grip: Grip, x: number, y: number): Turn {
    const change = grip === 'board' ? this.roll(x, y) : this.turnRing(grip, x, y);
    return change.multiply(this.goal).normalize().toArray() as unknown as Turn;
  }
  /** Turns the side you look at along with the mouse. */
  private roll(x: number, y: number) {
    const { quaternion } = this.rig.camera;
    const sideways = V(0, 1, 0).applyQuaternion(quaternion);
    const upward = V(1, 0, 0).applyQuaternion(quaternion);
    const turn = new THREE.Quaternion().setFromAxisAngle(sideways, x * RADIANS_PER_PIXEL);
    return turn.multiply(new THREE.Quaternion().setFromAxisAngle(upward, y * RADIANS_PER_PIXEL));
  }
  /** Turns the ring so that the point you grabbed stays under the mouse. */
  private turnRing({ axis, at }: Exclude<Grip, 'board'>, x: number, y: number) {
    const along = V(Number(axis === 'x'), Number(axis === 'y'), Number(axis === 'z'));
    along.applyQuaternion(this.axes).applyQuaternion(this.goal);
    const arm = at.clone().applyQuaternion(this.goal);
    const point = arm.clone().add(this.middle);
    const step = 0.01;
    const from = this.rig.toScreen(point);
    const to = this.rig.toScreen(point.addScaledVector(along.clone().cross(arm), step));
    const [moveX, moveY] = [(to.x - from.x) / step, (to.y - from.y) / step];
    const speed = Math.max(moveX ** 2 + moveY ** 2, MIN_PIXELS_PER_RADIAN ** 2);
    return new THREE.Quaternion().setFromAxisAngle(along, (x * moveX + y * moveY) / speed);
  }
}
