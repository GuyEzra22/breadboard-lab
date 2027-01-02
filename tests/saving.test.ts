import { beforeEach, describe, expect, it } from 'vitest';
import type { Circuit } from '../src/board/circuit';
import { MODULE_HOLES } from '../src/board/examples';
import { fromJson, toJson } from '../src/board/file';
import { Library, type KeyValue } from '../src/board/library';
import { partDef } from '../src/parts';
import { place } from './helpers';

const circuit: Circuit = {
  id: 'one',
  name: 'Lamp',
  items: [
    { id: 'w', part: 'jumper-wires', holes: ['F+5', 'a15'], rot: 0, props: { color: '#2456c8' } },
    { id: 'b', part: 'push-button', holes: ['e15', 'f15', 'e17', 'f17'], rot: 0, props: {} },
    { id: 'r', part: 'resistor-220', holes: ['c17', 'c23'], rot: 0, props: {} },
  ],
};
const file = (over: object) =>
  JSON.stringify({ format: 'breadboard-lab', version: 1, name: 'x', items: [], ...over });

describe('circuit files', () => {
  it('come back the same', () => {
    const r = fromJson(toJson(circuit, partDef), partDef);
    expect(r.circuit.items).toEqual(circuit.items);
    expect(r.circuit.name).toBe('Lamp');
    expect(r.skipped).toEqual([]);
  });
  it('keep the code of a board, but not that of a board that was taken away', () => {
    const board = {
      id: 'xiao',
      part: 'xiao-esp32s3',
      holes: [...'0123456'].flatMap(i => `c3${i}`).concat([...'0123456'].map(i => `g3${i}`)),
      rot: 0,
      props: { usb: true },
    };
    const files = { 'sketch.ino': 'void setup() {}\nvoid loop() {}\n' };
    const code = { xiao: { files, uploaded: files }, gone: { files } };
    const text = toJson({ ...circuit, items: [...circuit.items, board], code }, partDef);
    const back = fromJson(text, partDef);
    expect(back.skipped).toEqual([]);
    expect(back.circuit.code).toEqual({ xiao: { files, uploaded: files } });
  });
  it('drop damaged code', () => {
    const code = { w: { files: { 'sketch.ino': 'x' } }, b: 5 };
    const text = file({ items: circuit.items, code });
    expect(fromJson(text, partDef).circuit.code).toBeUndefined();
  });
  it('refuse things that are not circuits, in plain words', () => {
    expect(() => fromJson('{oops', partDef)).toThrow(/not readable/);
    expect(() => fromJson('[]', partDef)).toThrow(/not a Breadboard Lab/);
    expect(() => fromJson('null', partDef)).toThrow(/not a Breadboard Lab/);
    expect(() => fromJson(file({ version: 99 }), partDef)).toThrow(/newer version/);
  });
  it('keep a wire whose pin belongs to a part that comes later in the file', () => {
    const items = [
      {
        id: 'wire',
        part: 'dupont-wires',
        holes: ['c10', '@header.1'],
        rot: 0,
        props: { color: '#2456c8' },
      },
      {
        id: 'header',
        part: 'pin-header-4',
        holes: ['c40', 'c41', 'c42', 'c43'],
        rot: 0,
        props: {},
      },
    ];
    const result = fromJson(file({ items }), partDef);
    expect(result.skipped).toEqual([]);
    expect(result.circuit.items.map(item => item.id)).toEqual(['wire', 'header']);
  });
  it('give a part its normal settings back when the saved ones make no sense', () => {
    const items = [
      place('sensor', 'thermistor', ['c15', 'c17'], { celsius: 9999 }),
      place('module', 'power-module', MODULE_HOLES, { on: true, front: '240' }),
    ];
    const { circuit } = fromJson(toJson({ id: 'x', name: 'n', items }, partDef), partDef);
    expect(circuit.items.map(({ props }) => props)).toEqual([
      { celsius: 25 },
      { on: true, front: '5', back: '5' },
    ]);
  });
  it('leave out bad parts and say so', () => {
    const r = fromJson(
      file({
        items: [
          circuit.items[0],
          null,
          { part: 'warp-drive', holes: ['a1'] },
          { part: 'led-red', holes: ['a15', 'a16'] },
          { part: 'led-red', holes: ['zz', 'a16'] },
        ],
      }),
      partDef,
    );
    expect(r.circuit.items).toHaveLength(1);
    expect(r.skipped).toHaveLength(4);
  });
});

describe('the library', () => {
  let lib: Library;
  let data: Map<string, string>;
  beforeEach(() => {
    data = new Map();
    const store: KeyValue = {
      getItem: k => data.get(k) ?? null,
      setItem: (k, v) => void data.set(k, v),
      removeItem: k => void data.delete(k),
    };
    lib = new Library(store, partDef);
  });
  it('reopens the last circuit', () => {
    lib.save(circuit);
    expect(lib.loadLast().circuit).toEqual(circuit);
  });
  it('duplicates, renames and deletes without touching the original', () => {
    lib.save(circuit);
    const copy = lib.duplicate(circuit);
    lib.save(copy);
    lib.save({ ...copy, name: 'Other' });
    expect(
      lib
        .list()
        .map(entry => entry.name)
        .sort(),
    ).toEqual(['Lamp', 'Other']);
    lib.remove(copy.id);
    expect(lib.load(copy.id)).toBeNull();
    expect(lib.load('one')?.circuit).toEqual(circuit);
  });
  it('starts fresh when the saved data is damaged', () => {
    data.set('bbl:index', '{{{');
    data.set('bbl:current', '"x"');
    data.set('bbl:circuit:x', 'junk');
    expect(lib.loadLast().circuit.items).toEqual([]);
  });
  it('remembers changed quantities', () => {
    expect(lib.quantity('led-red', 10)).toBe(10);
    lib.setQuantity('led-red', 3);
    expect(lib.quantity('led-red', 10)).toBe(3);
  });
});
