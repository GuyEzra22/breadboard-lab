import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Item } from '../src/board/circuit';
import { EXAMPLES } from '../src/board/examples';
import { boardApi } from '../src/code/board-api';
import type { Link } from '../src/code/link';
import { Programs } from '../src/code/programs';
import { SerialLog } from '../src/code/serial-log';
import { partDef } from '../src/parts';
import { Average } from '../src/sim/average';
import type { Simulation } from '../src/sim/simulate';
import { Timeline } from '../src/sim/timeline';
import { benchOf } from '../src/ui/app';

const FRAME = 1 / 60;
const { controller } = partDef('xiao-esp32s3')!;
const itemsOf = (name: string) => EXAMPLES.find(example => example.name === name)!.items;
const setProps = (items: Item[], id: string, props: Item['props']) =>
  items.map(item => (item.id === id ? { ...item, props: { ...item.props, ...props } } : item));
const I = (id: string, part: string, holes: string[]): Item => ({
  id,
  part,
  holes,
  rot: 0,
  props: partDef(part)!.props ?? {},
});
/** The hole in the same row, this many columns further. */
const moved = (hole: string, columns: number) => hole[0]! + (Number(hole.slice(1)) + columns);
const bytes = (text: string) => new TextEncoder().encode(text);

const [INPUT, OUTPUT, INPUT_PULLUP] = [0x01, 0x03, 0x05];

/**
 * A program and its bench in one thread. A real program stops while it waits for the bench, so here the
 * bench gets a frame each time that happens.
 */
function start(items: Item[]) {
  const programs = new Programs(() => 0);
  const timeline = new Timeline(partDef);
  const pressed = new Set<string>();
  const serial = new SerialLog();
  const notes: string[] = [];
  let api!: ReturnType<typeof boardApi>;
  let sim!: Simulation;
  const bench = { items, pressed, serial, notes, programs };
  programs.onText = (_, text) => serial.add(text);
  programs.start('xiao', controller!, link => {
    api = boardApi(link, controller!, note => notes.push(note));
    return () => undefined;
  });
  const frame = () => {
    const average = new Average();
    programs.pass(FRAME, seconds => {
      const step = timeline.next(bench.items, { pressed, pins: programs.pins }, seconds);
      average.add(step, seconds);
      return benchOf(step);
    });
    sim = average.result() ?? sim;
  };
  vi.spyOn(Atomics, 'wait').mockImplementation(() => {
    frame();
    return 'ok';
  });
  return Object.assign(bench, {
    api,
    frame,
    delay: (ms: number) => api.passTime(ms * 1000),
    reading: (id: string) => sim.readings.get(id)!,
  });
}
afterEach(() => vi.restoreAllMocks());

