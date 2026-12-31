// The circuit being built: placed parts and how to count and remove them.
import type { Sketch } from '../code/sketch';
import type { PartDef, Props } from '../parts/types';
import { hole } from './holes';
import { parsePost } from './locate';

/** A part placed on the board. */
export interface Item {
  id: string;
  /** Part definition id. */
  part: string;
  /** Where each leg is, in the order of the definition's pins: a hole, or a post on another part (see locate.ts). */
  holes: string[];
  /** Quarter turns, 0 to 3. */
  rot: number;
  props: Props;
}

export interface Circuit {
  id: string;
  name: string;
  items: Item[];
  /** The code of each board that runs code, by item. It isn't in the item, so that undo leaves it alone. */
  code?: Record<string, Sketch>;
}

export type FindPart = (id: string) => PartDef | undefined;

export const newId = () => Math.random().toString(36).slice(2, 10);
export const emptyCircuit = (name: string): Circuit => ({ id: newId(), name, items: [] });

/** True when every leg is in a hole, so the part can be moved or turned as a whole. */
export const isLoose = (item: Item) => item.holes.every(loc => !!hole(loc));

/** How many more of a part can be placed. Pieces cut from a strip share the strip's quantity. */
export function countLeft(items: Item[], find: FindPart, def: PartDef, owned: number): number {
  const { cutFrom } = def;
  if (!cutFrom) return owned - items.filter(item => item.part === def.id).length;

  let usedPieces = 0;
  for (const item of items) {
    const cut = find(item.part)?.cutFrom;
    if (cut?.part === cutFrom.part) usedPieces += cut.pieces;
  }
  return Math.floor((owned * cutFrom.perWhole - usedPieces) / cutFrom.pieces);
}

/** Takes out a part, and everything that was plugged into it. */
export function without(items: Item[], id: string): Item[] {
  const attached = items.filter(
    item => item.id !== id && item.holes.some(loc => parsePost(loc)?.item === id),
  );
  return attached.reduce(
    (left, item) => without(left, item.id),
    items.filter(item => item.id !== id),
  );
}
