// The metal strips inside the breadboard. X-ray shows them, colored by what they're joined to.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { COLUMNS, columnX, HOLES, isRail, RAIL_Z, stripOf } from '../board/holes';
import { slowDown } from './motion';

/** Same color = same piece of metal. */
const NET_COLORS = [
  '#ff5a4d',
  '#3f8cff',
  '#ffc02e',
  '#2fd18a',
  '#c77dff',
  '#ff8f3d',
  '#2ed3e6',
  '#ff7ac0',
].map(color => new THREE.Color(color).multiplyScalar(1.25));
const STEEL = new THREE.Color('#c3ccd1');

const REST_HEIGHT = 1.75;
const DROP_HEIGHT = 16;
/** Rails drop in a little after the short strips. */
const RAIL_DELAY = 0.35;
const LENGTHWISE = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2);
const CROSSWISE = new THREE.Quaternion();

interface Strip {
  name: string;
  x: number;
  z: number;
  length: number;
  isRail: boolean;
}

export class StripView {
  readonly group = new THREE.Group();
  private strips: Strip[] = [];
  private nets: string[][] = [];
  private mesh?: THREE.InstancedMesh;
  private material = new THREE.MeshStandardMaterial({
    color: '#fff',
    metalness: 0.55,
    roughness: 0.32,
  });

  build(splitRails: boolean) {
    this.strips = [...columnStrips(), ...railStrips(splitRails)];
    this.mesh?.removeFromParent();
    this.mesh?.geometry.dispose();
    this.mesh?.dispose();
    this.mesh = new THREE.InstancedMesh(channel(), this.material, this.strips.length);
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.group.add(this.mesh);
    this.place(Infinity);
    this.paint();
  }

  setNets(nets: string[][]) {
    this.nets = nets;
    this.paint();
  }
  private paint() {
    const colors = new Map<string, THREE.Color>();
    this.nets.forEach((net, i) => {
      for (const name of net) colors.set(name, NET_COLORS[i % NET_COLORS.length]!);
    });
    this.strips.forEach(({ name }, i) => this.mesh!.setColorAt(i, colors.get(name) ?? STEEL));
    this.mesh!.instanceColor!.needsUpdate = true;
  }

  /** Puts the strips where they are this many seconds into the opening: they drop in from the middle outward. */
  place(openingAge: number) {
    const matrix = new THREE.Matrix4();
    const position = new THREE.Vector3();
    const scale = new THREE.Vector3();
    this.strips.forEach((strip, i) => {
      const delay = Math.abs(strip.x) * 0.014 + (strip.isRail ? RAIL_DELAY : 0);
      const landed = slowDown((openingAge - delay) / 0.55);
      position.set(strip.x, REST_HEIGHT + (1 - landed) * DROP_HEIGHT, strip.z);
      scale.set(0.64, 1, strip.length);
      scale.multiplyScalar(THREE.MathUtils.clamp(landed * 1.6, 0.001, 1));
      const rotation = strip.isRail ? LENGTHWISE : CROSSWISE;
      this.mesh!.setMatrixAt(i, matrix.compose(position, rotation, scale));
    });
    this.mesh!.instanceMatrix.needsUpdate = true;
  }
}

function columnStrips(): Strip[] {
  return Array.from({ length: COLUMNS }, (_, i) => i + 1).flatMap(column => {
    const strip = { x: columnX(column), length: 4.7, isRail: false };
    return [
      { ...strip, name: stripOf(`a${column}`), z: 3.5 },
      { ...strip, name: stripOf(`f${column}`), z: -3.5 },
    ];
  });
}

function railStrips(splitRails: boolean): Strip[] {
  const holesOnStrip = new Map<string, number[]>();
  for (const { id, x } of HOLES.filter(spot => isRail(spot.id))) {
    const name = stripOf(id, splitRails);
    holesOnStrip.set(name, [...(holesOnStrip.get(name) ?? []), x]);
  }
  return [...holesOnStrip].map(([name, xs]) => {
    const left = Math.min(...xs);
    const right = Math.max(...xs);
    return {
      name,
      x: (left + right) / 2,
      z: RAIL_Z[name.split(':')[0]!]!,
      length: right - left + 0.7,
      isRail: true,
    };
  });
}

/** An open channel: a floor and two springy walls, like the clips inside a real board. */
function channel() {
  const piece = (width: number, height: number, x: number, y: number) =>
    new THREE.BoxGeometry(width, height, 1).translate(x, y, 0);
  return mergeGeometries([
    piece(1, 0.14, 0, -0.73),
    piece(0.16, 1.6, -0.42, 0),
    piece(0.16, 1.6, 0.42, 0),
  ]);
}
