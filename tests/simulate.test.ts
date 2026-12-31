import { describe, expect, it } from 'vitest';
import { countLeft, without, type Item } from '../src/board/circuit';
import { trace } from '../src/board/connect';
import { EXAMPLES, MODULE_HOLES } from '../src/board/examples';
import { fromJson, toJson } from '../src/board/file';
import { turned } from '../src/board/geometry';
import {
  defaultOffsets,
  findPlacement,
  findSocket,
  placementProblem,
} from '../src/board/placement';
import { partDef } from '../src/parts';
import { simulate } from '../src/sim/simulate';
import { diodeCurrent } from '../src/sim/solver';
import { whyDark } from '../src/sim/why-dark';

const example = EXAMPLES[0]!.items;
const held = { pressed: new Set(['button']) };
const I = (id: string, part: string, holes: string[], props: Item['props'] = {}): Item => ({
  id,
  part,
  holes,
  rot: 0,
  props: { ...partDef(part)!.props, ...props },
});
const module = (props = {}) => I('module', 'power-module', MODULE_HOLES, { on: true, ...props });
const battery = I('battery', 'battery-9v', ['@module.in+', '@module.in-']);
const run = (items: Item[], c = {}) => simulate(items, partDef, c);
const mA = (items: Item[], id: string, c = {}) => run(items, c).readings.get(id)!.amps * 1000;
const titles = (items: Item[], c = {}) => run(items, c).warnings.map(warning => warning.title);
const change = (id: string, props: Item['props']) =>
  example.map(i => (i.id === id ? { ...i, props: { ...i.props, ...props } } : i));

describe('the reference circuit: 5V, button, 220 ohm, red LED', () => {
  it('gives about 13.6 mA while the button is held, and nothing when it is not', () => {
    expect(mA(example, 'led', held)).toBeCloseTo(13.6, 0);
    expect(Math.abs(mA(example, 'led', held) - 13.6)).toBeLessThan(0.1);
    expect(mA(example, 'led')).toBeLessThan(0.001);
    expect(run(example, held).readings.get('led')!.light).toBeCloseTo(1, 1);
    expect(run(example).readings.get('led')!.light).toBe(0);
  });
  it('has the same current all the way around, and the right voltages', () => {
    const s = run(example, held);
    for (const id of ['red', 'resistor', 'black', 'button'])
      expect(Math.abs(s.readings.get(id)!.amps) * 1000, id).toBeCloseTo(
        mA(example, 'led', held),
        3,
      );
    expect(s.volts('F+40')).toBeCloseTo(5, 1);
    expect(s.volts('e23')! - s.volts('e24')!).toBeCloseTo(2, 1);
    expect(s.volts('F-3')).toBeCloseTo(0, 2);
    expect(s.volts('a50')).toBeNull();
  });
  it('has no warnings', () => expect(titles(example, held)).toEqual([]));
  it('shows current along the strips too, in the right direction', () => {
    const strip = run(example, held).flows.filter(f => 'strip' in f);
    expect(strip).toContainEqual(expect.objectContaining({ strip: ['c23', 'd23'] }));
    const rail = strip.find(f => 'strip' in f && f.strip[1] === 'F+11')!;
    expect(rail.amps * 1000).toBeCloseTo(mA(example, 'led', held), 2);
  });
  it('dims at 3.3V and with a bigger resistor', () => {
    expect(mA(change('module', { front: '3.3' }), 'led', held)).toBeCloseTo(
      ((3.3 - 1.94) / 220) * 1000,
      0,
    );
    const tenK = example.map(i => (i.id === 'resistor' ? { ...i, part: 'resistor-10000' } : i));
    expect(mA(tenK, 'led', held)).toBeGreaterThan(0.29);
    expect(mA(tenK, 'led', held)).toBeLessThan(0.34);
  });
});

