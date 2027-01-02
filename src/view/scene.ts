// The 3D view as the rest of the app sees it. It draws the circuit but never changes it.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { Item } from '../board/circuit';
import { hole } from '../board/holes';
import type { Turn } from '../board/turn';
import type { PartDef, Props } from '../parts/types';
import type { Flow, Simulation } from '../sim/simulate';
import { Bench } from './bench';
import { BoardView } from './board';
import { boundsOf, STRIP_HEIGHT, V } from './build';
import { CameraRig, type Insets } from './camera';
import { Effects } from './effects';
import { FlowView, type FlowPath } from './flow';
import { Ghost, Hologram, type GhostState } from './ghost';
import { GlowView, type Glow } from './glow';
import { Hand, type Grip } from './hand';
import { LegHandles } from './leg-handles';
import { Animations, isStill } from './motion';
import { photograph, type Size } from './photo';
import { Picker, type MousePosition } from './picker';
import { PlacedParts, type DrawnPart } from './placed-parts';
import { routeOf, setLive, type BuildPoint } from './shape';
import { Shots, type ViewName } from './shots';

/** The middle of the part of a metal pin that sticks out. */
const POST_MIDDLE = 0.7;
/** Longest step in one frame, so nothing jumps after a pause. */
const MAX_FRAME_SECONDS = 0.05;

export class SceneView {
  readonly renderer = new THREE.WebGLRenderer({
    antialias: false,
    powerPreference: 'high-performance',
  });
  readonly board: BoardView;
  /** Finds what is under the mouse. */
  readonly picker: Picker;
  showLabels = false;
  /** Called after each drawn frame, for on-screen things that follow the 3D view. */
  onFrame: (() => void) | null = null;

  private scene = new THREE.Scene();
  private bench = new Bench(this.scene);
  private rig: CameraRig;
  private shots: Shots;
  private effects: Effects;
  private animations = new Animations();
  private parts: PlacedParts;
  private handles = new LegHandles();
  private hand: Hand;
  private ghost: Ghost;
  private hologram: Hologram;
  private flow = new FlowView();
  private glow = new GlowView();
  private selectedId: string | null = null;
  private secondsAwake = 2;
  /** True while something covers the whole view, so there is nothing to draw. */
  isCovered = false;
  private isOpening = false;

  constructor(
    private stage: HTMLElement,
    splitRails: boolean,
    night: boolean,
  ) {
    const { renderer, scene } = this;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.toneMapping = THREE.NeutralToneMapping;
    stage.prepend(renderer.domElement);
    const environment = new THREE.PMREMGenerator(renderer);
    scene.environment = environment.fromScene(new RoomEnvironment(), 0.04).texture;
    environment.dispose();

    this.bench.setNight(night, true);
    this.board = new BoardView(splitRails);
    this.rig = new CameraRig(stage, renderer.domElement);
    this.hand = new Hand(this.rig);
    const { board: held, rings } = this.hand;
    this.parts = new PlacedParts(held, stage, this.animations);
    this.ghost = new Ghost(held);
    this.hologram = new Hologram(held);
    held.add(this.board.group, this.handles.group, this.flow.mesh, this.glow.group);
    scene.add(held, rings);
    this.shots = new Shots(this.rig, this.parts, this.hologram);
    this.picker = new Picker(renderer.domElement, this.rig, this.parts, this.handles, loc =>
      this.screenOf(loc),
    );
    this.effects = new Effects(renderer, stage, scene, this.rig.camera);

    this.resize();
    this.rig.jumpTo(this.shots.home(this.isHeld));
    new ResizeObserver(() => this.resize()).observe(stage);
    this.keepAwake();
    let last = performance.now();
    renderer.setAnimationLoop(now => {
      this.tick((now - last) / 1000);
      last = now;
    });
  }

  get orbit() {
    return this.rig.orbit;
  }

