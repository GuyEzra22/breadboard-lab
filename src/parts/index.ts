// Finds every part file in ./kit on its own. To add a part to the kit, add a file there.
// Parts from the form are added while the app runs.
import { ownPartDef, type OwnPart } from './own';
import type { Category, PartDef } from './types';

const files = import.meta.glob<{ default: PartDef | PartDef[] }>('./kit/*.ts', { eager: true });

const ORDER: Category[] = [
  'Wires',
  'Resistors',
  'Lights',
  'Buttons and knobs',
  'Power',
  'Sound',
  'Sensors',
  'Capacitors',
  'Chips and transistors',
  'Boards and connectors',
  'Other parts',
];

const inTrayOrder = (a: PartDef, b: PartDef) =>
  ORDER.indexOf(a.category) - ORDER.indexOf(b.category) ||
  Number(!!a.comingIn) - Number(!!b.comingIn) ||
  (a.order ?? 0) - (b.order ?? 0);

/** The parts in the tray. */
export const PARTS: PartDef[] = Object.values(files)
  .flatMap(file => file.default)
  .sort(inTrayOrder);

const byId = new Map(PARTS.map(def => [def.id, def]));
if (byId.size !== PARTS.length) throw new Error('Two part files use the same id');
export const partDef = (id: string) => byId.get(id);

export function addToTray(own: OwnPart) {
  const def = ownPartDef(own);
  if (PARTS.some(({ id }) => id === def.id)) return;
  byId.set(def.id, def);
  PARTS.push(def);
  PARTS.sort(inTrayOrder);
}
/** The part stays known, because undo can bring one back to the board. */
export function takeFromTray(id: string) {
  const index = PARTS.findIndex(def => def.id === id);
  if (index >= 0 && PARTS[index]!.own) PARTS.splice(index, 1);
}
