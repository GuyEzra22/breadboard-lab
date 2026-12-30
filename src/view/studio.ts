// A second, small camera. It takes the pictures of the parts bins and shows one part up close.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { defaultOffsets } from '../board/placement';
import type { PartDef, Props } from '../parts/types';
import { dispose, V } from './build';
import { buildPart } from './shape';

interface Size {
  width: number;
  height: number;
}

/** How far the camera stands from a pile, by how much room its parts take. */
const PILE_DISTANCE = { rigid: 5.9, wire: 3.7, bendy: 4.15, plug: 4.15 };
const SINGLE_DISTANCE = 3.6;
/** In radians. Each part lies this far around the pile from the one before, so they never line up. */
const GOLDEN_ANGLE = 2.4;

export class Studio {
  private renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: true,
    preserveDrawingBuffer: true,
  });
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(24, 1, 0.1, 300);
  /** The part shown up close. Kept between frames while the person turns it. */
  private model: { def: PartDef; props: Props; group: THREE.Group } | null = null;

  constructor() {
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    const environment = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = environment.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.55;
    environment.dispose();
    const sun = new THREE.DirectionalLight('#fff6ea', 2.2);
    sun.position.set(-4, 9, 5);
    this.scene.add(sun);
  }

  /** A pile of `count` parts, the way they would lie in a bin. */
  pile(def: PartDef, count: number, canvas: HTMLCanvasElement, size: Size) {
    if (this.model) this.model.group.visible = false;
    const part = lyingPart(def);
    const partSize = boundsOf(part).getSize(V(0, 0, 0));
    const reach = Math.max(partSize.x, partSize.z);
    const isSingle = count === 1;

    const pile = new THREE.Group();
    const random = randomFrom(def.id.length * 977 + 13);
    for (let i = 0; i < count; i++) {
      const copy = new THREE.Group();
      copy.add(part.clone());
      if (isSingle) copy.rotation.y = 0.5;
      else {
        const outward = Math.sqrt((i + 0.4) / count);
        const angle = i * GOLDEN_ANGLE + random();
        copy.position.set(
          Math.cos(angle) * outward * reach * 0.62,
          (1 - outward) * partSize.y * Math.min(1.8, count / 7),
          Math.sin(angle) * outward * reach * 0.36,
        );
        copy.rotation.set((random() - 0.5) * 0.3, random() * Math.PI * 2, (random() - 0.5) * 0.3);
      }
      pile.add(copy);
    }
    this.scene.add(pile);

    const distance = reach * (isSingle ? SINGLE_DISTANCE : PILE_DISTANCE[def.legs]);
    this.camera.position.set(0, distance * 0.86, distance * 0.62);
    this.camera.lookAt(0, partSize.y * (isSingle ? 0.3 : 0.75), 0);
    this.photograph(canvas, size);
    dispose(part);
    pile.removeFromParent();
  }

  /** Shows one part up close. Returns where the end of each leg is, as a share of the picture. */
  show(
    def: PartDef,
    props: Props,
    canvas: HTMLCanvasElement,
    size: Size,
    { yaw, tilt }: { yaw: number; tilt: number },
  ): { x: number; y: number }[] {
    const model = this.modelOf(def, props);
    model.visible = true;
    const bounds = boundsOf(model);
    const modelSize = bounds.getSize(V(0, 0, 0));
    const middle = bounds.getCenter(V(0, 0, 0));
    const distance = Math.max(modelSize.x * 1.05, modelSize.y * 1.45, modelSize.z * 1.05) * 2.35;
    this.camera.position
      .set(Math.sin(yaw) * Math.cos(tilt), Math.sin(tilt), Math.cos(yaw) * Math.cos(tilt))
      .multiplyScalar(distance)
      .add(middle);
    this.camera.lookAt(middle);
    this.photograph(canvas, size);

    return def.pins.map(({ at: [x, z] }) => {
      const point = V(x, bounds.min.y, z).project(this.camera);
      return { x: (point.x + 1) / 2, y: (1 - point.y) / 2 };
    });
  }

  private modelOf(def: PartDef, props: Props): THREE.Group {
    if (this.model?.def === def && this.model.props === props) return this.model.group;
    if (this.model) dispose(this.model.group);
    const group = buildPart(def, defaultOffsets(def), 0, props);
    this.scene.add(group);
    this.model = { def, props, group };
    return group;
  }

  private photograph(canvas: HTMLCanvasElement, { width, height }: Size) {
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.render(this.scene, this.camera);
    // Setting a canvas's size also clears it.
    canvas.width = width;
    canvas.height = height;
    canvas.getContext('2d')!.drawImage(this.renderer.domElement, 0, 0);
  }
}

const boundsOf = (object: THREE.Object3D) => new THREE.Box3().setFromObject(object);

/** One part resting on the ground around (0, 0). Tall parts and wires lie on their side. */
function lyingPart(def: PartDef): THREE.Group {
  const group = new THREE.Group();
  const part = buildPart(def, defaultOffsets(def), 0, def.props ?? {});
  group.add(part);
  const size = boundsOf(part).getSize(V(0, 0, 0));
  if (def.legs === 'wire' || size.y > size.x) group.rotation.x = Math.PI / 2;
  const bounds = boundsOf(group);
  const middle = bounds.getCenter(V(0, 0, 0));
  group.position.set(-middle.x, -bounds.min.y, -middle.z);
  return group;
}

/** Random numbers that are the same every time, so a pile doesn't change shape when it's drawn again. */
function randomFrom(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}
