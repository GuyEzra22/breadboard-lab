// The 3D view: camera, effects, and drawing the circuit's parts. It never changes the circuit.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutlinePass } from 'three/addons/postprocessing/OutlinePass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import type { Item } from '../board/circuit';
import { hole } from '../board/holes';
import { locate, postOf, type Spot } from '../board/locate';
import type { Simulation } from '../sim/simulate';
import type { PartDef, Props } from '../parts/types';
import { partDef } from '../parts';
import { Bench } from './bench';
import { BoardView } from './board';
import { dispose, H, V } from './build';
import { FlowView } from './flow';
import { GlowView, type Glow } from './glow';
import { buildPart, routeOf, setLive, type BuildPoint } from './shape';

export type ViewName = 'home' | 'top' | 'front' | 'side' | 'fit';
/** ok: it fits here. bad: it doesn't. float: not over the board yet. */
export type GhostState = 'ok' | 'bad' | 'float';
export interface Insets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}
interface Drawn {
  item: Item;
  spots: Spot[];
  key: string;
  group: THREE.Group;
  tag: HTMLElement;
}
interface Animation {
  t: number;
  wait: number;
  length: number;
  run(t: number): void;
  done?(): void;
}

const reduced = matchMedia('(prefers-reduced-motion:reduce)');
const smooth = (t: number) => t * t * (3 - 2 * t);
/** Falls in and settles with one small bounce. */
const drop = (t: number) => Math.abs(Math.exp(-6.5 * t) * Math.cos(9.5 * t));

export class SceneView {
  readonly renderer = new THREE.WebGLRenderer({
    antialias: false,
    powerPreference: 'high-performance',
  });
  readonly orbit: OrbitControls;
  readonly board: BoardView;
  showLabels = false;
  /** Called after each drawn frame, for on-screen things that follow the 3D view. */
  onFrame: (() => void) | null = null;
  private scene = new THREE.Scene();
  private bench = new Bench(this.scene);
  private cam = new THREE.PerspectiveCamera(32, 1, 1, 700);
  private ray = new THREE.Raycaster();
  private composer: EffectComposer;
  private bloom: UnrealBloomPass;
  private outlines: { selected: OutlinePass; hover: OutlinePass; trouble: OutlinePass };
  private flow = new FlowView();
  private glow = new GlowView();
  private items: Item[] = [];
  private drawn = new Map<string, Drawn>();
  private ghost: { group: THREE.Group; key: string; to: THREE.Vector3 } | null = null;
  private hologram: THREE.Group | null = null;
  private handles = new THREE.Group();
  private animations: Animation[] = [];
  private fly: {
    p: THREE.Vector3;
    q: THREE.Vector3;
    pos: THREE.Vector3;
    tgt: THREE.Vector3;
    t: number;
    speed: number;
  } | null = null;
  private selected: string | null = null;
  private hiddenId: string | null = null;
  private inset: Insets = { top: 0, right: 0, bottom: 0, left: 0 };
  private shift = { x: 0, y: 0 };
  private shiftTo = { x: 0, y: 0 };
  private awake = 2;
  private slow = 0;
  private ratio = Math.min(devicePixelRatio, 2);
  private first = true;
  private clock = 0;