  private keepAwake() {
    const wake = () => this.wake();
    this.orbit.addEventListener('change', wake);
    for (const type of ['pointerdown', 'pointermove', 'wheel'])
      this.renderer.domElement.addEventListener(type, wake, { passive: true });
    addEventListener('keydown', wake);
  }
  /** Keeps drawing for a while. When nothing happens the app draws nothing, which saves power. */
  wake(seconds = 0.6) {
    this.secondsAwake = Math.max(this.secondsAwake, seconds);
  }

  /** Like wake, and also draws the shadows again. A camera move alone doesn't change them. */
  private wakeWithShadows(seconds?: number) {
    this.renderer.shadowMap.needsUpdate = true;
    this.wake(seconds);
  }

  // ---------- the circuit
  sync(items: Item[], selectedId: string | null, movingId: string | null = null) {
    this.selectedId = selectedId;
    this.parts.sync(items, movingId);
    this.dropStaleHover();
    const selected =
      selectedId && selectedId !== movingId ? this.parts.drawn.get(selectedId) : undefined;
    this.effects.outline('selected', selected ? [selected.group] : []);
    this.handles.show(selected);
    this.wakeWithShadows();
  }

  /** A part that was removed or built again must not keep its old outline. */
  private dropStaleHover() {
    const groups = [...this.parts.drawn.values()].map(part => part.group);
    const hovered = this.effects.outlined('hover');
    if (!hovered.every(object => groups.includes(object as THREE.Group)))
      this.effects.outline('hover', []);
  }

  /** Shows what the simulation found: lit parts, moving dots, and red outlines around trouble. */
  show(sim: Simulation, pressed: ReadonlySet<string>, showDots: boolean) {
    for (const [id, { def, group, item }] of this.parts.drawn)
      setLive(def, group, {
        reading: sim.readings.get(id),
        pressed: pressed.has(id),
        props: item.props,
      });
    this.glow.set([...this.parts.drawn.values()].flatMap(part => this.glowOf(part, sim) ?? []));
    this.flow.set(showDots ? sim.flows.flatMap(flow => this.pathOf(flow) ?? []) : []);

    const inTrouble = sim.warnings
      .filter(warning => warning.level === 'danger')
      .flatMap(warning => warning.items)
      .filter(id => id !== this.selectedId);
    this.effects.outline(
      'trouble',
      [...new Set(inTrouble)].flatMap(id => this.parts.drawn.get(id)?.group ?? []),
    );
    this.wakeWithShadows();
  }

  private glowOf(part: DrawnPart, sim: Simulation): Glow | null {
    const { light: strength, color } = sim.readings.get(part.item.id) ?? {};
    const lens = part.group.getObjectByName('lens');
    if (!strength || !(lens instanceof THREE.Mesh) || this.parts.isHidden(part.item.id))
      return null;
    // Where the part will rest, even while it is still dropping in.
    const at = this.hand.board.worldToLocal(lens.getWorldPosition(V(0, 0, 0)));
    at.y += 2 + this.parts.restingHeight(part) - part.group.position.y;
    return { at, color: color ?? `#${lens.material.color.getHexString()}`, strength };
  }

  private pathOf(flow: Flow): FlowPath | null {
    if ('strip' in flow) {
      const points = flow.strip.map(id => {
        const { x, z } = hole(id)!;
        return V(x, STRIP_HEIGHT, z);
      });
      return { id: flow.strip.join(), amps: flow.amps, points };
    }
    const part = this.parts.drawn.get(flow.item);
    if (!part || this.parts.isHidden(flow.item)) return null;
    const { def, group, spots, item } = part;
    const currentHeight = group.position.y;
    group.position.y = this.parts.restingHeight(part);
    const points = routeOf(def, group, spots, item.props, flow.from, flow.to);
    group.position.y = currentHeight;
    return { id: [flow.item, flow.from, flow.to].join(), amps: flow.amps, points };
  }

