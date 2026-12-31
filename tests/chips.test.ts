import { describe, expect, it } from 'vitest';
import type { Item } from '../src/board/circuit';
import { EXAMPLES, MODULE_HOLES } from '../src/board/examples';
import { partDef } from '../src/parts';
import { simulate, type Simulation } from '../src/sim/simulate';
import { solve, type Element } from '../src/sim/solver';
import { Timeline } from '../src/sim/timeline';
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
const without = (items: Item[], ...ids: string[]) => items.filter(({ id }) => !ids.includes(id));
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

describe('the 74HC595', () => {
  const items = exampleItems('8 lights, 3 buttons');
  const LEDS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'].map(letter => `led-${letter}`);
  const lit = (sim: Simulation) =>
    LEDS.map(id => (sim.readings.get(id)!.light! > 0 ? 1 : 0)).join('');

  /** Presses and lets go of buttons, like a person would. */
  function bench(list = items) {
    const timeline = new Timeline(partDef);
    const look = (...pressed: string[]) => timeline.next(list, { pressed: new Set(pressed) });
    let sim = look();
    const send = (bits: string) => {
      for (const bit of bits) {
        const data = bit === '1' ? ['data'] : [];
        look(...data);
        look(...data, 'shift');
        sim = look(...data);
      }
      sim = look();
      return sim;
    };
    const show = () => {
      look('show');
      return look();
    };
    return { timeline, look, send, show };
  }

  it('starts dark and without warnings', () => {
    const sim = bench().look();
    expect(lit(sim)).toBe('00000000');
    expect(titles(sim)).toEqual([]);
  });
  it('takes bits in one by one, and shows them only when told to', () => {
    const { send, show } = bench();
    expect(lit(send('1'))).toBe('00000000');
    expect(lit(show())).toBe('10000000');
    // The newest bit is on QA. The older ones moved along.
    send('01');
    expect(lit(show())).toBe('10100000');
  });
  it('can light all 8 without a warning', () => {
    const { send, show } = bench();
    send('11111111');
    const sim = show();
    expect(lit(sim)).toBe('11111111');
    expect(titles(sim)).toEqual([]);
  });
  it('forgets the bits when its power is gone', () => {
    const { timeline, send, show } = bench();
    send('11');
    expect(lit(show())).toBe('11000000');
    timeline.next(without(items, 'battery'), {});
    expect(lit(timeline.next(items, {}))).toBe('00000000');
  });
  it('clears the waiting bits with SRCLR, and switches the outputs off with OE', () => {
    const { timeline, send, show } = bench();
    send('1');
    show();
    const off = swap(items, 'enable-wire', { holes: ['j33', 'B+27'] });
    expect(lit(timeline.next(off, {}))).toBe('00000000');
    expect(lit(timeline.next(items, {}))).toBe('10000000');
    timeline.next(swap(items, 'clear-wire', { holes: ['j36', 'B-31'] }), {});
    timeline.next(items, {});
    expect(lit(show())).toBe('00000000');
  });
  it('says which legs are not connected', () => {
    const { warnings } = bench(without(items, 'enable-wire', 'data-down')).look();
    expect(warnings.map(({ title }) => title)).toEqual(['Legs of the 74HC595 hang loose']);
    expect(warnings[0]!.text).toMatch(/13 \(OE\) and 14 \(SER\)/);
  });
  it('says when it has no power', () => {
    expect(titles(bench(without(items, 'power-wire')).look())).toContain(
      'The 74HC595 has no power',
    );
  });
  it('warns about too much current in total', () => {
    const bright = items.map(item =>
      item.part === 'resistor-1000' ? { ...item, part: 'resistor-220' } : item,
    );
    const { send, show } = bench(bright);
    send('11111111');
    expect(titles(show())).toContain('Too much current for the whole 74HC595');
  });
  it('explains an LED between + and an output that shows a 1', () => {
    const led = items.find(({ id }) => id === 'led-A')!;
    const resistor = items.find(({ id }) => id === 'resistor-A')!;
    const fromPlus = swap(swap(items, 'led-A', { holes: [...led.holes].reverse() }), 'resistor-A', {
      holes: resistor.holes.map(hole => hole.replace('F-', 'F+')),
    });
    const { look, send, show } = bench(fromPlus);
    expect(look().readings.get('led-A')!.light).toBeGreaterThan(0);
    send('1');
    expect(whyDark(fromPlus, partDef, 'led-A', show(), {})).toMatch(/Send it a 0/);
  });
  it('explains an LED with a button between it and an output that shows a 1', () => {
    const { holes } = items.find(({ id }) => id === 'signal-A')!;
    const list = [
      ...without(items, 'signal-A'),
      I('extra', 'push-button', ['e59', 'f59', 'e61', 'f61']),
      wire('to-button', holes[0]!, 'j59'),
      wire('from-button', 'a61', holes[1]!),
    ];
    const { send, show } = bench(list);
    send('1');
    expect(whyDark(list, partDef, 'led-A', show(), {})).toMatch(/Press the button/);
  });
  it('explains an LED when all outputs are switched off', () => {
    const off = swap(items, 'enable-wire', { holes: ['j33', 'B+27'] });
    expect(whyDark(off, partDef, 'led-A', bench(off).look(), {})).toMatch(/OE \(leg 13\) is at \+/);
  });
  it('explains an LED that the chip keeps off', () => {
    const sim = bench().look();
    expect(whyDark(items, partDef, 'led-A', sim, {})).toMatch(/Send it a 1/);
  });
});