describe('why an LED is dark', () => {
  const why = (items: Item[], c = {}) => whyDark(items, partDef, 'led', run(items, c), c);
  it('gives the real reason', () => {
    expect(why(example.slice(2))).toMatch(/no power on the board/);
    expect(why(example.filter(i => i.id !== 'battery'))).toMatch(/nothing plugged in/);
    expect(why(change('module', { on: false }))).toMatch(/switched off/);
    expect(why(example)).toMatch(/Press the button/);
    expect(why(example.filter(i => i.id !== 'black'))).toMatch(/complete path/);
  });
});

describe('warnings', () => {
  const power = [module(), battery];
  it('short circuit, and it points at the wire', () => {
    const s = run([...power, I('bad', 'jumper-wires', ['F+20', 'F-20'])]);
    expect(s.ok).toBe(true);
    expect(s.warnings[0]).toMatchObject({
      title: 'Short circuit',
      level: 'danger',
      items: ['bad'],
    });
  });
  it('LED without a resistor, once, even before the button is pressed', () => {
    const bare = [
      ...power,
      I('w', 'jumper-wires', ['F+11', 'a15']),
      I('button', 'push-button', ['e15', 'f15', 'e17', 'f17']),
      I('led', 'led-red', ['a17', 'a18']),
      I('g', 'jumper-wires', ['b18', 'F-19']),
    ];
    expect(titles(bare)).toEqual(['LED without a resistor']);
    expect(titles(bare, held).filter(t => /LED/.test(t))).toEqual(['LED without a resistor']);
    expect(titles(bare, held)).not.toContain('Short circuit');
  });
  it('LED backwards', () => {
    const back = example.map(i => (i.id === 'led' ? { ...i, holes: ['d24', 'd23'] } : i));
    expect(titles(back, held)).toEqual(['This LED is backwards']);
    expect(run(back, held).readings.get('led')!.light).toBe(0);
  });
  it('too much current, and a resistor that gets hot', () => {
    const swap = (part: string) => example.map(i => (i.id === 'resistor' ? { ...i, part } : i));
    expect(titles(swap('resistor-10'), held)).toEqual(
      expect.arrayContaining([
        'Too much current for this LED',
        'This resistor gets too hot',
        'Too much current for the button',
      ]),
    );
    expect(titles(swap('resistor-100'), held)).toEqual(['This LED runs a bit too strong']);
  });
  it('wrong voltage: weak battery, mixed 5V and 3.3V, module the wrong way round', () => {
    expect(titles([module(), { ...battery, props: { volts: 6 } }])).toEqual([
      'The power source is too weak',
    ]);
    expect(
      titles([module({ back: '3.3' }), battery, I('w', 'jumper-wires', ['F+20', 'B+20'])]),
    ).toContain('Two different voltages are joined');
    const def = partDef('power-module')!;
    const offsets = defaultOffsets(def).map(offset => turned(offset, 2));
    const placement = findPlacement([], partDef, def, offsets, 2, {
      x: 29,
      z: -8.5,
    });
    expect(placement.holes![0]).toMatch(/^B-/);
    expect(titles([{ ...module(), holes: placement.holes!, rot: 2 }, battery])).toContain(
      'The power module is the wrong way round',
    );
  });
  it('names a short circuit before milder problems', () => {
    const { warnings } = run([
      module({ back: '3.3' }),
      battery,
      I('join', 'jumper-wires', ['F+20', 'B+20']),
      I('short', 'jumper-wires', ['F+30', 'F-30']),
    ]);
    expect(warnings.map(warning => warning.title).slice(0, 2)).toEqual([
      'Short circuit',
      'Two different voltages are joined',
    ]);
  });
  it('both legs on the same metal', () =>
    expect(titles([I('r', 'resistor-220', ['F+20', 'F+26'])])).toEqual([
      'Both legs of the resistor 220 ohm are joined',
    ]));
  it('stays quiet with the module off', () =>
    expect(
      titles([module({ on: false }), battery, I('bad', 'jumper-wires', ['F+20', 'F-20'])]),
    ).toEqual([]));
});

