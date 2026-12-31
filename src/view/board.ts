// The breadboard: plastic, holes, printing, and the metal strips you see in X-ray.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { hole, HOLES } from '../board/holes';
import { boardPrint, holeTexture, ringTexture } from './board-print';
import { add, dispose, H } from './build';
import { slowDown, smooth } from './motion';
import { StripView } from './strips';

export type GlowKind = 'joined' | 'target' | 'blocked';
const GLOW_COLORS: Record<GlowKind, THREE.Color> = {
  joined: new THREE.Color('#ffab12').multiplyScalar(1.7),
  target: new THREE.Color('#37e39a').multiplyScalar(1.6),
  blocked: new THREE.Color('#ff3b30').multiplyScalar(1.6),
};
const RIPPLE_SPEED = 95; // holes per second
const POP_SECONDS = 0.3;
const XRAY_SPEED = 2.6;

// The opening, in seconds: strips drop in, the plastic closes over them, then parts may land.
const PLASTIC_STARTS = 0.95;
const PLASTIC_LANDS = 1.75;
const OPENING_ENDS = 3;

interface GlowingHole {
  x: number;
  z: number;
  /** Distance from the hole the light starts at. */
  far: number;
  isMain: boolean;
}

export class BoardView {
  static readonly OPENING_SECONDS = PLASTIC_LANDS;
  readonly group = new THREE.Group();
  private strips = new StripView();

  /** Plastic, holes and printing, which move together in the opening. */
  private cover = new THREE.Group();
  private print?: THREE.Mesh;
  private plastic = new THREE.MeshStandardMaterial({ color: '#e4e6e0', roughness: 0.82 });
  private plasticPieces: THREE.Mesh[];
  private holeMaterial = new THREE.MeshStandardMaterial({
    map: holeTexture(),
    transparent: true,
    roughness: 0.7,
    depthWrite: false,
  });

