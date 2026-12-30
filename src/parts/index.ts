// Finds every part file in ./kit on its own. To add a part, add a file there.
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
];

export const PARTS: PartDef[] = Object.values(files)
  .flatMap(file => file.default)
  .sort(
    (a, b) =>
      ORDER.indexOf(a.category) - ORDER.indexOf(b.category) ||
      Number(!!a.comingIn) - Number(!!b.comingIn) ||
      (a.order ?? 0) - (b.order ?? 0),
  );

const byId = new Map(PARTS.map(def => [def.id, def]));
if (byId.size !== PARTS.length) throw new Error('Two part files use the same id');
export const partDef = (id: string) => byId.get(id);