describe('diode', () => {
  /** The reference circuit, with a diode in place of the black wire. */
  const withDiode = (...holes: string[]) =>
    example.map(i => (i.id === 'black' ? I('diode', 'diode', holes) : i));

  it('lets current through and uses up about 0.6V', () => {
    const items = withDiode('a24', 'F-20');
    const diode = run(items, held).readings.get('diode')!;
    expect(diode.volts).toBeCloseTo(0.62, 2);
    expect(diode.amps).toBeCloseTo(run(items, held).readings.get('led')!.amps, 6);
    expect(mA(items, 'led', held)).toBeCloseTo(10.9, 0);
    expect(titles(items, held)).toEqual([]);
  });
  it('blocks the other way round', () => {
    const { readings } = run(withDiode('F-20', 'a24'), held);
    expect(readings.get('led')!.light).toBe(0);
    expect(readings.get('diode')!.text).toMatch(/^Blocking/);
  });
  it('warns when nothing limits the current', () => {
    const items = [module(), battery, I('diode', 'diode', ['F+20', 'F-20'])];
    expect(titles(items)).toContain('Too much current for this diode');
  });
  it('matches the datasheet graph', () => {
    const diode = { volts: 0.62, amps: 0.01, series: 0.04 };
    expect(diodeCurrent(0.74, diode).amps).toBeCloseTo(0.1, 1);
    expect(diodeCurrent(0.9, diode).amps).toBeCloseTo(1, 0);
  });
});

describe('parts with a slider', () => {
  /** Two parts in line from + to −. They meet in column 20. */
  const divider = (part: string, legs: string[], props: Item['props'], resistor: string) => [
    module(),
    battery,
    I('plus', 'jumper-wires', ['F+11', 'a15']),
    I('part', part, legs, props),
    I('resistor', resistor, ['c20', 'c26']),
    I('minus', 'jumper-wires', ['a26', 'F-24']),
  ];

  it('potentiometer: the middle leg moves from one end to the other', () => {
    const middleVolts = (turned: number) => {
      const items = [
        module(),
        battery,
        I('plus', 'jumper-wires', ['F+11', 'a17']),
        I('minus', 'jumper-wires', ['a15', 'F-11']),
        I('part', 'potentiometer-10k', ['c15', 'c16', 'c17'], { turned }),
      ];
      return run(items).volts('a16')!;
    };
    expect(middleVolts(0)).toBeCloseTo(0, 1);
    expect(middleVolts(25)).toBeCloseTo(1.25, 1);
    expect(middleVolts(100)).toBeCloseTo(5, 1);
  });
  it('potentiometer: warns when nothing else limits the current', () => {
    const items = [
      module(),
      battery,
      I('part', 'potentiometer-10k', ['c15', 'c16', 'c17'], { turned: 0 }),
      I('plus', 'jumper-wires', ['F+11', 'a15']),
      I('minus', 'jumper-wires', ['a16', 'F-11']),
    ];
    expect(titles(items)).toEqual(['Too much current for the potentiometer']);
  });
  it('thermistor: 10K at 25°C, and about 3.6K at 50°C', () => {
    const volts = (celsius: number) =>
      run(divider('thermistor', ['c15', 'd20'], { celsius }, 'resistor-10000')).volts('a20')!;
    expect(volts(25)).toBeCloseTo(2.5, 1);
    expect(volts(50)).toBeCloseTo((5 * 10) / 13.6, 1);
  });
  it('photoresistor: 15K at 10 lux, and almost nothing gets through in the dark', () => {
    const volts = (light: number) =>
      run(divider('photoresistor', ['c15', 'd20'], { light }, 'resistor-10000')).volts('a20')!;
    expect(volts(1)).toBeCloseTo((5 * 10) / 25, 1);
    expect(volts(-2)).toBeLessThan(0.1);
  });
  it('drop a saved value outside the range', () => {
    const part = I('part', 'thermistor', ['c15', 'c17'], { celsius: 9999 });
    const { circuit } = fromJson(toJson({ id: 'x', name: 'n', items: [part] }, partDef), partDef);
    expect(circuit.items[0]!.props).toEqual({ celsius: 25 });
  });
});

