import { describe, expect, it } from 'vitest';
import type { Item } from '../src/board/circuit';
import { EXAMPLES, MODULE_HOLES } from '../src/board/examples';
import { partDef } from '../src/parts';
import { simulate, type Simulation } from '../src/sim/simulate';
import { solve, type Element } from '../src/sim/solver';
import { whyDark } from '../src/sim/why-dark';

const I = (id: string, part: string, holes: string[], props: Item['props'] = {}): Item => ({
  id,
  part,
  holes,
  rot: 0,
  props: { ...partDef(part)!.props, ...props },
});
const wire = (id: string, from: string, to: string) => I(id, 'jumper-wires', [from, to]);
const power = [
  I('module', 'power-module', MODULE_HOLES, { on: true }),
  I('battery', 'battery-9v', ['@module.in+', '@module.in-']),
];
const exampleItems = (name: string) => EXAMPLES.find(example => example.name === name)!.items;
const swap = (items: Item[], id: string, changes: Partial<Item>) =>
  items.map(item => (item.id === id ? { ...item, ...changes } : item));
const titles = (sim: Simulation) => sim.warnings.map(({ title }) => title);
const mA = (sim: Simulation, id: string) => sim.readings.get(id)!.amps * 1000;

describe('the 4N35', () => {
  const items = exampleItems('Switch with light');
  const run = (list: Item[], ...pressed: string[]) =>
    simulate(list, partDef, { pressed: new Set(pressed) });

  it('switches the LED on its other side', () => {
    expect(run(items).readings.get('led')!.light).toBe(0);
    const on = run(items, 'button');
    expect(on.readings.get('led')!.light).toBeGreaterThan(0.8);
    expect(titles(on)).toEqual([]);
  });
  it('lets as much through as goes into its light, at 10 mA', () => {
    const list = [
      ...power,
      wire('in', 'F+8', 'a12'),
      I('limit', 'resistor-330', ['c12', 'c20']),
      I('chip', 'optocoupler-4n35', ['e20', 'e21', 'e22', 'f22', 'f21', 'f20']),
      wire('out', 'a21', 'F-20'),
      wire('collector', 'B+20', 'j21'),
      wire('emitter', 'j22', 'B-22'),
    ];
    const sim = run(list);
    expect(mA(sim, 'limit')).toBeCloseTo(11.4, 0);
    expect(mA(sim, 'collector')).toBeCloseTo(mA(sim, 'limit'), 1);
  });
  it('works between two circuits that do not touch', () => {
    const twoCircuits: Element[] = [
      { id: 'left', kind: 'battery', plus: 'p1', minus: 'm1', volts: 5, ohms: 0.1 },
      { id: 'limit', kind: 'resistor', a: 'p1', b: 'anode', ohms: 380 },
      { id: 'lamp', kind: 'diode', a: 'anode', b: 'm1', volts: 1.2, amps: 0.01, series: 3 },
      { id: 'right', kind: 'battery', plus: 'p2', minus: 'm2', volts: 9, ohms: 0.1 },
      { id: 'light', kind: 'light', a: 'p2', b: 'out', lamp: 'lamp', share: 0.5 },
      { id: 'load', kind: 'resistor', a: 'out', b: 'm2', ohms: 100 },
    ];
    const { ok, amps, volts } = solve(twoCircuits, end => end);
    expect(ok).toBe(true);
    expect(amps.get('lamp')).toBeCloseTo(0.01, 4);
    expect(amps.get('load')).toBeCloseTo(0.005, 4);
    expect([volts.get('m1'), volts.get('m2')]).toEqual([0, 0]);
    // Without power on the lamp's side, it is dark.
    const dark = solve(twoCircuits.slice(1), end => end);
    expect(dark.amps.get('load')).toBeCloseTo(0, 9);
  });
  it('warns when its light is backwards, or gets too much', () => {
    const turned = swap(swap(items, 'limit', { holes: ['c12', 'c21'] }), 'light-minus', {
      holes: ['a20', 'F-20'],
    });
    expect(titles(run(turned, 'button'))).toContain('The light side of the 4N35 is backwards');
    const bare = swap(items, 'limit', { part: 'jumper-wires' });
    expect(titles(run(bare, 'button'))).toContain('Too much current for the light in the 4N35');
  });
  it('has no current in its empty leg 6', () => {
    const flows = run(items, 'button').flows.filter(flow => 'item' in flow && flow.item === 'chip');
    expect(flows.map(flow => 'item' in flow && flow.from).sort()).toEqual(['A', 'C']);
  });
  it('tells a dark LED apart from a broken path', () => {
    const conditions = { pressed: new Set<string>() };
    expect(whyDark(items, partDef, 'led', run(items), conditions)).toMatch(/Press the button/);
  });
});
