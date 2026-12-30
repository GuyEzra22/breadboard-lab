// The camera: turning it by hand, flying to a view, and keeping clear of the panels.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { V } from './build';
import { glide, isStill, smooth } from './motion';

/** How much of the window's edges is covered by panels, in pixels. */
export interface Insets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}
export interface ScreenPoint {
  x: number;
  y: number;
  isVisible: boolean;
}
/** Where the camera is, and what it looks at. */
export interface Shot {
  position: THREE.Vector3;
  target: THREE.Vector3;
}
interface Flight {
  from: Shot;
  to: Shot;
  progress: number;
  speed: number;
  ease(progress: number): number;
}

const MAX_DISTANCE = 190;
const MARGIN = 1.06;
/** Never look from under the table or lose the board. */
const TARGET_MIN = V(-75, 0, -30);
const TARGET_MAX = V(75, 12, 30);

export class CameraRig {
  readonly camera = new THREE.PerspectiveCamera(32, 1, 1, 700);
  readonly orbit: OrbitControls;
  insets: Insets = { top: 0, right: 0, bottom: 0, left: 0 };
  private flight: Flight | null = null;
  // Moves the picture sideways, so its middle is in the middle of the free part of the window.
  private shift = { x: 0, y: 0 };
  private shiftGoal = { x: 0, y: 0 };

  constructor(
    private stage: HTMLElement,
    canvas: HTMLCanvasElement,
  ) {
    this.orbit = new OrbitControls(this.camera, canvas);
    Object.assign(this.orbit, {
      enableDamping: true,
      dampingFactor: 0.09,
      minDistance: 9,
      maxDistance: MAX_DISTANCE,
      maxPolarAngle: Math.PI * 0.485,
      zoomToCursor: true,
    });
    for (const type of ['pointerdown', 'wheel'])
      canvas.addEventListener(type, () => this.stop(), { passive: true });
  }

  private stop() {
    this.flight = null;
  }
  get isFlying() {
    return !!this.flight;
  }

  /** A shot from this direction that fits `width` by `height` into the free part of the window. */
  frame(direction: THREE.Vector3, target: THREE.Vector3, width: number, height: number): Shot {
    const stageWidth = this.stage.clientWidth || 1;
    const stageHeight = this.stage.clientHeight || 1;
    const { top, right, bottom, left } = this.insets;
    const freeWidth = Math.max(200, stageWidth - left - right);
    const freeHeight = Math.max(160, stageHeight - top - bottom);
    const slope = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    const share = Math.max(height / freeHeight, width / freeWidth);
    const distance = Math.min(185, ((share * stageHeight) / 2 / slope) * MARGIN);
    return {
      position: target.clone().addScaledVector(direction.normalize(), distance),
      target,
    };
  }

  jumpTo({ position, target }: Shot) {
    this.camera.position.copy(position);
    this.orbit.target.copy(target);
  }
  flyTo(to: Shot, speed = 1.5, ease = smooth) {
    this.aimAtFreePart();
    if (isStill()) {
      this.jumpTo(to);
      return;
    }
    const from = { position: this.camera.position.clone(), target: this.orbit.target.clone() };
    this.flight = { from, to, progress: 0, speed, ease };
  }
  /** Changes where the camera is flying to, without starting over. */
  redirect(to: Shot) {
    if (!this.flight) return;
    this.aimAtFreePart();
    this.flight.to = to;
  }
  private aimAtFreePart() {
    const { top, right, bottom, left } = this.insets;
    this.shiftGoal = { x: (right - left) / 2, y: (bottom - top) / 2 };
  }

  resize(width: number, height: number) {
    this.camera.aspect = width / height;
    this.applyShift();
  }
  applyShift() {
    const { clientWidth, clientHeight } = this.stage;
    const { x, y } = this.shift;
    this.camera.setViewOffset(clientWidth, clientHeight, x, y, clientWidth, clientHeight);
  }

  /** Returns true while the camera moves on its own. */
  update(seconds: number): boolean {
    const isFlying = this.updateFlight(seconds);
    const isShifting = this.updateShift(seconds);
    this.orbit.update();
    this.orbit.target.clamp(TARGET_MIN, TARGET_MAX);
    return isFlying || isShifting;
  }
  private updateFlight(seconds: number): boolean {
    const { flight } = this;
    if (!flight) return false;
    flight.progress = Math.min(1, flight.progress + seconds * flight.speed);
    const { from, to, progress } = flight;
    const share = flight.ease(progress);
    this.camera.position.lerpVectors(from.position, to.position, share);
    this.orbit.target.lerpVectors(from.target, to.target, share);
    if (progress === 1) this.flight = null;
    return true;
  }
  private updateShift(seconds: number): boolean {
    const x = this.shiftGoal.x - this.shift.x;
    const y = this.shiftGoal.y - this.shift.y;
    if (!x && !y) return false;
    const share = isStill() || Math.hypot(x, y) < 0.5 ? 1 : glide(seconds, 11);
    this.shift = { x: this.shift.x + x * share, y: this.shift.y + y * share };
    this.applyShift();
    return true;
  }

  toScreen(point: THREE.Vector3): ScreenPoint {
    const { x, y, z } = point.clone().project(this.camera);
    return {
      x: ((x + 1) / 2) * this.stage.clientWidth,
      y: ((1 - y) / 2) * this.stage.clientHeight,
      isVisible: z < 1 && Math.abs(x) < 1 && Math.abs(y) < 1,
    };
  }
  /** True when a screen point is not under a panel. */
  isInFreePart({ x, y }: ScreenPoint): boolean {
    const { top, right, bottom, left } = this.insets;
    const { clientWidth, clientHeight } = this.stage;
    return x >= left && x <= clientWidth - right && y >= top && y <= clientHeight - bottom;
  }
}
