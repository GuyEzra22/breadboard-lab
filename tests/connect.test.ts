import { describe, expect, it } from 'vitest';
import type { Item } from '../src/board/circuit';
import { nets, stripName, trace } from '../src/board/connect';
import { FIRST_LIGHT, stepState } from '../src/board/guide';
import { partDef } from '../src/parts';
import { simulate } from '../src/sim/simulate';

const item = (part: string, holes: string[]): Item => ({
  id: part + holes,
  part,
  holes,
  rot: 0,
  props: {},
});
const STEPS = FIRST_LIGHT.slice(0, 5); // the ones that place parts in holes, before the power goes on
const built = STEPS.map(step => item(step.part!, step.holes!));
const strips = (items: Item[], from: string, split = false) =>
  trace(items, partDef, from, split).strips.sort();

describe('what is joined to what', () => {
  it('a lone hole reaches only its own group', () => {
    expect([...trace([], partDef, 'c9').holes.keys()].sort()).toEqual([
      'a9',
      'b9',
      'c9',
      'd9',
      'e9',
    ]);
  });
  it('goes through wires and the button’s own pairs, but not through the button, resistor or LED', () => {
    expect(strips(built, 'F+3')).toEqual(['F+', 'a-e:15', 'f-j:15']);
    expect(strips(built, 'a17')).toEqual(['a-e:17', 'f-j:17']);
    expect(strips(built, 'e23')).toEqual(['a-e:23']);
    expect(strips(built, 'F-50')).toEqual(['F-', 'a-e:24']);
  });
  it('is the same from either end, and survives loops', () => {
    const loop = [
      item('jumper-wires', ['a1', 'a2']),
      item('jumper-wires', ['b2', 'b3']),
      item('jumper-wires', ['c3', 'c1']),
    ];
    expect(strips(loop, 'e1')).toEqual(strips(loop, 'e3'));
    expect(strips(loop, 'e1')).toHaveLength(3);
  });
  it('respects split rails', () => {
    expect(strips(built, 'F+50', true)).toEqual(['F+:right']);
    expect(strips(built, 'F+3', true)).toContain('a-e:15');
  });
  it('spreads outward: distance grows along the path', () => {
    const { holes } = trace(built, partDef, 'F+10');
    expect(holes.get('F+10')).toBe(0);
    expect(holes.get('e15')!).toBeGreaterThan(holes.get('a15')!);
  });
  it('groups used strips into separate pieces of metal', () => {
    const all = nets(built, partDef);
    expect(all).toHaveLength(4);
    expect(new Set(all.flat()).size).toBe(all.flat().length);
  });
  it('names strips in plain words', () => {
    expect(stripName('a-e:15')).toBe('column 15, a to e');
    expect(stripName('F+')).toBe('front + rail');
    expect(stripName('B-:left')).toBe('back − rail (left half)');
  });
});

describe('the first-build guide', () => {
  it('uses only parts you can place, in spots that fit together', () => {
    for (const step of FIRST_LIGHT)
      if (step.part) expect(partDef(step.part)).toMatchObject({ pins: expect.anything() });
    const holes = FIRST_LIGHT.flatMap(step => step.holes ?? []);
    expect(new Set(holes).size).toBe(holes.length);
    for (const step of STEPS) expect(stepState(step, built)).toBe('done');
  });
  it('really lights the LED when every step is done', () => {
    const all = [
      ...built,
      {
        ...item('power-module', FIRST_LIGHT[5]!.holes!),
        id: 'm',
        props: { on: true, front: '5', back: '5' },
      },
      item('battery-9v', ['@m.in+', '@m.in-']),
    ];
    for (const step of FIRST_LIGHT.slice(5, 8)) expect(stepState(step, all)).toBe('done');
    const lit = (pressed: string[]) =>
      [...simulate(all, partDef, { pressed: new Set(pressed) }).readings].some(
        ([id, r]) => id.startsWith('led') && !!r.light,
      );
    expect(lit([])).toBe(false);
    expect(lit([built[0]!.id])).toBe(true);
  });
  it('accepts any hole on the right metal, and either way round when it does not matter', () => {
    expect(stepState(FIRST_LIGHT[1]!, [item('resistor-220', ['d23', 'd17'])])).toBe('done');
    expect(stepState(FIRST_LIGHT[1]!, [item('resistor-220', ['d23', 'd18'])])).toBe('todo');
    expect(stepState(FIRST_LIGHT[1]!, [item('resistor-330', ['c17', 'c23'])])).toBe('todo');
  });
  it('notices a backwards LED', () => {
    expect(stepState(FIRST_LIGHT[2]!, [item('led-red', ['b24', 'b23'])])).toBe('backwards');
  });
});