describe('RGB LED', () => {
  const items = EXAMPLES.find(({ name }) => name === 'Mix colors')!.items;
  const reading = (list: Item[]) => run(list).readings.get('led')!;
  const withShared = (shared: string) =>
    items.map(i => (i.id === 'led' ? { ...i, props: { shared } } : i));

  it('mixes the colors that are on', () => {
    expect(reading(items).text).toBe('Lit: red + green + blue.');
    const redOnly = without(without(items, 'wire-green'), 'wire-blue');
    expect(reading(redOnly).text).toBe('Lit: red.');
    expect(reading(redOnly).color).toBe('rgb(255, 0, 0)');
  });
  it('has the right current for each color', () => {
    // 5V minus the LED's own volts, over 220 ohm.
    expect(Math.abs(mA(items, 'resistor-red'))).toBeCloseTo(13.9, 0);
    expect(Math.abs(mA(items, 'resistor-green'))).toBeCloseTo(8.7, 0);
  });
  it('stays dark and says why when it is the other kind', () => {
    expect(reading(withShared('+')).light).toBe(0);
    expect(titles(withShared('+'))).toEqual(['This RGB LED is backwards']);
  });
});

describe('buzzers', () => {
  const items = EXAMPLES.find(({ name }) => name === 'Buzzer with a button')!.items;
  const swap = (change: Partial<Item>) =>
    items.map(i => (i.id === 'buzzer' ? { ...i, ...change } : i));
  const reading = (list: Item[], c = {}) => run(list, c).readings.get('buzzer')!;

  it('the active one beeps while it gets power', () => {
    expect(reading(items).sound).toBeUndefined();
    expect(reading(items, held).sound).toBe('beep');
    expect(mA(items, 'buzzer', held)).toBeCloseTo(22.5, 0);
  });
  it('the active one stays silent backwards, and says so', () => {
    const backwards = swap({ holes: ['e24', 'e21'], rot: 2 });
    expect(reading(backwards, held).sound).toBeUndefined();
    expect(titles(backwards, held)).toEqual(['The buzzer is backwards']);
  });
  it('the passive one only clicks, and says why', () => {
    const passive = swap({ part: 'buzzer-passive' });
    expect(reading(passive).sound).toBeUndefined();
    expect(reading(passive, held).sound).toBe('click');
    expect(titles(passive, held)).toContain('This buzzer needs a signal');
  });
});

describe('transistor', () => {
  const items = EXAMPLES.find(({ name }) => name === 'Night light')!.items;
  const withLight = (light: number) =>
    items.map(i => (i.id === 'sensor' ? { ...i, props: { light } } : i));

  it('switches the LED on in the dark', () => {
    expect(run(withLight(3)).readings.get('led')!.light).toBe(0);
    expect(run(withLight(-2)).readings.get('led')!.light).toBeGreaterThan(0.9);
    expect(run(withLight(-2)).readings.get('transistor')!.text).toMatch(/^On\./);
  });
  it('has the same current in and out', () => {
    const { readings } = run(withLight(-2));
    expect(readings.get('transistor')!.amps).toBeCloseTo(readings.get('led')!.amps, 6);
    const out = Math.abs(readings.get('emitter-wire')!.amps);
    const base = Math.abs(readings.get('base-resistor')!.amps);
    expect(out).toBeCloseTo(readings.get('led')!.amps + base, 4);
  });
  it('finds an answer for every light level, also when the LED only just lights up', () => {
    const weakBase = (light: number) =>
      withLight(light).map(i =>
        i.id === 'base-resistor' ? { ...i, part: 'resistor-1000000' } : i,
      );
    for (let light = -2; light <= 4; light += 0.1) expect(run(weakBase(light)).ok).toBe(true);
  });
  it('warns when leg B has no resistor', () => {
    const bare = [
      module(),
      battery,
      I('transistor', 'transistor-pn2222', ['c20', 'c21', 'c22']),
      I('minus', 'jumper-wires', ['a20', 'F-20']),
      I('plus', 'jumper-wires', ['a21', 'F+20']),
    ];
    expect(titles(bare)).toContain('Too much current for the transistor');
  });
});

