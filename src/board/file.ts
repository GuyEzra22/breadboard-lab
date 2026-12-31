// Turning a circuit into JSON and back. Files from outside are checked piece by piece.
import { readSketch, type Sketch } from '../code/sketch';
import { checkOwnPart, ownPartDef, type OwnPart } from '../parts/own';
import type { OptionDef, PartDef, Props } from '../parts/types';
import { newId, type Circuit, type FindPart, type Item } from './circuit';
import { parsePost } from './locate';
import { placementProblem } from './placement';

const FORMAT = 'breadboard-lab';
const VERSION = 1;
const MAX_NAME_LENGTH = 80;

/** Parts the person added go into the file too, so that it opens on another computer. */
export function toJson({ name, items, code = {} }: Circuit, find: FindPart): string {
  const used = new Set(items.map(item => item.part));
  const ownParts = [...used].flatMap(id => find(id)?.own ?? []);
  const parts = ownParts.length ? { ownParts } : {};
  const usedCode = Object.entries(code).filter(([id]) => items.some(item => item.id === id));
  const sketches = usedCode.length ? { code: Object.fromEntries(usedCode) } : {};
  const file = { format: FORMAT, version: VERSION, name, ...parts, items, ...sketches };
  return JSON.stringify(file, null, 2);
}

export interface ReadResult {
  circuit: Circuit;
  /** Why each left-out part was left out, in plain words. */
  skipped: string[];
  /** Added parts that this circuit uses. */
  ownParts: OwnPart[];
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Throws an Error with a plain-word message when the text is not a circuit file. */
export function fromJson(text: string, find: FindPart): ReadResult {
  const data = parseFile(text);
  const inFile = ownPartsIn(data.ownParts);
  const findAny: FindPart = id => find(id) ?? inFile.get(id);
  const skipped: string[] = [];
  const loaded: { item: Item; order: number }[] = [];
  const ids = new Set<string>();

  for (const { raw, order } of socketsFirst(data.items)) {
    const placed = loaded.map(entry => entry.item);
    const result = readItem(raw, placed, findAny);
    if (typeof result === 'string') {
      skipped.push(result);
      continue;
    }
    if (ids.has(result.id)) result.id = newId();
    ids.add(result.id);
    loaded.push({ item: result, order });
  }

  const items = loaded.sort((a, b) => a.order - b.order).map(entry => entry.item);
  const name = typeof data.name === 'string' ? data.name.trim().slice(0, MAX_NAME_LENGTH) : '';
  const used = new Set(items.map(item => item.part));
  const ownParts = [...used].flatMap(id => findAny(id)!.own ?? []);
  const code = codeIn(data.code, items, findAny);
  const circuit = { id: newId(), name: name || 'Imported circuit', items, ...(code && { code }) };
  return { circuit, skipped, ownParts };
}

function codeIn(raw: unknown, items: Item[], find: FindPart): Record<string, Sketch> | undefined {
  if (!isObject(raw)) return undefined;
  const sketches = items.flatMap(({ id, part }) => {
    const sketch = find(part)!.controller && readSketch(raw[id]);
    return sketch ? [[id, sketch] as const] : [];
  });
  return sketches.length ? Object.fromEntries(sketches) : undefined;
}

function ownPartsIn(raw: unknown): Map<string, PartDef> {
  const checked = (Array.isArray(raw) ? raw : []).map(checkOwnPart);
  const defs = checked.flatMap(own => (typeof own === 'string' ? [] : [ownPartDef(own)]));
  return new Map(defs.map(def => [def.id, def]));
}

function parseFile(text: string) {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('This file is not readable. It may be damaged, or not a circuit file.');
  }
  if (!isObject(data) || data.format !== FORMAT || !Array.isArray(data.items))
    throw new Error('This is not a Breadboard Lab circuit file.');
  if (typeof data.version !== 'number' || data.version > VERSION)
    throw new Error('This file was made by a newer version of Breadboard Lab.');
  const { name, items, ownParts, code } = data;
  return { name, items: items as unknown[], ownParts, code };
}

/**
 * A wire can be saved before the part it plugs into, because dragging its end keeps its place in the
 * list. Parts that stand in holes are read first, so that part is already there.
 */
function socketsFirst(rawItems: unknown[]) {
  const plugsIntoPart = (raw: unknown) =>
    isObject(raw) &&
    Array.isArray(raw.holes) &&
    raw.holes.some(hole => typeof hole === 'string' && parsePost(hole));
  return rawItems
    .map((raw, order) => ({ raw, order }))
    .sort((a, b) => Number(plugsIntoPart(a.raw)) - Number(plugsIntoPart(b.raw)));
}

/** Returns the item, or why it can't be used. */
function readItem(raw: unknown, placed: Item[], find: FindPart): Item | string {
  if (!isObject(raw) || typeof raw.part !== 'string' || !Array.isArray(raw.holes))
    return 'A damaged part entry';
  const def = find(raw.part);
  if (!def || def.comingIn) return `${def?.name ?? raw.part}: this app doesn’t have that part yet`;

  const holes = raw.holes.filter((hole): hole is string => typeof hole === 'string');
  const rot = [0, 1, 2, 3].includes(raw.rot as number) ? (raw.rot as number) : 0;
  const problem = placementProblem(placed, find, def, holes, rot);
  if (problem) return `${def.name}: ${problem}`;

  const id = typeof raw.id === 'string' ? raw.id : newId();
  return { id, part: def.id, holes, rot, props: readProps(raw.props, def) };
}

/** Keeps only settings this part has, with a value it allows. */
function readProps(raw: unknown, def: PartDef): Props {
  const props: Props = { ...def.props };
  if (!isObject(raw)) return props;
  for (const [name, fallback] of Object.entries(def.props ?? {})) {
    const value = raw[name];
    if (typeof value !== typeof fallback) continue;
    const option = def.options?.find(({ prop }) => prop === name);
    if (!option || allows(option, value)) props[name] = value as Props[string];
  }
  return props;
}

function allows(option: OptionDef, value: unknown): boolean {
  if ('choices' in option) return option.choices.some(choice => choice.value === value);
  const { min, max } = option.slider;
  return typeof value === 'number' && value >= min && value <= max;
}