  /** Takes the whole board in the hand, turned like this. null puts it down. */
  hold(turn: Turn | null, axes: Turn) {
    this.hand.hold(turn, axes);
    this.wakeWithShadows();
  }
  get isHeld() {
    return this.hand.isHolding;
  }
  /** What the mouse can turn the held board by. */
  gripAt(mouse: MousePosition): Grip | null {
    return this.hand.gripAt(this.picker.rayAt(mouse));
  }
  /** How the board lies after the mouse pulled the grip this many pixels. */
  pullBoard(grip: Grip, x: number, y: number): Turn {
    return this.hand.pull(grip, x, y);
  }
  lightRing(grip: Grip | null) {
    this.hand.lightUp(grip);
    this.wake();
  }

  setHover(id: string | null) {
    const group = id && id !== this.selectedId ? this.parts.drawn.get(id)?.group : undefined;
    if (group === this.effects.outlined('hover')[0]) return;
    this.effects.outline('hover', group ? [group] : []);
    this.wake();
  }

  /** The preview while you place or move something. null takes it away. */
  setGhost(
    def: PartDef | null,
    points: BuildPoint[] = [],
    rot = 0,
    props: Props = {},
    state: GhostState = 'ok',
  ) {
    if (def) this.ghost.show(def, points, rot, props, state);
    else this.ghost.hide();
    // A plug has only one place to go, right on top of the guide's outline.
    if (this.hologram.group) this.hologram.group.visible = def?.legs !== 'plug';
    this.wakeWithShadows();
  }
  /** Shows where the guide wants a part to go. null takes it away. */
  setHologram(def: PartDef | null, points: BuildPoint[] = [], props: Props = {}) {
    if (def) this.hologram.show(def, points, props);
    else this.hologram.hide();
    this.wakeWithShadows();
  }

  /** Where a hole or metal pin is on the screen. */
  screenOf(loc: string) {
    const point = this.parts.locate(loc)!;
    if (!hole(loc)) point.y += POST_MIDDLE;
    this.rig.camera.updateMatrixWorld();
    return this.rig.toScreen(this.hand.board.localToWorld(point));
  }
  /** The place on the screen just above a part. */
  topOf(id: string) {
    const part = this.parts.drawn.get(id);
    if (!part?.group.visible) return null;
    const bounds = boundsOf(part.group);
    const point = bounds.getCenter(V(0, 0, 0));
    point.y = bounds.max.y;
    return this.rig.toScreen(point);
  }

  // ---------- camera and light
  setNight(on: boolean) {
    this.bench.setNight(on, isStill());
    this.wake();
  }
  setXray(on: boolean) {
    this.board.setXray(on);
    this.wakeWithShadows();
  }
  /**
   * Tells the camera which edges of the window are covered by panels. It's only used the next time the
   * camera is asked to move: the board must never slide away while someone is working on it.
   */
  setInsets(insets: Insets) {
    this.rig.insets = insets;
  }

  view(name: ViewName) {
    this.rig.flyTo(this.shots.of(name, this.isHeld, this.parts.drawn.get(this.selectedId ?? '')));
    this.wake();
  }
  /** Moves the camera only if this part landed outside the clear part of the window. */
  reveal(id: string) {
    const part = this.parts.drawn.get(id);
    if (!part) return;
    const { min, max } = boundsOf(part.group);
    const isClear = [min, max].every(point => this.rig.isInFreePart(this.rig.toScreen(point)));
    if (!isClear) this.view('home');
  }

