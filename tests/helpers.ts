// Short ways to put a circuit together, for tests.
import type { Item } from '../src/board/circuit';
import { EXAMPLES } from '../src/board/examples';
import { partDef } from '../src/parts';

export const place = (
  id: string,
  part: string,
  holes: string[],
  props: Item['props'] = {},
): Item => ({ id, part, holes, rot: 0, props: { ...partDef(part)!.props, ...props } });

export const wire = (from: string, to: string, id = `${from}-${to}`) =>
  place(id, 'jumper-wires', [from, to]);

export const exampleItems = (name: string) =>
  EXAMPLES.find(example => example.name === name)!.items;

/** The same items, with one of them changed. */
export const change = (items: Item[], id: string, changes: Partial<Item>) =>
  items.map(item => (item.id === id ? { ...item, ...changes } : item));
