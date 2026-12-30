import { describe, expect, it } from 'vitest';
import type { Item } from '../src/board/circuit';
import { hole, stripOf } from '../src/board/holes';
import { Editor } from '../src/board/history';
import {
  defaultOffsets,
  findPlacement,
  placementProblem,
  rotateItem,
} from '../src/board/placement';
import { partDef } from '../src/parts';

const item = (part: string, holes: string[], id = holes.join(), rot = 0): Item => ({
  id,
  part,
  holes,
  rot,
  props: {},
});
const problem = (items: Item[], part: string, holes: string[], rot = 0) =>
  placementProblem(items, partDef, partDef(part)!, holes, rot);
const button = item('push-button', ['e15', 'f15', 'e17', 'f17']);

describe('placing parts', () => {
  it('allows free holes and refuses taken ones', () => {
    expect(problem([], 'led-red', ['a1', 'a2'])).toBeNull();
    expect(problem([item('led-red', ['a1', 'a2'])], 'jumper-wires', ['a2', 'c9'])).toMatch(
      /already a leg in a2/,
    );
  });
  it('refuses missing holes, shared holes and legs that cannot reach', () => {
    expect(problem([], 'led-red', ['a1', 'nope'])).toMatch(/need a hole/);
    expect(problem([], 'jumper-wires', ['a1', 'a1'])).toMatch(/share one hole/);
    expect(problem([], 'resistor-220', ['a1', 'a2'])).toMatch(/too close/);
    expect(problem([], 'resistor-220', ['a1', 'a40'])).toMatch(/reach/);
  });
  it('snaps the button across the groove', () => {
    const def = partDef('push-button')!;
    const placement = findPlacement([], partDef, def, defaultOffsets(def), 0, { x: -17.3, z: 3 });
    expect(placement.holes).toEqual(['e15', 'f15', 'e17', 'f17']);
  });
  it('does not let two buttons bump into each other', () => {
    expect(problem([button], 'push-button', ['e16', 'f16', 'e18', 'f18'])).toMatch(/bump/);
    expect(problem([button], 'push-button', ['e18', 'f18', 'e20', 'f20'])).toBeNull();
  });
  it('says why when a part is dropped off the board', () => {
    const def = partDef('push-button')!;
    const placement = findPlacement([], partDef, def, defaultOffsets(def), 0, { x: 60, z: 40 });
    expect(placement.holes).toBeNull();
    expect(placement.problem).toMatch(/hole under it/);
  });
});

describe('turning parts', () => {
  it('keeps a turned button on real holes with the same leg spacing', () => {
    let other = button;
    for (let i = 0; i < 4; i++) {
      const r = rotateItem([other], partDef, other)!;
      expect(r).not.toBeNull();
      const [a1, , , b2] = r.holes.map(h => hole(h)!);
      expect(Math.hypot(a1!.x - b2!.x, a1!.z - b2!.z)).toBeCloseTo(Math.hypot(2, 3));
      expect(problem([], 'push-button', r.holes, r.rot)).toBeNull();
      other = r;
    }
  });
  it('swaps an LED’s legs after two quarter turns', () => {
    const led = item('led-red', ['c10', 'c11']);
    const once = rotateItem([led], partDef, led)!;
    const twice = rotateItem([once], partDef, once)!;
    expect(stripOf(once.holes[0]!)).toBe(stripOf(once.holes[1]!));
    expect(hole(twice.holes[0]!)!.x - hole(twice.holes[1]!)!.x).toBe(1);
  });
});

describe('undo and redo', () => {
  it('takes back a whole slider drag at once', () => {
    const part = { id: 'p', part: 'thermistor', holes: ['c15', 'c17'], rot: 0 };
    const at = (celsius: number) => ({ ...part, props: { celsius } });
    const editor = new Editor({ id: 'x', name: 'n', items: [at(25)] });
    editor.replace(at(30));
    editor.adjust(at(35));
    editor.adjust(at(40));
    expect(editor.items).toEqual([at(40)]);
    editor.undo();
    expect(editor.items).toEqual([at(25)]);
    editor.redo();
    expect(editor.items).toEqual([at(40)]);
  });
  it('steps back and forward, and forgets redo after a new change', () => {
    const e = new Editor({ id: 'x', name: 'n', items: [] });
    e.add(button);
    e.add(item('led-red', ['a1', 'a2']));
    e.remove(button.id);
    expect(e.circuit.items).toHaveLength(1);
    e.undo();
    expect(e.circuit.items).toHaveLength(2);
    e.undo();
    e.undo();
    e.undo();
    expect(e.circuit.items).toHaveLength(0);
    expect(e.canUndo).toBe(false);
    e.redo();
    expect(e.circuit.items).toEqual([button]);
    e.add(item('led-red', ['a5', 'a6']));
    expect(e.canRedo).toBe(false);
  });
});
