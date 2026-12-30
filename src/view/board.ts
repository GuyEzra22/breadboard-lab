// The breadboard: plastic, holes, printing, and the metal strips you see in X-ray.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { COLUMNS, columnX, hole, HOLES, RAIL_Z, railX, ROW_Z, stripOf } from '../board/holes';
import { add, decal, dispose, H } from './build';

const ease = (t: number) => 1 - (1 - Math.min(1, Math.max(0, t))) ** 3;
const STEEL = new THREE.Color('#c3ccd1');
/** Same color = same piece of metal, in X-ray. */
const NET_COLORS = [
  '#ff5a4d',
  '#3f8cff',
  '#ffc02e',
  '#2fd18a',
  '#c77dff',
  '#ff8f3d',
  '#2ed3e6',
  '#ff7ac0',
];
const RIPPLE_SPEED = 95; // holes per second

interface Strip {
  name: string;
  x: number;
  z: number;
  w: number;
  d: number;
}
export type GlowKind = 'joined' | 'target' | 'blocked';
const GLOW: Record<GlowKind, THREE.Color> = {
  joined: new THREE.Color('#ffab12').multiplyScalar(1.7),
  target: new THREE.Color('#37e39a').multiplyScalar(1.6),
  blocked: new THREE.Color('#ff3b30').multiplyScalar(1.6),
};

export class BoardView {
  readonly group = new THREE.Group();
  private top = new THREE.Group(); // plastic, holes and printing move together in the opening
  private shell = new THREE.MeshStandardMaterial({ color: '#e4e6e0', roughness: 0.82 });
  private holeMat: THREE.MeshStandardMaterial;
  private shellBits: THREE.Mesh[];
  private print?: THREE.Mesh;
  private strips?: THREE.InstancedMesh;
  private stripList: Strip[] = [];
  private stripMat = new THREE.MeshStandardMaterial({
    color: '#fff',
    metalness: 0.55,
    roughness: 0.32,
  });
  private glow: THREE.InstancedMesh;
  private glowing: { x: number; z: number; far: number; big: boolean }[] = [];
  private glowAge = 0;
  private xray = 0;
  private xrayTo = 0;
  private opening = 9; // seconds since the opening began; large = finished
  private nets: string[][] = [];