  private glowMaterial = new THREE.MeshBasicMaterial({
    map: ringTexture(),
    transparent: true,
    depthWrite: false,
  });
  private glow = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    this.glowMaterial,
    HOLES.length,
  );
  private glowing: GlowingHole[] = [];
  private glowAge = 0;

  private openingAge = Infinity;
  private xray = 0;
  private xrayGoal = 0;

  constructor(splitRails: boolean) {
    const { cover, plastic } = this;
    this.plasticPieces = [
      add(cover, new RoundedBoxGeometry(65, H, 10.15, 4, 0.32), plastic, 0, H / 2, -5.675),
      add(cover, new RoundedBoxGeometry(65, H, 10.15, 4, 0.32), plastic, 0, H / 2, 5.675),
      add(cover, new THREE.BoxGeometry(64.4, 1.7, 1.6), plastic, 0, 0.85, 0),
    ];
    // Draw see-through plastic first, or it would paint over the printing.
    for (const piece of this.plasticPieces) piece.renderOrder = -2;
    cover.add(this.makeHoles());

    this.glow.count = 0;
    this.glow.frustumCulled = false;
    this.glow.renderOrder = 2;
    this.group.add(cover, this.strips.group, this.glow);
    this.setSplit(splitRails);
  }

  private makeHoles() {
    const shape = new THREE.PlaneGeometry(0.66, 0.66).rotateX(-Math.PI / 2);
    const holes = new THREE.InstancedMesh(shape, this.holeMaterial, HOLES.length);
    const matrix = new THREE.Matrix4();
    HOLES.forEach(({ x, z }, i) => holes.setMatrixAt(i, matrix.makeTranslation(x, H + 0.012, z)));
    holes.renderOrder = -1;
    holes.receiveShadow = true;
    return holes;
  }

  setSplit(splitRails: boolean) {
    if (this.print) dispose(this.print);
    this.print = boardPrint(this.cover, splitRails);
    this.strips.build(splitRails);
  }
  setNets(nets: string[][]) {
    this.strips.setNets(nets);
  }
  setXray(on: boolean) {
    this.xrayGoal = on ? 1 : 0;
  }

  playOpening() {
    this.openingAge = 0;
  }
  skipOpening() {
    this.openingAge = Infinity;
    this.drawOpening();
  }
  /** Draws the see-through and the solid plastic once, so the graphics card has both ready. */
  warmUp(draw: () => void) {
    const age = this.openingAge;
    for (const moment of [PLASTIC_STARTS + 0.1, PLASTIC_LANDS]) {
      this.openingAge = moment;
      this.drawOpening();
      draw();
    }
    this.openingAge = age;
    this.drawOpening();
  }
  /** False while the board is still putting itself together. */
  get isReady() {
    return this.openingAge >= PLASTIC_LANDS;
  }

  /** Lights up holes. With distances (a Map), the light spreads outward from the start. */
  highlight(holes: Map<string, number> | string[], kind: GlowKind = 'joined', main?: string) {
    const distances = Array.isArray(holes) ? holes.map(id => [id, 0] as const) : [...holes];
    // Metal pins on parts can be joined too, but only holes are drawn here.
    this.glowing = distances.flatMap(([id, far]) => {
      const spot = hole(id);
      return spot ? [{ x: spot.x, z: spot.z, far, isMain: id === main }] : [];
    });
    this.glowMaterial.color.copy(GLOW_COLORS[kind]);
    this.glowAge = 0;
    this.glow.count = this.glowing.length;
  }

  /** Returns true while something is still moving. */
  update(seconds: number, instant: boolean): boolean {
    const isOpening = this.updateOpening(seconds);
    const isFading = this.updateXray(seconds, instant);
    const isSpreading = this.updateGlow(seconds, instant);
    return isOpening || isFading || isSpreading;
  }

  private updateOpening(seconds: number): boolean {
    if (this.openingAge === Infinity) return false;
    this.openingAge += seconds;
    if (this.openingAge > OPENING_ENDS) this.openingAge = Infinity;
    this.drawOpening();
    return true;
  }
  private drawOpening() {
    this.strips.place(this.openingAge);
    const landed = slowDown((this.openingAge - PLASTIC_STARTS) / 0.75);
    this.cover.position.y = (1 - landed) * 15;
    this.cover.visible = this.openingAge > PLASTIC_STARTS;
    this.fadePlastic(Math.min(1, landed * 1.5));
  }

  private updateXray(seconds: number, instant: boolean): boolean {
    if (this.xray === this.xrayGoal) return false;
    const step = instant ? 1 : seconds * XRAY_SPEED;
    const direction = Math.sign(this.xrayGoal - this.xray);
    this.xray = THREE.MathUtils.clamp(this.xray + direction * step, 0, 1);

    const strength = smooth(this.xray);
    this.fadePlastic(1 - 0.9 * strength);
    this.holeMaterial.opacity = 1 - 0.75 * strength;
    this.plastic.depthWrite = strength < 0.5;
    for (const piece of this.plasticPieces) piece.castShadow = strength < 0.5;
    return true;
  }
  private fadePlastic(opacity: number) {
    const isSeeThrough = opacity < 1;
    this.plastic.opacity = opacity;
    if (this.plastic.transparent === isSeeThrough) return;
    this.plastic.transparent = isSeeThrough;
    this.plastic.needsUpdate = true;
  }

  private updateGlow(seconds: number, instant: boolean): boolean {
    const farthest = Math.max(...this.glowing.map(({ far }) => far));
    const end = farthest / RIPPLE_SPEED + POP_SECONDS + 0.05;
    if (!this.glowing.length || this.glowAge > end) return false;
    this.glowAge += seconds;
    const matrix = new THREE.Matrix4();
    this.glowing.forEach(({ x, z, far, isMain }, i) => {
      const progress = instant ? 1 : (this.glowAge - far / RIPPLE_SPEED) / POP_SECONDS;
      const size = Math.max(0.0001, pop(progress) * (isMain ? 1.5 : 1.02));
      this.glow.setMatrixAt(i, matrix.makeScale(size, 1, size).setPosition(x, H + 0.04, z));
    });
    this.glow.instanceMatrix.needsUpdate = true;
    return true;
  }
}

/** Grows past full size and settles back. */
function pop(progress: number): number {
  if (progress <= 0) return 0;
  if (progress >= 1) return 1;
  return 1 + Math.sin(progress * Math.PI) * 0.75;
}
