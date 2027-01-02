// Finds every shape in ./shapes on its own. To add a shape, add a file there.
import * as THREE from 'three';
import type { Point } from '../board/geometry';
import type { PartDef, Props } from '../parts/types';
import type { Reading } from '../sim/model';
import { H, STRIP_HEIGHT, V } from './build';

export interface ShapeInput {
  /** Distance between the first and last leg, for bendy parts and wires. */
  length: number;
  /** How much higher the last leg is than the first. */
  rise: number;
  props: Props;
  /** The `shape` settings from the part file. */
  options: Record<string, unknown>;
}
export interface LiveState {
  reading?: Reading;
  pressed: boolean;
  props: Props;
}
/** Where a leg or post is, inside the shape. */
export type Place = (id: string) => THREE.Vector3;

/** Builds the part around its first leg. y = 0 is where that leg meets the board. Bendy parts lie along +x. */
export type Shape = (group: THREE.Group, input: ShapeInput) => void;

interface ShapeFile {
  default: Shape;
  /** Shows what the simulation found: light, a pressed button, a switch. */
  live?(group: THREE.Group, state: LiveState): void;
  /** The way current takes through the part, from one leg to another. */
  route?(input: ShapeInput, from: string, to: string, at: Place): THREE.Vector3[];
}

const files = import.meta.glob<ShapeFile>('./shapes/*.ts', { eager: true });
const shapes = new Map(
  Object.entries(files).map(([path, file]) => [/([^/]+)\.ts$/.exec(path)![1]!, file]),
);
const shapeOf = (def: PartDef) => shapes.get(def.shape!.kind)!;

export type BuildPoint = Point & { y?: number };

function inputFor(def: PartDef, points: BuildPoint[], props: Props): ShapeInput {
  const first = points[0]!;
  const last = points.at(-1)!;
  return {
    length: Math.hypot(last.x - first.x, last.z - first.z),
    rise: (last.y ?? 0) - (first.y ?? 0),
    props: { ...def.props, ...props },
    options: def.shape!,
  };
}

export function buildPart(def: PartDef, points: BuildPoint[], rot: number, props: Props) {
  const group = new THREE.Group();
  const first = points[0]!;
  const last = points.at(-1)!;
  shapeOf(def).default(group, inputFor(def, points, props));
  group.position.set(first.x, H + (first.y ?? 0), first.z);
  const turnsAsAWhole = def.legs === 'rigid' || def.legs === 'plug';
  group.rotation.y = turnsAsAWhole
    ? (rot * Math.PI) / 2
    : -Math.atan2(last.z - first.z, last.x - first.x);
  return group;
}

export const setLive = (def: PartDef, group: THREE.Group, state: LiveState) =>
  shapeOf(def).live?.(group, state);

/** The path current takes through a part, in positions on the board. */
export function routeOf(
  def: PartDef,
  group: THREE.Group,
  points: BuildPoint[],
  props: Props,
  from: string,
  to: string,
): THREE.Vector3[] {
  group.updateMatrix();
  const toPart = group.matrix.clone().invert();
  const legPoint = (id: string) => points[def.pins.findIndex(pin => pin.id === id)];
  const at: Place = id => {
    const leg = legPoint(id);
    if (!leg) return V(...def.posts!.find(post => post.id === id)!.at);
    const height = group.position.y + (leg.y ?? 0) - (points[0]!.y ?? 0);
    return V(leg.x, height, leg.z).applyMatrix4(toPart);
  };
  const straight = () => [at(from), at(from).setY(0.8), at(to).setY(0.8), at(to)];
  const route = shapeOf(def).route?.(inputFor(def, points, props), from, to, at) ?? straight();
  const path = route.map(point => point.clone().applyMatrix4(group.matrix));

  // Legs in holes reach down to the metal strip.
  const stripBelow = (id: string, end: THREE.Vector3) => {
    const leg = legPoint(id);
    return leg && !leg.y ? [V(end.x, STRIP_HEIGHT, end.z)] : [];
  };
  return [...stripBelow(from, path[0]!), ...path, ...stripBelow(to, path.at(-1)!)];
}
