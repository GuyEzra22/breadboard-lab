import { readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Circuit } from '../src/board/circuit';
import { EXAMPLES } from '../src/board/examples';
import { fromJson, toJson } from '../src/board/file';
import { Library } from '../src/board/library';
import { placementProblem } from '../src/board/placement';
import { addToTray, partDef, PARTS, takeFromTray } from '../src/parts';
import { checkOwnPart, ownPartDef, type OwnPart } from '../src/parts/own';
import { hasModel, simulate } from '../src/sim/simulate';

const shapes = new Set(readdirSync('src/view/shapes').map(file => file.replace('.ts', '')));
const sensor: OwnPart = {
  kind: 'other',
  quantity: 1,
  id: 'abc',
  name: 'Motion sensor',
  what: 'Notices when someone walks by.',
  legs: ['VCC', 'OUT', 'GND'],
  rows: 1,
};
const examples: OwnPart[] = [
  { kind: 'resistor', quantity: 5, ohms: 4700 },
  { kind: 'led', quantity: 5, color: 'orange' },
  { kind: 'electrolytic', quantity: 5, microfarads: 470, volts: 25 },
  { kind: 'ceramic', quantity: 5, picofarads: 10000 },
  sensor,
  { ...sensor, id: 'abd', legs: ['1', '2', '3', '4', '5', '6', '7', '8'], rows: 2 },
];

describe('a part from the form', () => {
  it.each(examples)('of kind $kind has all the app needs', own => {
    expect(checkOwnPart(own)).toEqual(own);
    const def = ownPartDef(own);
    expect(def.pins[0]!.at).toEqual([0, 0]);
    expect(shapes.has(def.shape!.kind)).toBe(true);
    expect(def.sim ? hasModel(def.sim.model) : own.kind === 'other').toBe(true);
    expect(def.info.what && def.info.direction && def.info.howTo).toBeTruthy();
  });
  it('has the right name and print', () => {
    expect(examples.slice(0, 4).map(own => ownPartDef(own).name)).toEqual([
      'Resistor 4.7K',
      'Orange LED',
      'Electrolytic capacitor 470uF 25V',
      'Ceramic capacitor 10nF (103)',
    ]);
  });
  it.each([
    [{ kind: 'resistor', ohms: 0 }, /1 ohm to 10M/],
    [{ kind: 'resistor', ohms: 4990 }, /two digits/],
    [{ kind: 'resistor', ohms: 470, quantity: 0 }, /how many/],
    [{ kind: 'led', color: 'toString' }, /color/],
    [{ ...sensor, legs: ['VCC'] }, /2 to 40/],
    [{ ...sensor, rows: 2 }, /even/],
    [{ ...sensor, name: ' ' }, /name/],
    [{ kind: 'motor' }, /kind of part/],
  ])('is refused with a reason: %j', (raw, reason) => {
    expect(checkOwnPart({ quantity: 1, ...raw })).toMatch(reason);
  });
  it('fits on the board, a chip across the groove', () => {
    const chip = ownPartDef(examples[5]!);
    const holes = ['e10', 'e11', 'e12', 'e13', 'f13', 'f12', 'f11', 'f10'];
    expect(placementProblem([], partDef, chip, holes, 0)).toBeNull();
  });
});

describe('a circuit with parts from the form', () => {
  const own = examples[0]!;
  const def = ownPartDef(own);
  const find = (id: string) => (id === def.id ? def : partDef(id));
  const circuit: Circuit = {
    id: 'x',
    name: 'Mine',
    items: [{ id: 'r', part: def.id, holes: ['c17', 'c23'], rot: 0, props: {} }],
  };

  it('opens on a computer that doesn’t have the part', () => {
    const result = fromJson(toJson(circuit, find), partDef);
    expect(result.skipped).toEqual([]);
    expect(result.circuit.items).toEqual(circuit.items);
    expect(result.ownParts).toEqual([own]);
  });
  it('leaves a damaged part out', () => {
    const text = toJson(circuit, find).replace('"ohms": 4700', '"ohms": -1');
    const result = fromJson(text, partDef);
    expect(result.circuit.items).toEqual([]);
    expect(result.skipped).toHaveLength(1);
  });
  it('keeps the part when the circuit is renamed after the part was deleted', () => {
    const data = new Map<string, string>();
    const store = {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => void data.set(key, value),
      removeItem: (key: string) => void data.delete(key),
    };
    new Library(store, find).save(circuit);
    const library = new Library(store, partDef);
    library.rename('x', 'New name');
    expect(library.list()[0]!.name).toBe('New name');
    const loaded = library.load('x')!;
    expect(loaded.circuit).toEqual({ ...circuit, name: 'New name' });
    expect(loaded.ownParts).toEqual([own]);
  });
  it('warns when a capacitor gets more than the voltage printed on it', () => {
    const warningsAt = (volts: number) => {
      const cap = ownPartDef({ kind: 'electrolytic', quantity: 1, microfarads: 100, volts });
      const items = [
        ...EXAMPLES[0]!.items.slice(0, 2),
        { id: 'c', part: cap.id, holes: ['F+20', 'F-20'], rot: 0, props: {} },
      ];
      return simulate(items, id => (id === cap.id ? cap : partDef(id))).warnings;
    };
    expect(warningsAt(3).map(({ title }) => title)).toEqual([
      'Too much voltage for this capacitor',
    ]);
    expect(warningsAt(5)).toEqual([]);
  });
  it('gives no reading for a part it doesn’t simulate', () => {
    const other = ownPartDef(sensor);
    const items = [{ id: 's', part: other.id, holes: ['a1', 'a2', 'a3'], rot: 0, props: {} }];
    const sim = simulate(items, () => other);
    expect(sim.ok).toBe(true);
    expect(sim.readings.has('s')).toBe(false);
  });
});

describe('the tray', () => {
  it('keeps added parts until they are deleted, also after closing the app', () => {
    const data = new Map<string, string>();
    const store = {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => void data.set(key, value),
      removeItem: (key: string) => void data.delete(key),
    };
    const own = examples[1]!;
    const { id } = ownPartDef(own);
    new Library(store, partDef).addOwnPart(own);
    new Library(store, partDef).addOwnPart(own);
    const library = new Library(store, partDef);
    expect(library.ownParts).toEqual([own]);

    addToTray(own);
    addToTray(own);
    expect(PARTS.filter(def => def.id === id)).toHaveLength(1);
    takeFromTray(id);
    expect(PARTS.some(def => def.id === id)).toBe(false);
    // Undo can still bring one back to the board.
    expect(partDef(id)).toBeDefined();
    library.removeOwnPart(id);
    expect(library.ownParts).toEqual([]);
  });
});
