// A second, small camera. It takes the pictures of the parts bins and shows one part up close.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { defaultOffsets } from '../board/placement';
import type { PartDef, Props } from '../parts/types';
import { dispose, V } from './build';
import { buildPart } from './shape';

const random = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 2 ** 32;
};
const bounds = (object: THREE.Object3D) => new THREE.Box3().setFromObject(object);

export class Studio {
  private R = new THREE.WebGLRenderer({
    antialias: true,
    alpha: true,
    preserveDrawingBuffer: true,
  });
  private scene = new THREE.Scene();
  private cam = new THREE.PerspectiveCamera(24, 1, 0.1, 300);
  private model: {
    def: PartDef;
    props: Props;
    group: THREE.Group;
    size: number;
    middle: THREE.Vector3;
  } | null = null;

  constructor() {
    this.R.toneMapping = THREE.NeutralToneMapping;
    const pm = new THREE.PMREMGenerator(this.R);
    this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    pm.dispose();
    this.scene.environmentIntensity = 0.55;
    const sun = new THREE.DirectionalLight('#fff6ea', 2.2);
    sun.position.set(-4, 9, 5);
    this.scene.add(sun);
  }
  private shoot(w: number, h: number, canvas: HTMLCanvasElement) {
    this.R.setSize(w, h, false);
    this.cam.aspect = w / h;
    this.cam.updateProjectionMatrix();
    this.R.render(this.scene, this.cam);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(this.R.domElement, 0, 0);
  }

  /** A pile of `count` parts, the way they would lie in a bin. */
  pile(def: PartDef, count: number, canvas: HTMLCanvasElement, w: number, h: number) {
    if (this.model) this.model.group.visible = false;
    const pile = new THREE.Group();
    const one = buildPart(def, defaultOffsets(def), 0, def.props ?? {});
    const rnd = random(def.id.length * 977 + 13);
    const inner = new THREE.Group();
    inner.add(one);
    const box = bounds(one);
    const point = box.getSize(V(0, 0, 0));
    if (def.legs === 'wire' || point.y > point.x) inner.rotation.x = Math.PI / 2; // lay tall things on their side
    const b = bounds(inner);
    const mid = b.getCenter(V(0, 0, 0));
    const size = b.getSize(V(0, 0, 0));
    inner.position.set(-mid.x, -b.min.y, -mid.z);
    const reach = Math.max(size.x, size.z);
    const shown = Math.min(count, 16);
    for (let i = 0; i < shown; i++) {
      const group = new THREE.Group();
      group.add(inner.clone());
      const ring = shown === 1 ? 0 : Math.sqrt((i + 0.4) / shown);
      const a = i * 2.4 + rnd();
      group.position.set(
        Math.cos(a) * ring * reach * 0.62,
        (1 - ring) * size.y * Math.min(1.8, shown / 7),
        Math.sin(a) * ring * reach * 0.36,
      );
      group.rotation.set((rnd() - 0.5) * 0.3, rnd() * Math.PI * 2, (rnd() - 0.5) * 0.3);
      if (shown === 1) group.rotation.set(0, 0.5, 0);
      pile.add(group);
    }
    this.scene.add(pile);
    const d =
      reach * (shown === 1 ? 3.6 : def.legs === 'rigid' ? 5.9 : def.legs === 'wire' ? 3.7 : 4.15);
    this.cam.position.set(0, d * 0.86, d * 0.62);
    this.cam.lookAt(0, size.y * (shown > 1 ? 0.75 : 0.3), 0);
    this.shoot(w, h, canvas);
    dispose(one);
    pile.removeFromParent();
  }

  /** Shows one part up close. Returns where the end of each leg is, as a share of the picture. */
  show(
    def: PartDef,
    props: Props,
    canvas: HTMLCanvasElement,
    w: number,
    h: number,
    yaw: number,
    tilt: number,
  ): { x: number; y: number }[] {
    if (!this.model || this.model.def !== def || this.model.props !== props) {
      if (this.model) dispose(this.model.group);
      const group = new THREE.Group();
      group.add(buildPart(def, defaultOffsets(def), 0, props));
      const box = bounds(group);
      const size = box.getSize(V(0, 0, 0));
      this.scene.add(group);
      this.model = {
        def,
        props,
        group,
        size: Math.max(size.x * 1.05, size.y * 1.45, size.z * 1.05),
        middle: box.getCenter(V(0, 0, 0)),
      };
    }
    const m = this.model;
    const d = m.size * 2.35;
    m.group.visible = true;
    this.cam.position
      .set(
        Math.sin(yaw) * Math.cos(tilt) * d,
        Math.sin(tilt) * d,
        Math.cos(yaw) * Math.cos(tilt) * d,
      )
      .add(m.middle);
    this.cam.lookAt(m.middle);
    this.shoot(w, h, canvas);
    const base = bounds(m.group).min.y;
    return def.pins.map(pin => {
      const point = V(pin.at[0], base, pin.at[1]).project(this.cam);
      return { x: (point.x + 1) / 2, y: (1 - point.y) / 2 };
    });
  }
}
