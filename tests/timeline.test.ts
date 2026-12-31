import { describe, expect, it } from 'vitest';
import type { Item } from '../src/board/circuit';
import { EXAMPLES } from '../src/board/examples';
import { partDef } from '../src/parts';
import { solve, type Element } from '../src/sim/solver';
import { Timeline } from '../src/sim/timeline';
import { whyDark } from '../src/sim/why-dark';

const FRAME = 1 / 60;
const itemsOf = (example: string) => EXAMPLES.find(({ name }) => name === example)!.items;

const change = (items: Item[], id: string, changes: Partial<Item>) =>
  items.map(item => (item.id === id ? { ...item, ...changes } : item));
const titlesOf = (moments: ReturnType<typeof play>) => [
  ...new Set(moments.flatMap(({ warnings }) => warnings.map(({ title }) => title))),
];

/** Lets time pass and returns every moment. */
function play(timeline: Timeline, items: Item[], seconds: number, pressed: string[] = []) {
  const conditions = { pressed: new Set(pressed) };
  return Array.from({ length: Math.round(seconds / FRAME) }, () =>
    timeline.next(items, conditions, FRAME),
  );
}

describe('a capacitor in the solver', () => {
  const battery: Element = { id: 'b', kind: 'battery', plus: 'p', minus: 'm', volts: 5, ohms: 1 };
  const resistor: Element = { id: 'r', kind: 'resistor', a: 'p', b: 'c', ohms: 999 };
  const capacitor: Element = {
    id: 'c',
    kind: 'capacitor',
    a: 'c',
    b: 'm',
    farads: 100e-6,
    ohms: 0,
  };
  const same = (end: string) => end;

  it('fills up as fast as the formula says', () => {
    let solution = solve([battery, resistor, capacitor], same, 0.001);
    for (let ms = 2; ms <= 100; ms++)
      solution = solve([battery, resistor, capacitor], same, 0.001, solution);
    // 1000 ohm and 100uF: after 0.1 seconds it's 63% full.
    expect(solution.volts.get('c')).toBeCloseTo(5 * (1 - Math.exp(-1)), 1);
  });
  it('lets nothing through once it is full', () => {
    const settled = solve([battery, resistor, capacitor], same);
    expect(settled.charges.get('c')).toBeCloseTo(5, 3);
    expect(settled.amps.get('c')).toBeCloseTo(0, 6);
  });
  it('gives power without a battery', () => {
    const full = solve([battery, resistor, capacitor], same);
    const load: Element = { id: 'load', kind: 'resistor', a: 'c', b: 'm', ohms: 1000 };
    const after = solve([load, capacitor], same, 0.001, full);
    expect(after.amps.get('load')! * 1000).toBeCloseTo(5, 1);
    expect(after.charges.get('c')).toBeLessThan(5);
  });
});

