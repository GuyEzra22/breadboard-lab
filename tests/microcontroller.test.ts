import { describe, expect, it } from 'vitest';
import type { Item } from '../src/board/circuit';
import { EXAMPLES, MODULE_HOLES } from '../src/board/examples';
import { partDef } from '../src/parts';
import type { PinStates } from '../src/sim/model';
import { simulate, type Simulation } from '../src/sim/simulate';
import { Timeline } from '../src/sim/timeline';
import { whyDark } from '../src/sim/why-dark';

const { items } = EXAMPLES.find(example => example.name === 'Blink with code')!;
const I = (id: string, part: string, holes: string[], props: Item['props'] = {}): Item => ({
  id,
  part,
  holes,
  rot: 0,
  props: { ...partDef(part)!.props, ...props },
});
const wire = (id: string, from: string, to: string) => I(id, 'jumper-wires', [from, to]);
const xiao = items[0]!;
const unplugged = items.map(item => (item === xiao ? { ...xiao, props: { usb: false } } : item));

const conditions = (pins: PinStates) => ({ pins: new Map([['xiao', pins]]) });
const run = (list: Item[], pins: PinStates = {}) => simulate(list, partDef, conditions(pins));
const titles = (sim: Simulation) => sim.warnings.map(({ title }) => title);

describe('the XIAO', () => {
  it('gives 5V and 3.3V only while USB is plugged in', () => {
    const on = run([xiao]);
    expect(on.volts('g10')).toBeCloseTo(5, 1);
    expect(on.volts('g12')).toBeCloseTo(3.3, 1);
    expect(on.readings.get('xiao')!.isPowered).toBe(true);
    const off = run(unplugged);
    expect(off.readings.get('xiao')!.isPowered).toBe(false);
  });
  it('lights an LED when the code sets its pin to HIGH', () => {
    const on = run(items, { D0: 'high' });
    expect(on.readings.get('led')!.amps * 1000).toBeGreaterThan(4);
    expect(on.readings.get('led')!.amps * 1000).toBeLessThan(7);
    expect(titles(on)).toEqual([]);
    expect(run(items, { D0: 'low' }).readings.get('led')!.light).toBe(0);
    expect(run(items).readings.get('led')!.light).toBe(0);
  });
  it('warns about a pin joined straight to GND', () => {
    const list = [xiao, wire('short', 'a10', 'j11')];
    expect(titles(run(list, { D0: 'high' }))).toContain('Too much current through D0');
    expect(titles(run(list, { D0: 'low' }))).toEqual([]);
  });
  it('gives a problem time to go away, because code switches one pin after the other', () => {
    const list = [xiao, wire('w', 'a10', 'a11')];
    const timeline = new Timeline(partDef);
    const next = (pins: PinStates, seconds: number) =>
      titles(timeline.next(list, conditions(pins), seconds));
    next({ D0: 'low', D1: 'low' }, 0.1);
    expect(next({ D0: 'high', D1: 'low' }, 1e-6)).toEqual([]);
    expect(next({ D0: 'high', D1: 'high' }, 0.1)).toEqual([]);
    expect(next({ D0: 'high', D1: 'low' }, 0.3)).toContain('Too much current through D0');
  });
  it('holds a pin at HIGH or LOW only weakly with its own pull resistor', () => {
    const list = [xiao, I('r', 'resistor-10000', ['b10', 'b20'])];
    const volts = (items: Item[], state: 'pullup' | 'pulldown') =>
      run(items, { D0: state }).volts('a10');
    expect(volts(list, 'pullup')).toBeCloseTo(3.3, 1);
    expect(volts(list, 'pulldown')).toBeCloseTo(0, 1);
    expect(volts([...list, wire('w', 'a20', 'j11')], 'pullup')).toBeCloseTo(0.6, 1);
  });
  it('warns about 5V on a pin, and about a short circuit', () => {
    expect(titles(run([xiao, wire('w', 'a10', 'j10')]))).toContain('Too much voltage on D0');
    expect(titles(run([xiao, wire('w', 'j10', 'j11')]))).toContain('Short circuit');
    expect(titles(run([xiao, wire('w', 'j11', 'j12')]))).toContain('Short circuit');
  });
  it('warns when it and the power module push into the same metal', () => {
    const list = [
      xiao,
      I('module', 'power-module', MODULE_HOLES, { on: true }),
      I('battery', 'battery-9v', ['@module.in+', '@module.in-']),
      wire('w', 'j10', 'B+20'),
    ];
    expect(titles(run(list))).toContain('Two power sources are joined');
  });
  it('says why an LED is dark', () => {
    const why = (list: Item[], pins: PinStates) =>
      whyDark(list, partDef, 'led', run(list, pins), conditions(pins));
    expect(why(items, { D0: 'low' })).toMatch(/D0 at LOW now/);
    expect(why(items, {})).toMatch(/pinMode\(D0, OUTPUT\)/);
    expect(why(unplugged, {})).toMatch(/Plug in its USB cable/);
    const cut = items.filter(({ id }) => id !== 'black');
    expect(why(cut, { D0: 'high' })).toMatch(/complete path/);
    // The module next to it isn't the reason, unless it's what feeds the LED.
    const module = I('module', 'power-module', MODULE_HOLES, { on: false });
    const battery = I('battery', 'battery-9v', ['@module.in+', '@module.in-']);
    expect(why([...cut, module, battery], { D0: 'high' })).toMatch(/complete path/);
    const own = [
      xiao,
      I('resistor', 'resistor-220', ['B+20', 'a20']),
      I('led', 'led-red', ['b20', 'b21'], { volts: 2 }),
      wire('minus', 'a21', 'B-21'),
      module,
    ];
    expect(why([...own, battery], {})).toMatch(/switched off/);
    expect(why(own, {})).toMatch(/nothing plugged in/);
  });
});