  constructor(split: boolean) {
    this.group.add(this.top);
    const group = this.top;
    this.shellBits = [
      add(group, new RoundedBoxGeometry(65, H, 10.15, 4, 0.32), this.shell, 0, H / 2, -5.675),
      add(group, new RoundedBoxGeometry(65, H, 10.15, 4, 0.32), this.shell, 0, H / 2, 5.675),
      add(group, new THREE.BoxGeometry(64.4, 1.7, 1.6), this.shell, 0, 0.85, 0),
    ];
    // Draw see-through plastic first, or it would paint over the printing.
    this.shellBits.forEach(mesh => {
      mesh.renderOrder = -2;
    });

    this.holeMat = new THREE.MeshStandardMaterial({
      map: holeTexture(),
      transparent: true,
      roughness: 0.7,
      depthWrite: false,
    });
    const flat = new THREE.PlaneGeometry(0.66, 0.66).rotateX(-Math.PI / 2);
    const matrix = new THREE.Matrix4();
    const holes = new THREE.InstancedMesh(flat, this.holeMat, HOLES.length);
    HOLES.forEach((found, i) =>
      holes.setMatrixAt(i, matrix.makeTranslation(found.x, H + 0.012, found.z)),
    );
    holes.renderOrder = -1;
    holes.receiveShadow = true;
    group.add(holes);

    this.glow = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: ringTexture(), transparent: true, depthWrite: false }),
      HOLES.length,
    );
    this.glow.count = 0;
    this.glow.frustumCulled = false;
    this.glow.renderOrder = 2;
    this.group.add(this.glow);
    this.setSplit(split);
  }

  setSplit(split: boolean) {
    if (this.print) dispose(this.print);
    this.print = decal(this.top, 65, 21.5, 0, H + 0.024, 0, 62, ctx => {
      const font = '"Barlow Semi Condensed", sans-serif';
      for (const [z, c] of [
        [-10.25, '#d8322d'],
        [-7.8, '#2a5fd0'],
        [7.8, '#d8322d'],
        [10.25, '#2a5fd0'],
      ] as const) {
        ctx.fillStyle = c;
        for (const [a, w] of split
          ? [
              [-30, 29.2],
              [0.8, 29.2],
            ]
          : [[-30, 60]])
          ctx.fillRect(a!, z - 0.065, w!, 0.13);
      }
      for (const x of [-31, 31])
        for (const [rail, z] of Object.entries(RAIL_Z)) {
          const plus = rail[1] === '+';
          ctx.fillStyle = plus ? '#d8322d' : '#2a5fd0';
          ctx.fillRect(x - 0.3, z - 0.06, 0.6, 0.12);
          if (plus) ctx.fillRect(x - 0.06, z - 0.3, 0.12, 0.6);
        }
      ctx.fillStyle = '#5b676d';
      ctx.font = `500 .74px ${font}`;
      for (const c of [1, ...Array.from({ length: 12 }, (_, i) => (i + 1) * 5)])
        for (const z of [6.5, -6.5]) ctx.fillText(String(c), columnX(c), z);
      for (const [row, z] of Object.entries(ROW_Z))
        for (const x of [-31.9, 31.9]) ctx.fillText(row, x, z);
    });

    this.stripList = [];
    for (let c = 1; c <= COLUMNS; c++)
      for (const [s, n] of [
        [1, 'a-e'],
        [-1, 'f-j'],
      ] as const)
        this.stripList.push({ name: `${n}:${c}`, x: columnX(c), z: 3.5 * s, w: 0.64, d: 4.7 });
    for (const [rail, z] of Object.entries(RAIL_Z)) {
      const groups = new Map<string, number[]>();
      for (let n = 1; n <= 50; n++) {
        const k = stripOf(`${rail}${n}`, split);
        groups.set(k, [...(groups.get(k) ?? []), railX(n)]);
      }
      for (const [name, xs] of groups)
        this.stripList.push({
          name,
          x: (xs[0]! + xs.at(-1)!) / 2,
          z,
          w: xs.at(-1)! - xs[0]! + 0.7,
          d: 0.64,
        });
    }
    if (this.strips) {
      this.strips.removeFromParent();
      this.strips.geometry.dispose();
      this.strips.dispose();
    }
    // An open channel: a floor and two springy walls, like the clips inside a real board.
    const part = (w: number, h: number, d: number, x: number, y: number) =>
      new THREE.BoxGeometry(w, h, d).translate(x, y, 0);
    const channel = mergeGeometries([
      part(1, 0.14, 1, 0, -0.73),
      part(0.16, 1.6, 1, -0.42, 0),
      part(0.16, 1.6, 1, 0.42, 0),
    ]);
    this.strips = new THREE.InstancedMesh(channel, this.stripMat, this.stripList.length);
    this.strips.castShadow = this.strips.receiveShadow = true;
    this.strips.frustumCulled = false;
    this.group.add(this.strips);
    this.placeStrips();
    this.paint();
  }

  private placeStrips() {
    const matrix = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const point = new THREE.Vector3();
    const s = new THREE.Vector3();
    const side = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2);
    const straight = new THREE.Quaternion();
    this.stripList.forEach((st, i) => {
      const k = ease(
        (this.opening - Math.abs(st.x) * 0.014 - (Math.abs(st.z) > 7 ? 0.35 : 0)) / 0.55,
      );
      const long = st.w > st.d; // rails: the channel runs along the board
      point.set(st.x, 1.75 + (1 - k) * 16, st.z);
      if (long) {
        q.copy(side);
        s.set(st.d, 1, st.w);
      } else {
        q.copy(straight);
        s.set(st.w, 1, st.d);
      }
      s.multiplyScalar(Math.max(0.001, Math.min(1, k * 1.6)));
      this.strips!.setMatrixAt(i, matrix.compose(point, q, s));
    });
    this.strips!.instanceMatrix.needsUpdate = true;
  }

  setNets(nets: string[][]) {
    this.nets = nets;
    this.paint();
  }
  private paint() {
    const color = new Map<string, THREE.Color>();
    this.nets.forEach((net, i) =>
      net.forEach(s =>
        color.set(s, new THREE.Color(NET_COLORS[i % NET_COLORS.length]).multiplyScalar(1.25)),
      ),
    );
    this.stripList.forEach((s, i) => this.strips!.setColorAt(i, color.get(s.name) ?? STEEL));
    this.strips!.instanceColor!.needsUpdate = true;
  }

  setXray(on: boolean) {
    this.xrayTo = on ? 1 : 0;
  }
  /** Plays the opening: metal strips drop in, then the plastic closes over them. */
  open() {
    this.opening = 0;
  }
  get ready() {
    return this.opening >= 1.75;
  }
  skipOpening() {
    this.opening = 9;
    this.placeStrips();
  }

  /** Lights up holes. `far` is the distance from the start, so the light spreads outward. */
  highlight(holes: Map<string, number> | string[], kind: GlowKind = 'joined', main?: string) {
    const list = Array.isArray(holes) ? holes.map(h => [h, 0] as const) : [...holes];
    // Metal pins on parts can be joined too, but only holes are drawn here.
    this.glowing = list.flatMap(([id, far]) => {
      const found = hole(id);
      return found ? [{ ...found, far, big: id === main }] : [];
    });
    (this.glow.material as THREE.MeshBasicMaterial).color.copy(GLOW[kind]);
    this.glowAge = 0;
    this.glow.count = this.glowing.length;
  }

  /** Returns true while something is still moving. */
  update(dt: number, instant: boolean): boolean {
    let busy = false;
    if (this.opening < 3) {
      this.opening += dt;
      busy = true;
      if (instant) this.opening = 9;
      this.placeStrips();
      const k = ease((this.opening - 0.95) / 0.75);
      this.top.position.y = (1 - k) * 15;
      this.top.visible = this.opening > 0.95;
      this.shell.opacity = Math.min(1, k * 1.5);
    }
    if (this.xray !== this.xrayTo) {
      this.xray = instant
        ? this.xrayTo
        : THREE.MathUtils.clamp(this.xray + Math.sign(this.xrayTo - this.xray) * dt * 2.6, 0, 1);
      busy = true;
    }
    const x = this.xray * this.xray * (3 - 2 * this.xray);
    const solid = x === 0 && this.opening > 2;
    if (this.opening > 2) this.shell.opacity = 1 - 0.9 * x;
    if (this.shell.transparent === solid) {
      this.shell.transparent = !solid;
      this.shell.needsUpdate = true;
    }
    this.shell.depthWrite = x < 0.5;
    this.shellBits.forEach(mesh => {
      mesh.castShadow = x < 0.5;
    });
    this.holeMat.opacity = 1 - 0.75 * x;

    if (this.glowing.length) {
      const before = this.glowAge;
      const matrix = new THREE.Matrix4();
      const end = Math.max(...this.glowing.map(g => g.far)) / RIPPLE_SPEED + 0.35;
      this.glowAge += dt;
      if (before <= end) {
        busy = true;
        this.glowing.forEach((g, i) => {
          const t = instant ? 1 : (this.glowAge - g.far / RIPPLE_SPEED) / 0.3;
          const pop = t <= 0 ? 0 : t >= 1 ? 1 : 1 + Math.sin(t * Math.PI) * 0.75;
          const s = Math.max(0.0001, pop * (g.big ? 1.5 : 1.02));
          this.glow.setMatrixAt(i, matrix.makeScale(s, 1, s).setPosition(g.x, H + 0.04, g.z));
        });
        this.glow.instanceMatrix.needsUpdate = true;
      }
    }
    return busy;
  }
}

function canvasTexture(size: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  draw(canvas.getContext('2d')!);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}
/** A square hole with a molded edge: dark inside, a light lip on the side facing the lamp. */
const holeTexture = () =>
  canvasTexture(96, ctx => {
    const r = (a: number, rad: number, fill: string | CanvasGradient) => {
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.roundRect(a, a, 96 - 2 * a, 96 - 2 * a, rad);
      ctx.fill();
    };
    const lip = ctx.createLinearGradient(0, 0, 96, 96);
    lip.addColorStop(0, '#aab0ae');
    lip.addColorStop(0.5, '#cfd3cf');
    lip.addColorStop(1, '#ffffff');
    r(8, 14, lip);
    const deep = ctx.createLinearGradient(20, 16, 70, 84);
    deep.addColorStop(0, '#06090b');
    deep.addColorStop(0.65, '#1b2226');
    deep.addColorStop(1, '#48535a');
    r(19, 7, deep);
  });
const ringTexture = () =>
  canvasTexture(64, ctx => {
    ctx.fillStyle = '#ffffff77';
    ctx.beginPath();
    ctx.roundRect(6, 6, 52, 52, 12);
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.roundRect(8, 8, 48, 48, 11);
    ctx.stroke();
  });