  constructor(
    private stage: HTMLElement,
    split: boolean,
    night: boolean,
  ) {
    const renderer = this.renderer;
    const s = this.scene;
    renderer.setPixelRatio(this.ratio);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.toneMapping = THREE.NeutralToneMapping;
    stage.prepend(renderer.domElement);
    const pm = new THREE.PMREMGenerator(renderer);
    s.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    pm.dispose();
    this.bench.setNight(night, true);
    this.board = new BoardView(split);
    s.add(this.board.group, this.handles, this.flow.mesh, this.glow.group);

    const size = new THREE.Vector2(stage.clientWidth, stage.clientHeight);
    this.composer = new EffectComposer(
      renderer,
      new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 4 }),
    );
    this.composer.setPixelRatio(this.ratio);
    const outline = (color: string, strength: number) => {
      const o = new OutlinePass(size.clone(), s, this.cam);
      o.visibleEdgeColor.set(color);
      o.hiddenEdgeColor.set(color).multiplyScalar(0.35);
      o.edgeStrength = strength;
      o.edgeThickness = 1;
      o.edgeGlow = 0;
      return o;
    };
    this.outlines = {
      selected: outline('#ffb21a', 3.2),
      hover: outline('#ffffff', 2),
      trouble: outline('#ff2d20', 5),
    };
    this.bloom = new UnrealBloomPass(size.clone(), 0.38, 0.5, 1.3);
    // Outlines come after the glow effect: a selected LED must not look like it is lit.
    for (const p of [
      new RenderPass(s, this.cam),
      this.bloom,
      this.outlines.hover,
      this.outlines.trouble,
      this.outlines.selected,
      new OutputPass(),
    ])
      this.composer.addPass(p);

    this.orbit = new OrbitControls(this.cam, renderer.domElement);
    Object.assign(this.orbit, {
      enableDamping: true,
      dampingFactor: 0.09,
      minDistance: 9,
      maxDistance: 190,
      maxPolarAngle: Math.PI * 0.485,
      zoomToCursor: true,
    });
    this.orbit.addEventListener('change', () => this.wake());
    for (const type of ['pointerdown', 'pointermove', 'wheel'] as const)
      renderer.domElement.addEventListener(
        type,
        () => {
          if (type !== 'pointermove') this.fly = null;
          this.wake();
        },
        { passive: true },
      );
    addEventListener('keydown', () => this.wake());

    this.resize();
    const [p, t] = this.homeView();
    this.cam.position.copy(p);
    this.orbit.target.copy(t);
    new ResizeObserver(() => this.resize()).observe(stage);
    let last = performance.now();
    renderer.setAnimationLoop(now => {
      const dt = (now - last) / 1000;
      last = now;
      this.tick(dt);
    });
  }

  /** Keeps drawing for a while. When nothing happens the app draws nothing, which saves power. */
  wake(seconds = 0.6) {
    this.awake = Math.max(this.awake, seconds);
  }

  private animate(a: Omit<Animation, 't' | 'wait'> & { wait?: number }) {
    if (reduced.matches) {
      a.run(1);
      a.done?.();
      return;
    }
    a.run(0);
    this.animations.push({ wait: 0, ...a, t: 0 });
  }

  /** The opening: the board puts itself together while the camera swings in. Returns its length in seconds. */
  playOpening(): number {
    if (reduced.matches) {
      this.view('home');
      return 0;
    }
    this.board.open();
    const [p, t] = this.homeView();
    this.cam.position.set(-52, 13, 46);
    this.orbit.target.set(-6, 5, 0);
    this.flyTo(p, t, 0.42);
    return 1.75;
  }
  /** Aims the opening at the whole circuit, once its parts are there. */
  fitOpening() {
    const [pos, tgt] = this.homeView();
    if (this.fly) Object.assign(this.fly, { pos, tgt });
    else this.view('home');
  }
  skipOpening() {
    this.board.skipOpening();
    this.wake();
  }

  // ---------- drawing the circuit
  sync(items: Item[], selected: string | null, hiddenId: string | null = null) {
    this.wake();
    this.items = items;
    const keep = new Set(items.map(i => i.id));
    for (const [id, d] of this.drawn) if (!keep.has(id)) this.leave(id, d);
    let order = 0;
    for (const item of items) {
      const old = this.drawn.get(item.id);
      const def = partDef(item.part)!;
      const spots = item.holes.map(h => locate(h, items, partDef)!);
      // A plug turns with the part it's in, and moves when that part moves.
      const rot = def.legs === 'plug' ? postOf(item.holes[0]!, items, partDef)!.item.rot : item.rot;
      const key = JSON.stringify([spots, rot, item.props, item.part]);
      if (old?.key === key) {
        old.item = item;
        continue;
      }
      if (old) dispose(old.group);
      const group = buildPart(def, spots, rot, item.props);
      group.userData.itemId = item.id;
      this.scene.add(group);
      const tag =
        old?.tag ??
        this.stage.appendChild(Object.assign(document.createElement('div'), { className: 'tag' }));
      tag.textContent = def.name;
      this.drawn.set(item.id, { item, spots, key, group, tag });
      const moved = !old || JSON.stringify(old.spots) !== JSON.stringify(spots);
      const base = H + spots[0]!.y;
      if (moved && hiddenId !== item.id) {
        const height = old ? 1.6 : this.first ? 12 : 3.4;
        const opening = this.first;
        this.animate({
          length: this.first ? 0.8 : 0.6,
          wait: this.first ? order++ * 0.07 : 0,
          run: t => {
            group.position.y = base + height * (t >= 1 ? 0 : drop(t));
            group.userData.waiting = opening && t === 0;
            group.visible = t > 0 && item.id !== this.hiddenId;
          },
        });
      }
    }
    this.first = false;
    this.selected = selected;
    this.hiddenId = hiddenId;
    for (const [id, d] of this.drawn)
      d.group.visible = id !== hiddenId && !d.group.userData.waiting;

    for (const object of [...this.handles.children]) dispose(object);
    const sel = selected && selected !== hiddenId ? this.drawn.get(selected) : undefined;
    this.outlines.selected.selectedObjects = sel ? [sel.group] : [];
    if (sel && ['bendy', 'wire'].includes(partDef(sel.item.part)!.legs))
      sel.spots.forEach((p, i) => {
        const material = new THREE.MeshBasicMaterial({
          color: '#ffb21a',
          depthTest: false,
          transparent: true,
        });
        material.userData.own = true;
        const ball = new THREE.Mesh(new THREE.SphereGeometry(0.44, 24, 16), material);
        ball.position.set(p.x, H + 0.3 + p.y, p.z);
        ball.renderOrder = 10;
        ball.userData.leg = i;
        this.handles.add(ball);
      });
  }

  private leave(id: string, drawn: Drawn) {
    this.drawn.delete(id);
    drawn.tag.remove();
    if (this.outlines.hover.selectedObjects[0] === drawn.group)
      this.outlines.hover.selectedObjects = [];
    const y = drawn.group.position.y;
    this.animate({
      length: 0.24,
      run: t => {
        drawn.group.position.y = y + 5 * t * t;
        drawn.group.scale.setScalar(Math.max(0.001, 1 - t * t));
      },
      done: () => dispose(drawn.group),
    });
  }

  /** Shows what the simulation found: lit parts, moving dots, and red outlines around trouble. */
  show(sim: Simulation, pressed: ReadonlySet<string>, dots: boolean) {
    const glows: Glow[] = [];
    for (const [id, d] of this.drawn) {
      const def = partDef(d.item.part)!;
      const reading = sim.readings.get(id);
      setLive(def, d.group, { reading, pressed: pressed.has(id), props: d.item.props });
      const lens = d.group.getObjectByName('lens') as THREE.Mesh | undefined;
      if (lens && reading?.light && id !== this.hiddenId) {
        // Where the part will rest, even while it is still dropping in.
        const point = lens.getWorldPosition(V(0, 0, 0));
        point.y += 2 + H + d.spots[0]!.y - d.group.position.y;
        glows.push({
          at: point,
          color: `#${(lens.material as THREE.MeshStandardMaterial).color.getHexString()}`,
          strength: reading.light,
        });
      }
    }
    this.glow.set(glows);
    this.flow.set(
      !dots
        ? []
        : sim.flows.flatMap(f => {
            if ('strip' in f) {
              const [a, b] = f.strip.map(h => hole(h)!);
              return [{ amps: f.amps, points: [V(a!.x, 1.7, a!.z), V(b!.x, 1.7, b!.z)] }];
            }
            const drawn = this.drawn.get(f.item);
            if (!drawn || f.item === this.hiddenId) return [];
            const y = drawn.group.position.y;
            drawn.group.position.y = H + drawn.spots[0]!.y;
            const points = routeOf(
              partDef(drawn.item.part)!,
              drawn.group,
              drawn.spots,
              drawn.item.props,
              f.from,
              f.to,
            );
            drawn.group.position.y = y;
            return [{ amps: f.amps, points }];
          }),
    );
    this.outlines.trouble.selectedObjects = [
      ...new Set(sim.warnings.filter(warning => warning.level === 'danger').flatMap(w => w.items)),
    ]
      .filter(id => id !== this.selected)
      .flatMap(id => this.drawn.get(id)?.group ?? []);
    this.wake();
  }

  setHover(id: string | null) {
    const group = id && id !== this.selected ? this.drawn.get(id)?.group : undefined;
    const now = this.outlines.hover.selectedObjects[0];
    if (group === now) return;
    this.outlines.hover.selectedObjects = group ? [group] : [];
    this.wake();
  }

  /** The preview while you place or move something. It glides, so it feels held. */
  setGhost(
    def: PartDef | null,
    points: BuildPoint[] = [],
    rot = 0,
    props: Props = {},
    state: GhostState = 'ok',
  ) {
    this.wake();
    // A plug has only one place to go, right on top of the guide's outline.
    if (this.hologram) this.hologram.visible = def?.legs !== 'plug';
    if (!def) {
      if (this.ghost) dispose(this.ghost.group);
      this.ghost = null;
      return;
    }
    const o = points[0]!;
    const key = JSON.stringify([
      def.id,
      points.map(p => [p.x - o.x, p.z - o.z, p.y ?? 0]),
      rot,
      props,
      state,
    ]);
    const point = V(
      o.x,
      H + (o.y ?? 0) + (state === 'float' ? 3.2 : def.legs === 'wire' ? 0 : 0.9),
      o.z,
    );
    if (key === this.ghost?.key) {
      this.ghost.to.copy(point);
      return;
    }
    const from = this.ghost?.group.position.clone();
    if (this.ghost) dispose(this.ghost.group);
    const group = buildPart(def, points, rot, props);
    this.tint(group, state === 'bad' ? '#ff3b30' : null, state === 'bad' ? 0.55 : 0.92);
    group.position.copy(from && def.legs !== 'wire' ? from : point);
    this.scene.add(group);
    this.ghost = { group, key, to: point };
  }

  /** Shows where the guide wants a part to go. */
  setHologram(def: PartDef | null, points: BuildPoint[] = [], props: Props = {}, rot = 0) {
    if (this.hologram) dispose(this.hologram);
    this.hologram = null;
    this.wake();
    if (!def) return;
    this.hologram = buildPart(def, points, rot, props);
    this.hologram.userData.base = H + (points[0]!.y ?? 0);
    this.tint(this.hologram, '#37e39a', 0.3);
    this.scene.add(this.hologram);
  }

  private tint(group: THREE.Group, color: string | null, opacity: number) {
    group.traverse(object => {
      if (!(object instanceof THREE.Mesh)) return;
      const old = object.material as THREE.MeshStandardMaterial;
      const material = old.clone();
      material.userData = { own: true };
      material.transparent = true;
      material.opacity = Math.min(opacity, old.opacity);
      if (color) {
        material.color.set(color);
        material.map = null;
        material.emissive?.set(color).multiplyScalar(0.35);
        material.metalness = 0;
      }
      if (old.userData.own) old.dispose();
      object.material = material;
      object.castShadow = !color;
    });
  }

  // ---------- finding what is under the mouse
  private aim(e: { clientX: number; clientY: number }) {
    const r = this.renderer.domElement.getBoundingClientRect();
    this.ray.setFromCamera(
      new THREE.Vector2(
        ((e.clientX - r.left) / r.width) * 2 - 1,
        1 - ((e.clientY - r.top) / r.height) * 2,
      ),
      this.cam,
    );
  }
  pickLeg(event: PointerEvent): number | null {
    this.aim(event);
    return (
      (this.ray.intersectObjects(this.handles.children)[0]?.object.userData.leg as
        number | undefined) ?? null
    );
  }
  /** The part under the mouse. `action` is set on the bits you can press or switch. */
  pick(event: PointerEvent): { id: string; action?: string } | null {
    this.aim(event);
    const groups = [...this.drawn.values()]
      .map(drawn => drawn.group)
      .filter(group => group.visible);
    let object: THREE.Object3D | null = this.ray.intersectObjects(groups, true)[0]?.object ?? null;
    const action = object?.userData.action as string | undefined;
    while (object && !object.userData.itemId) object = object.parent;
    return object ? { id: object.userData.itemId as string, action } : null;
  }
  /** The metal pin nearest to the mouse, on any part. */
  pickPost(e: { clientX: number; clientY: number }, reach = 13): string | null {
    let best: string | null = null;
    let near = reach;
    for (const i of this.items)
      for (const post of partDef(i.part)?.posts ?? []) {
        if (post.kind !== 'post') continue;
        const loc = `@${i.id}.${post.id}`;
        const at = locate(loc, this.items, partDef)!;
        const s = this.toScreen(V(at.x, H + at.y + 0.7, at.z));
        const d = Math.hypot(s.x - e.clientX, s.y - e.clientY);
        if (d < near) {
          near = d;
          best = loc;
        }
      }
    return best;
  }
  /** Where the mouse points on the board's top surface. */
  pickSurface(e: { clientX: number; clientY: number }): { x: number; z: number } | null {
    this.aim(e);
    const point = this.ray.ray.intersectPlane(new THREE.Plane(V(0, 1, 0), -H), V(0, 0, 0));
    return point && { x: point.x, z: point.z };
  }
  private toScreen(point: THREE.Vector3) {
    point.project(this.cam);
    return {
      x: ((point.x + 1) / 2) * this.stage.clientWidth,
      y: ((1 - point.y) / 2) * this.stage.clientHeight,
      ok: point.z < 1 && Math.abs(point.x) < 1 && Math.abs(point.y) < 1,
    };
  }
  screenOf(id: string) {
    const found = hole(id)!;
    this.cam.updateMatrixWorld();
    return this.toScreen(V(found.x, H, found.z));
  }
  screenOfPost(loc: string) {
    const p = locate(loc, this.items, partDef)!;
    this.cam.updateMatrixWorld();
    return this.toScreen(V(p.x, H + p.y + 0.7, p.z));
  }
  /** Screen position just above a part. */
  topOf(id: string) {
    const drawn = this.drawn.get(id);
    if (!drawn || !drawn.group.visible) return null;
    const bounds = new THREE.Box3().setFromObject(drawn.group);
    const point = bounds.getCenter(V(0, 0, 0));
    point.y = bounds.max.y;
    return this.toScreen(point);
  }

  // ---------- camera and light
  setNight(on: boolean) {
    this.bench.setNight(on, reduced.matches);
    this.wake();
  }
  setXray(on: boolean) {
    this.board.setXray(on);
    this.wake();
  }
  /**
   * Tells the camera which edges of the window are covered by panels. It's only used the next time the
   * camera is asked to move: the board must never slide away while someone is working on it.
   */
  setInsets(i: Insets) {
    this.inset = i;
  }

  private frame(
    dir: THREE.Vector3,
    point: THREE.Vector3,
    w: number,
    h: number,
  ): [THREE.Vector3, THREE.Vector3] {
    const W = this.stage.clientWidth || 1;
    const Hh = this.stage.clientHeight || 1;
    const i = this.inset;
    const f = Math.tan((this.cam.fov * Math.PI) / 360);
    const freeW = Math.max(200, W - i.left - i.right);
    const freeH = Math.max(160, Hh - i.top - i.bottom);
    const d = Math.max(((h / 2 / f) * Hh) / freeH, ((w / 2 / f) * Hh) / freeW) * 1.06;
    return [point.clone().addScaledVector(dir.normalize(), Math.min(d, 185)), point];
  }
  /** The board and everything around it, from left to right. */
  private extent() {
    const bounds = new THREE.Box3(V(-33, 0, -11), V(33, 0, 11));
    for (const drawn of this.drawn.values()) bounds.expandByObject(drawn.group);
    if (this.hologram) bounds.expandByObject(this.hologram);
    return { middle: (bounds.min.x + bounds.max.x) / 2, width: bounds.max.x - bounds.min.x };
  }
  private homeView() {
    const { middle, width } = this.extent();
    return this.frame(V(-0.16, 1, 0.92), V(middle, 1, 0.6), width + 6, 31);
  }
  /** Moves the camera only if this part landed outside the clear part of the window. */
  reveal(id: string) {
    const drawn = this.drawn.get(id);
    if (!drawn) return;
    const bounds = new THREE.Box3().setFromObject(drawn.group);
    const i = this.inset;
    const W = this.stage.clientWidth;
    const Hh = this.stage.clientHeight;
    const out = [bounds.min, bounds.max].some(point => {
      const p = this.toScreen(point.clone());
      return p.x < i.left || p.x > W - i.right || p.y < i.top || p.y > Hh - i.bottom;
    });
    if (out) this.view('home');
  }
  private flyTo(pos: THREE.Vector3, tgt: THREE.Vector3, speed = 1.5) {
    this.shiftTo = {
      x: (this.inset.right - this.inset.left) / 2,
      y: (this.inset.bottom - this.inset.top) / 2,
    };
    if (reduced.matches) {
      this.cam.position.copy(pos);
      this.orbit.target.copy(tgt);
    } else
      this.fly = {
        p: this.cam.position.clone(),
        q: this.orbit.target.clone(),
        pos,
        tgt,
        t: 0,
        speed,
      };
    this.wake();
  }
  view(name: ViewName) {
    const sel = this.selected ? this.drawn.get(this.selected) : undefined;
    if (name === 'fit' && sel) {
      const bounds = new THREE.Box3().setFromObject(sel.group);
      const s = Math.max(11, bounds.getSize(V(0, 0, 0)).length() * 1.4);
      this.flyTo(...this.frame(V(-0.3, 0.75, 1), bounds.getCenter(V(0, 0, 0)), s, s * 0.8));
    } else if (name === 'top') this.flyTo(...this.frame(V(0, 1, 0.001), V(0, 0, 0), 68, 24));
    else if (name === 'front') this.flyTo(...this.frame(V(0, 0.09, 1), V(0, 4, 0), 68, 14));
    else if (name === 'side') this.flyTo(...this.frame(V(1, 0.12, 0), V(0, 4, 0), 28, 16));
    else this.flyTo(...this.homeView());
  }

  /** A picture of the circuit as it is now, always from the same angle. */
  picture(w: number, h: number, type = 'image/jpeg'): string {
    const { renderer: R, cam } = this;
    const canvas = R.domElement;
    const pos = cam.position.clone();
    const quat = cam.quaternion.clone();
    const aspect = cam.aspect;
    const hidden = [this.ghost?.group, this.hologram, this.handles].filter(
      group => !!group && group.visible,
    ) as THREE.Object3D[];
    hidden.forEach(object => {
      object.visible = false;
    });
    this.board.highlight([]);
    const [W, Hh] = [canvas.width, canvas.height];
    const scale = Math.min(W / w, Hh / h);
    const cw = w * scale;
    const ch = h * scale;
    cam.clearViewOffset();
    const { middle, width } = this.extent();
    cam.position
      .set(-13, 82, 76)
      .multiplyScalar((Math.max(0.74, (W / Hh / (w / h)) * 0.74) * width) / 66);
    cam.position.x += middle;
    cam.lookAt(middle, 1, 0);
    cam.updateMatrixWorld();
    R.setRenderTarget(null);
    R.render(this.scene, cam);
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    c.getContext('2d')!.drawImage(canvas, (W - cw) / 2, (Hh - ch) / 2, cw, ch, 0, 0, w, h);
    cam.position.copy(pos);
    cam.quaternion.copy(quat);
    cam.aspect = aspect;
    this.applyShift();
    hidden.forEach(object => {
      object.visible = true;
    });
    this.wake();
    return c.toDataURL(type, 0.82);
  }

  private applyShift() {
    const w = this.stage.clientWidth;
    const h = this.stage.clientHeight;
    this.cam.setViewOffset(w, h, this.shift.x, this.shift.y, w, h);
  }
  private resize() {
    const w = this.stage.clientWidth;
    const h = this.stage.clientHeight;
    if (!w || !h) return;
    this.renderer.setPixelRatio(this.ratio);
    this.renderer.setSize(w, h);
    this.composer.setPixelRatio(this.ratio);
    this.composer.setSize(w, h);
    this.cam.aspect = w / h;
    this.applyShift();
    this.wake();
  }

  private tick(real: number) {
    const dt = Math.min(real, 0.05);
    const still = reduced.matches;
    this.clock += dt;
    let busy = this.bench.update(dt);
    if (this.board.update(dt, still)) busy = true;

    for (const animation of [...this.animations]) {
      if (!this.board.ready && !still) break;
      busy = true;
      if ((animation.wait -= dt) > 0) continue;
      animation.t = Math.min(1, animation.t + dt / animation.length);
      animation.run(animation.t);
      if (animation.t === 1) {
        this.animations.splice(this.animations.indexOf(animation), 1);
        animation.done?.();
      }
    }
    const f = this.fly;
    if (f) {
      busy = true;
      f.t = Math.min(1, f.t + dt * f.speed);
      const k = f.speed < 1 ? 1 - (1 - f.t) ** 4 : smooth(f.t);
      this.cam.position.lerpVectors(f.p, f.pos, k);
      this.orbit.target.lerpVectors(f.q, f.tgt, k);
      if (f.t === 1) this.fly = null;
    }
    const dx = this.shiftTo.x - this.shift.x;
    const dy = this.shiftTo.y - this.shift.y;
    if (dx || dy) {
      const near = still || Math.hypot(dx, dy) < 0.5;
      const k = near ? 1 : 1 - Math.exp(-dt * 11);
      this.shift.x += dx * k;
      this.shift.y += dy * k;
      this.applyShift();
      busy = true;
    }
    if (this.ghost) {
      const point = this.ghost.group.position;
      if (point.distanceTo(this.ghost.to) > 0.005) {
        point.lerp(this.ghost.to, still ? 1 : 1 - Math.exp(-dt * 26));
        busy = true;
      }
    }
    if (this.hologram && !still) {
      this.hologram.position.y =
        this.hologram.userData.base + 0.5 + Math.sin(this.clock * 3) * 0.35;
      busy = true;
    }
    if (this.flow.active && !still) {
      this.flow.update(dt, this.cam.position);
      busy = true;
    }
    this.glow.look(this.cam.position);
    this.orbit.update();
    // Never look from under the table or lose the board.
    this.orbit.target.clamp(V(-75, 0, -30), V(75, 12, 30));

    if (busy) this.wake(0.2);
    if (this.awake <= 0) return;
    this.awake -= dt;
    this.adapt(real);
    this.outlines.hover.enabled = this.outlines.hover.selectedObjects.length > 0;
    this.outlines.selected.enabled = this.outlines.selected.selectedObjects.length > 0;
    this.outlines.trouble.enabled = this.outlines.trouble.selectedObjects.length > 0;
    this.composer.render(dt);
    this.placeTags();
    this.onFrame?.();
  }

  /** Lowers the sharpness, then the glow, when the computer can't keep up. */
  private adapt(real: number) {
    if (this.clock < 4 || real > 0.4) return;
    this.slow = this.slow * 0.96 + (real > 0.03 ? 1 : 0) * 0.04;
    if (this.slow < 0.7) return;
    this.slow = 0;
    if (this.ratio > 1) {
      this.ratio = Math.max(1, this.ratio - 0.5);
      this.resize();
    } else this.bloom.enabled = false;
  }

  private placeTags() {
    for (const [id, d] of this.drawn) {
      const p =
        this.showLabels && id !== this.selected && partDef(d.item.part)!.legs !== 'wire'
          ? this.topOf(id)
          : null;
      d.tag.style.display = p?.ok ? '' : 'none';
      if (p?.ok) d.tag.style.transform = `translate(${p.x}px,${p.y}px) translate(-50%,-135%)`;
    }
  }
}