  /** The opening: the board puts itself together while the camera swings in. Returns its length in seconds. */
  playOpening(): number {
    if (isStill()) {
      this.view('home');
      return 0;
    }
    this.isOpening = true;
    this.board.playOpening();
    this.rig.jumpTo({ position: V(-52, 13, 46), target: V(-6, 5, 0) });
    this.rig.flyTo(this.shots.home(this.isHeld), 0.42, progress => 1 - (1 - progress) ** 4);
    return BoardView.OPENING_SECONDS;
  }
  /** Aims the opening at the whole circuit, once its parts are there. */
  fitOpening() {
    if (this.rig.isFlying) {
      this.warmUp();
      this.hideCurrent(true);
      this.rig.redirect(this.shots.home(this.isHeld));
    } else this.view('home');
  }
  /**
   * The graphics card stops for a moment when it meets a material or a shape for the first time. This
   * draws everything once behind the loading screen, so that doesn't happen in the middle of the opening.
   */
  private warmUp() {
    const { camera } = this.rig;
    const position = camera.position.clone();
    const rotation = camera.quaternion.clone();
    const waiting = [...this.parts.drawn.values()].filter(({ group }) => !group.visible);
    const { position: home, target } = this.shots.home(this.isHeld);
    camera.position.copy(home);
    camera.lookAt(target);
    for (const { group } of waiting) group.visible = true;

    this.board.warmUp(() => {
      this.renderer.shadowMap.needsUpdate = true;
      this.effects.render(0, 0);
    });

    for (const { group } of waiting) group.visible = false;
    camera.position.copy(position);
    camera.quaternion.copy(rotation);
    this.wakeWithShadows();
  }
  /** In the opening, the dots and the glow wait until every part they belong to is there. */
  private hideCurrent(isHidden: boolean) {
    this.flow.mesh.visible = !isHidden;
    this.glow.hide(isHidden);
  }
  /** True while the camera or the parts move on their own, as in the opening. */
  get isBusy() {
    return !this.board.isReady || this.rig.isFlying || this.animations.isPlaying;
  }
  skipOpening() {
    this.board.skipOpening();
    this.wakeWithShadows();
  }

  /** A picture of the circuit as it is now, always from the same angle. */
  picture(size: Size, type?: string): string {
    const extras = [this.ghost.group, this.hologram.group, this.handles.group];
    const hidden = extras.flatMap(group => (group?.visible ? [group] : []));
    for (const group of hidden) group.visible = false;
    this.board.highlight([]);
    let picture = '';
    this.hand.whileLying(() => {
      picture = photograph(this.renderer, this.scene, this.rig, this.shots.extent(), size, type);
    });
    for (const group of hidden) group.visible = true;
    this.wakeWithShadows();
    return picture;
  }

  private resize() {
    const { clientWidth, clientHeight } = this.stage;
    if (!clientWidth || !clientHeight) return;
    this.effects.resize();
    this.rig.resize(clientWidth, clientHeight);
    this.wake();
  }

  private tick(realSeconds: number) {
    const seconds = Math.min(realSeconds, MAX_FRAME_SECONDS);
    // Every one of these has to run, so don't join them with ||.
    const changing = [
      this.bench.update(seconds),
      this.board.update(seconds, isStill()),
      this.board.isReady && this.animations.update(seconds),
      this.ghost.update(seconds),
      this.hand.update(seconds),
    ];
    const eye = this.hand.board.worldToLocal(this.rig.camera.position.clone());
    const moving = [
      this.hologram.update(seconds),
      this.rig.update(seconds),
      !isStill() && this.flow.update(seconds, eye),
    ];
    if (this.isOpening && this.board.isReady && !this.animations.isPlaying) {
      this.isOpening = false;
      this.hideCurrent(false);
    }
    this.glow.look(eye);

    if (changing.includes(true)) this.wakeWithShadows(0.2);
    if (moving.includes(true)) this.wake(0.2);
    if (this.secondsAwake <= 0 || this.isCovered) return;
    this.secondsAwake -= seconds;
    this.effects.render(seconds, realSeconds);
    this.placeTags();
    this.onFrame?.();
  }

  private placeTags() {
    for (const [id, { def, tag }] of this.parts.drawn) {
      const isWanted = this.showLabels && id !== this.selectedId && def.legs !== 'wire';
      const point = isWanted ? this.topOf(id) : null;
      tag.style.display = point?.isVisible ? '' : 'none';
      if (point) tag.style.transform = `translate(${point.x}px,${point.y}px) translate(-50%,-135%)`;
    }
  }
}