describe('plugs, pins and headers', () => {
  it('the plug only goes into a free power socket', () => {
    const def = partDef('battery-9v')!;
    expect(findSocket([], partDef, def).problem).toMatch(/Place the module first/);
    expect(findSocket([module()], partDef, def).holes).toEqual(battery.holes);
    expect(findSocket([module(), battery], partDef, partDef('adapter-9v')!).problem).toMatch(
      /already in use/,
    );
  });
  it('a female-male wire takes 3.3V from the module’s pins', () => {
    const items = [module(), battery, I('w', 'dupont-wires', ['a30', '@module.3V-1'])];
    expect(run(items).volts('e30')).toBeCloseTo(3.3, 1);
    expect(
      placementProblem(items, partDef, partDef('dupont-wires')!, ['a31', '@module.3V-1'], 0),
    ).toMatch(/already on/);
    expect(placementProblem(items, partDef, partDef('dupont-wires')!, ['a31', 'a32'], 0)).toMatch(
      /metal pin/,
    );
  });
  it('header pins carry their column up to a wire', () => {
    const items = [
      module(),
      battery,
      I('h', 'pin-header-4', ['c30', 'c31', 'c32', 'c33']),
      I('p', 'jumper-wires', ['F+20', 'a31']),
      I('w', 'dupont-wires', ['a50', '@h.2']),
    ];
    expect(run(items).volts('e50')).toBeCloseTo(5, 1);
    expect(run(items).volts('a30')).toBeNull();
    expect(trace(items, partDef, 'a50').strips).toContain('a-e:31');
  });
  it('taking out the module takes its plugs and wires with it', () => {
    const items = [...example, I('w', 'dupont-wires', ['a30', '@module.3V-1'])];
    expect(without(items, 'module').map(i => i.id)).toEqual([
      'red',
      'button',
      'resistor',
      'led',
      'black',
    ]);
  });
  it('header pieces share two strips of 40 pins', () => {
    const items = [I('h', 'pin-header-8', []), I('k', 'pin-header', [])];
    expect(countLeft(items, partDef, partDef('pin-header-8')!, 2)).toBe(4);
    expect(countLeft(items, partDef, partDef('pin-header')!, 2)).toBe(0);
  });
});

describe('examples', () => {
  it.each(EXAMPLES)('$name loads cleanly and has no warnings', ({ items, name }) => {
    const r = fromJson(toJson({ id: 'x', name, items }, partDef), partDef);
    expect(r.skipped).toEqual([]);
    expect(r.circuit.items).toHaveLength(items.length);
    expect(titles(r.circuit.items)).toEqual([]);
  });
  it('bright and dim is really in that order', () => {
    const { items } = EXAMPLES[1]!;
    const { readings } = run(items);
    const light = items
      .filter(item => item.part === 'led-red')
      .map(item => readings.get(item.id)!.light!);
    expect(light[0]).toBeGreaterThan(light[1]! * 1.5);
    expect(light[1]).toBeGreaterThan(light[2]! * 1.5);
    expect(light[2]).toBeGreaterThan(0);
  });
  it('drops settings that make no sense', () => {
    const r = fromJson(
      toJson(
        { id: 'x', name: 'n', items: [{ ...module(), props: { front: '240', on: true } }] },
        partDef,
      ),
      partDef,
    );
    expect(r.circuit.items[0]!.props).toEqual({ on: true, front: '5', back: '5' });
  });
});

describe('a half-built circuit', () => {
  const loose = [
    I('to-high', 'jumper-wires', ['F+8', 'a12']),
    I('high', 'resistor-100000', ['c12', 'c18']),
    I('to-led', 'jumper-wires', ['F+18', 'a24']),
    I('resistor', 'resistor-1000', ['c24', 'c30']),
    I('led', 'led-red', ['d30', 'd31']),
  ];
  const orders = (items: Item[]): Item[][] =>
    items.length < 2
      ? [items]
      : items.flatMap(first =>
          orders(items.filter(item => item !== first)).map(rest => [first, ...rest]),
        );

  it('gets an answer in every order of its parts', () => {
    const failed = orders([module(), ...loose]).filter(items => !run([battery, ...items]).ok);
    expect(failed).toEqual([]);
  });
});