describe('code that reads its pins', () => {
  it('sees a button that joins the pin to GND', () => {
    const { api, pressed, delay } = start(itemsOf('Button with code'));
    api.setMode(2, INPUT_PULLUP);
    expect(api.read(2)).toBe(1);
    pressed.add('button');
    delay(50);
    expect(api.read(2)).toBe(0);
  });
  it('sees what its own last line changed', () => {
    const wire: Item = { id: 'w', part: 'jumper-wires', holes: ['a10', 'a11'], rot: 0, props: {} };
    const { api } = start([itemsOf('Breathing light')[0]!, wire]);
    api.setMode(1, OUTPUT);
    api.setMode(2, INPUT);
    for (const level of [1, 0, 1, 1, 0]) {
      api.write(1, level);
      expect(api.read(2)).toBe(level);
    }
  });
  it('measures what the circuit makes of a pin that was just an output', () => {
    const { api, delay } = start([
      itemsOf('Breathing light')[0]!,
      I('down', 'resistor-10000', ['a10', 'j11']),
    ]);
    api.setMode(1, OUTPUT);
    api.write(1, 1);
    delay(50);
    expect(api.readNumber(1)).toBeLessThan(10);
  });
  it('measures a dimmed signal like the real board: high for its share of the time', () => {
    const { api, delay } = start([
      itemsOf('Breathing light')[0]!,
      I('wire', 'jumper-wires', ['a10', 'a11']),
    ]);
    api.setMode(2, INPUT);
    api.dim(1, 0.25);
    delay(50);
    let highs = 0;
    for (let i = 0; i < 4000; i++) highs += api.read(2);
    expect(highs / 4000).toBeCloseTo(0.25, 1);
  });
  it('sees the short pulses of another board', () => {
    const [xiao] = itemsOf('Breathing light');
    const other = { ...xiao!, id: 'other', holes: xiao!.holes.map(hole => moved(hole, 30)) };
    const { api, programs } = start([
      xiao!,
      other,
      I('wire', 'jumper-wires', ['a11', 'a40']),
      I('black', 'jumper-wires', ['j11', 'j41']),
    ]);
    // The other program has already run ahead: 5 ms high, 5 ms low.
    let sender!: Link;
    programs.start('other', controller!, link => {
      sender = link;
      return () => undefined;
    });
    for (let i = 0; i < 40; i++)
      sender.write({ micros: i * 5000, gpio: 1, state: i % 2 ? 'high' : 'low' });
    sender.allowUntil(200_000);
    sender.waitUntil(200_000);
    api.setMode(2, INPUT);
    const from = api.micros();
    let changes = 0;
    let last = 0;
    while (api.micros() - from < 90_000) {
      const now = api.read(2);
      changes += Number(now !== last);
      last = now;
      api.passTime(200);
    }
    expect(changes).toBeGreaterThanOrEqual(16);
  });
  it('measures a knob from 0 to 4095', () => {
    const items = itemsOf('Knob with code');
    const bench = start(items);
    const at = (turned: number) => {
      bench.items = setProps(items, 'potentiometer', { turned });
      bench.delay(50);
      return bench.api.readNumber(1);
    };
    expect(at(0)).toBeLessThan(20);
    // Half of 3.3V, on a scale that ends at 3.1V.
    expect(at(50)).toBeGreaterThan(2130);
    expect(at(50)).toBeLessThan(2230);
    expect(at(100)).toBe(4095);
  });
  it('can time how a capacitor fills up', () => {
    const { api, delay } = start([
      itemsOf('Breathing light')[0]!,
      I('resistor', 'resistor-10000', ['b10', 'b20']),
      I('capacitor', 'capacitor-10uf', ['c20', 'c21']),
      I('signal', 'jumper-wires', ['a11', 'a20']),
      I('black', 'jumper-wires', ['a21', 'j11']),
    ]);
    api.setMode(1, OUTPUT);
    delay(50);
    expect(api.readMillivolts(2)).toBeLessThan(10);
    const from = api.micros();
    api.write(1, 1);
    while (api.readMillivolts(2) < 3300 * (1 - Math.exp(-1))) delay(1);
    // 10K and 10uF: 63% after 100 ms.
    const ms = (api.micros() - from) / 1000;
    expect(ms).toBeGreaterThan(90);
    expect(ms).toBeLessThan(110);
  });
  it('tells bright from dark in the night light', () => {
    const items = itemsOf('Night light with code');
    const bench = start(items);
    expect(bench.api.readNumber(1)).toBeGreaterThan(2000);
    bench.items = setProps(items, 'sensor', { light: 0 });
    bench.delay(50);
    expect(bench.api.readNumber(1)).toBeLessThan(1000);
  });
});

describe('code that dims', () => {
  it('makes an LED look half as bright with a lot less than half the power', () => {
    const { api, delay, frame, reading } = start(itemsOf('Breathing light'));
    const lightAt = (share: number) => {
      api.dim(1, share);
      delay(60);
      frame();
      return reading('led');
    };
    const full = lightAt(1);
    const quarter = lightAt(0.25);
    expect(quarter.amps / full.amps).toBeCloseTo(0.25, 2);
    expect(quarter.light! / full.light!).toBeGreaterThan(0.45);
    expect(quarter.light! / full.light!).toBeLessThan(0.65);
    expect(lightAt(0).light).toBe(0);
  });
  it('mixes colors with three pins', () => {
    const { api, delay, frame, reading } = start(itemsOf('Mix colors with code'));
    api.dim(1, 1);
    api.dim(2, 0.3);
    api.dim(3, 0);
    delay(60);
    frame();
    const [red, green, blue] = reading('led').colors!;
    expect(red).toBeGreaterThan(green!);
    expect(green).toBeGreaterThan(0.1);
    expect(blue).toBe(0);
  });
});