describe('the fading light', () => {
  const items = itemsOf('Fading light');
  const lightOf = (moments: ReturnType<typeof play>) =>
    moments.map(({ readings }) => readings.get('led')!.light!);

  it('stays on for a moment after the button is let go, then goes out', () => {
    const timeline = new Timeline(partDef);
    expect(lightOf(play(timeline, items, 0.5, ['button'])).at(-1)).toBeGreaterThan(0.3);
    const fading = lightOf(play(timeline, items, 2));
    expect(fading[15]).toBeGreaterThan(0.1);
    expect(fading.at(-1)).toBe(0);
    expect(fading).toEqual([...fading].sort((a, b) => b - a));
  });
  it('stands still once the capacitor is full', () => {
    const moments = play(new Timeline(partDef), items, 0.5, ['button']);
    expect(moments[0]!.isChanging).toBe(true);
    expect(moments.at(-1)!.isChanging).toBe(false);
  });
  it('gives no warning for the short burst of current into an empty capacitor', () => {
    const moments = play(new Timeline(partDef), items, 0.5, ['button']);
    expect(moments.flatMap(({ warnings }) => warnings)).toEqual([]);
  });
  it('starts with an empty capacitor after a reset', () => {
    const timeline = new Timeline(partDef);
    play(timeline, items, 0.5, ['button']);
    timeline.reset();
    expect(play(timeline, items, FRAME)[0]!.readings.get('led')!.light).toBe(0);
  });
  it('warns when the capacitor is backwards', () => {
    const backwards = items.map(item =>
      item.id === 'capacitor' ? { ...item, holes: [...item.holes].reverse() } : item,
    );
    const last = play(new Timeline(partDef), backwards, 0.5, ['button']).at(-1)!;
    expect(last.warnings.map(({ title }) => title)).toEqual(['This capacitor is backwards']);
  });
  it('goes dark at once with a tiny capacitor', () => {
    const tiny = change(items, 'capacitor', { part: 'capacitor-100nf' });
    const timeline = new Timeline(partDef);
    play(timeline, tiny, 0.5, ['button']);
    expect(lightOf(play(timeline, tiny, 0.1)).at(-1)).toBe(0);
    expect(play(timeline, tiny, 1).at(-1)!.isChanging).toBe(false);
  });
  it('stops warning about a backwards capacitor once nothing pushes it backwards', () => {
    const [plus, minus] = items.find(({ id }) => id === 'capacitor')!.holes as [string, string];
    const alone = items.filter(({ id }) => id !== 'resistor');
    const backwards = change(alone, 'capacitor', { holes: [minus, plus] });
    const timeline = new Timeline(partDef);
    const warned = play(timeline, backwards, 0.5, ['button']);
    expect(titlesOf(warned)).toEqual(['This capacitor is backwards']);
    // It still holds its charge when it is turned the right way.
    const fixed = play(timeline, alone, 0.5);
    expect(fixed.at(-1)!.readings.get('capacitor')!.volts).toBeLessThan(-4);
    expect(titlesOf(fixed)).toEqual([]);
  });
  it('says there is no battery when only the capacitor still has power', () => {
    const always = change(items, 'button', { part: 'jumper-wires', holes: ['e15', 'e17'] });
    const timeline = new Timeline(partDef);
    play(timeline, always, 0.5);
    const unplugged = always.filter(({ id }) => id !== 'battery');
    const moments = play(timeline, unplugged, 1);
    expect(moments[0]!.readings.get('led')!.light).toBeGreaterThan(0);
    expect(moments.map(({ readings }) => readings.get('module')!.volts)).toEqual(
      moments.map(() => null),
    );
    expect(titlesOf(moments)).toEqual([]);
  });
  it('explains that a full capacitor blocks the current', () => {
    const inARow = change(
      items.filter(({ id }) => id !== 'capacitor-minus'),
      'capacitor',
      { holes: ['c20', 'c22'] },
    ).map(item => (item.id === 'resistor' ? { ...item, holes: ['e22', 'e26'] } : item));
    const moments = play(new Timeline(partDef), inARow, 3, ['button']);
    expect(lightOf(moments)[0]).toBeGreaterThan(0);
    expect(lightOf(moments).at(-1)).toBe(0);
    const reason = (pressed: string[]) =>
      whyDark(inARow, partDef, 'led', moments.at(-1)!, { pressed: new Set(pressed) });
    expect(reason(['button'])).toMatch(/full capacitor/);
    expect(reason([])).toMatch(/full capacitor/);
  });
});

describe('the blinking lights', () => {
  const items = itemsOf('Blinking lights');
  /** When the second light goes on, in seconds. */
  function startsOf(list: Item[], seconds: number) {
    const moments = play(new Timeline(partDef), list, seconds);
    expect(moments.every(({ ok }) => ok)).toBe(true);
    const isOn = moments.map(({ readings }) => readings.get('led-2')!.light! > 0.4);
    return isOn.flatMap((on, i) => (on && !isOn[i - 1] ? [i * FRAME] : []));
  }

  it('keep taking turns', () => {
    const starts = startsOf(items, 5);
    expect(starts.length).toBeGreaterThan(5);
    const last = play(new Timeline(partDef), items, 3.2).at(-1)!.readings;
    const [one, two] = ['led-1', 'led-2'].map(id => last.get(id)!.light! > 0.4);
    expect(one).not.toBe(two);
  });
  const wireForResistor = change(items, 'led-resistor-1', { part: 'jumper-wires' });
  const withBaseResistors = (list: Item[], part: string) =>
    list.map(item => (item.id.startsWith('base-resistor') ? { ...item, part } : item));

  it('give no warnings', () => {
    expect(titlesOf(play(new Timeline(partDef), items, 10))).toEqual([]);
  });
  it('warn about too much current, even when each blink is short', () => {
    const fast = withBaseResistors(wireForResistor, 'resistor-10000');
    const moments = play(new Timeline(partDef), fast, 5);
    expect(titlesOf(moments)).toContain('Too much current for this LED');
    const isShown = moments.map(({ warnings }) =>
      warnings.some(({ title }) => title === 'Too much current for this LED'),
    );
    // Once it's there, it stays, instead of going on and off with the light.
    expect(isShown.slice(isShown.indexOf(true))).not.toContain(false);
  });
  it('lose a warning as soon as the mistake is fixed', () => {
    const timeline = new Timeline(partDef);
    const title = 'Too much current for this LED';
    const broken = withBaseResistors(wireForResistor, 'resistor-10000');
    expect(titlesOf(play(timeline, broken, 3))).toContain(title);
    const fixed = withBaseResistors(items, 'resistor-10000');
    expect(titlesOf(play(timeline, fixed, 3))).not.toContain(title);
  });
  it('blink slower with bigger capacitors', () => {
    const bigger = items.map(item =>
      item.part === 'capacitor-10uf' ? { ...item, part: 'capacitor-100uf' } : item,
    );
    expect(startsOf(bigger, 5).length).toBeLessThan(startsOf(items, 5).length / 3);
  });
});
