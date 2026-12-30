// Turning a circuit into JSON and back. Files from outside are checked piece by piece.
import type { Props } from '../parts/types';
import { newId, placementProblem, type Circuit, type FindPart, type Item } from './circuit';

export const FORMAT = 'breadboard-lab';
export const VERSION = 1;

export const toJson = (c: Circuit) =>
  JSON.stringify({ format: FORMAT, version: VERSION, name: c.name, items: c.items }, null, 2);

export interface ReadResult {
  circuit: Circuit;
  skipped: string[];
}

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** Throws an Error with a plain-word message when the text is not a circuit file. */
export function fromJson(text: string, find: FindPart): ReadResult {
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

  const items: Item[] = [];
  const skipped: string[] = [];
  const ids = new Set<string>();
  for (const raw of data.items) {
    if (!isObject(raw) || typeof raw.part !== 'string' || !Array.isArray(raw.holes)) {
      skipped.push('A damaged part entry');
      continue;
    }
    const def = find(raw.part);
    if (!def || def.comingIn) {
      skipped.push(`${def?.name ?? raw.part}: this app doesn’t have that part yet`);
      continue;
    }
    const holes = raw.holes.filter((h): h is string => typeof h === 'string');
    const rot = [0, 1, 2, 3].includes(raw.rot as number) ? (raw.rot as number) : 0;
    const problem = placementProblem(items, find, def, holes, rot);
    if (problem) {
      skipped.push(`${def.name}: ${problem}`);
      continue;
    }
    const props: Props = { ...def.props };
    if (isObject(raw.props))
      for (const [k, v] of Object.entries(raw.props))
        if (typeof v === typeof def.props?.[k]) {
          const choices = def.options?.find(o => o.prop === k)?.choices;
          if (!choices || choices.some(c => c.value === v))
            props[k] = v as string | number | boolean;
        }
    const id = typeof raw.id === 'string' && !ids.has(raw.id) ? raw.id : newId();
    ids.add(id);
    items.push({ id, part: def.id, holes, rot, props });
  }
  const name =
    typeof data.name === 'string' && data.name.trim()
      ? data.name.trim().slice(0, 80)
      : 'Imported circuit';
  return { circuit: { id: newId(), name, items }, skipped };
}