describe('a dimmed pin', () => {
  const xiao = itemsOf('Breathing light')[0]!;
  const dimmed = (items: Item[], share: number, seconds = 1) => {
    const timeline = new Timeline(partDef);
    const pins = new Map([['xiao', { D0: share }]]);
    let sim = timeline.next(items, { pins }, FRAME);
    for (let t = FRAME; t < seconds; t += FRAME) sim = timeline.next(items, { pins }, FRAME);
    return sim;
  };

  it('can be very dim, also with a capacitor', () => {
    const { api, delay, reading } = start([
      xiao,
      I('resistor', 'resistor-10000', ['b10', 'b20']),
      I('capacitor', 'capacitor-10uf', ['c20', 'c21']),
      I('black', 'jumper-wires', ['a21', 'j11']),
    ]);
    api.dim(1, 1 / 16384);
    delay(100);
    expect(reading('xiao').isPowered).toBe(true);
    expect(reading('capacitor').volts).toBeLessThan(0.05);
  });
  it('gets a warning when each pulse is too strong, however short it is', () => {
    const short = [xiao, I('short', 'jumper-wires', ['a10', 'i11'])];
    expect(dimmed(short, 0.05).warnings.map(({ title }) => title)).toContain(
      'Too much current through D0',
    );
  });
  it('describes a buzzer by what you hear', () => {
    const buzzer = dimmed(
      [
        xiao,
        I('buzzer', 'buzzer-active', ['b10', 'b13']),
        I('black', 'jumper-wires', ['a13', 'j11']),
      ],
      0.5,
    );
    const { sound, text } = buzzer.readings.get('buzzer')!;
    expect(sound).toBe('beep');
    expect(text).not.toBe('Silent.');
  });
});

describe('a mistake that the real board hides', () => {
  it('is explained once', () => {
    const { api, notes } = start(itemsOf('Button with code'));
    const said = (act: () => void) => {
      notes.length = 0;
      act();
      act();
      return notes;
    };
    expect(said(() => api.write(1, 1))).toEqual([expect.stringMatching(/pinMode\(D0, OUTPUT\)/)]);
    expect(said(() => api.setMode(13, OUTPUT))).toEqual([
      expect.stringMatching(/no leg for pin 13/),
    ]);
    expect(said(() => api.readNumber(43))).toEqual([expect.stringMatching(/D6 can’t measure/)]);
    api.setMode(3, INPUT);
    expect(said(() => api.read(3))).toEqual([expect.stringMatching(/INPUT_PULLUP/)]);
  });
});

describe('the Serial Monitor', () => {
  it('shows what the code prints, and sends text back', () => {
    const { api, programs, serial, frame } = start(itemsOf('Talk to the board'));
    // A letter can arrive in two halves.
    const text = bytes('Hello\r\n25°');
    api.print(text.slice(0, -1));
    frame();
    api.print(text.slice(-1));
    frame();
    expect(serial.text).toBe('Hello\n25°');
    programs.type('xiao', 'on\n');
    expect(api.typed()).toBe(3);
    expect(String.fromCharCode(api.hear(false), api.hear(true), api.hear(true))).toBe('oon');
    expect(api.typed()).toBe(1);
  });
  it('keeps only the last lines, and cuts one that never ends', () => {
    const log = new SerialLog();
    for (let i = 0; i < 1500; i++) log.add(bytes(`${i}\n`));
    expect(log.text.split('\n')).toHaveLength(1000);
    expect(log.text).toContain('\n1499\n');
    log.clear();
    expect(log.isEmpty).toBe(true);
    log.add(bytes('x'.repeat(5000)));
    expect(Math.max(...log.text.split('\n').map(({ length }) => length))).toBeLessThanOrEqual(1000);
  });
});
