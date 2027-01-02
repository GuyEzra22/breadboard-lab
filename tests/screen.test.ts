import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Item } from '../src/board/circuit';
import { EXAMPLES } from '../src/board/examples';
import { partDef } from '../src/parts';
import { HEIGHT, WIDTH } from '../src/sim/screen';
import { start } from './bench';

const [CS, DC, RST, SCK, MOSI, MISO] = [2, 3, 4, 7, 9, 8];
const CLOCK = 32_000_000;
const OUTPUT = 3;
const [RED, GREEN, BLUE] = [0xf800, 0x07e0, 0x001f];

const { items } = EXAMPLES.find(({ name }) => name === 'Hello screen')!;
const without = (...ids: string[]) => items.filter(({ id }) => !ids.includes(id));
const wire = (from: string, to: string): Item => ({
  id: `${from}-${to}`,
  part: 'jumper-wires',
  holes: [from, to],
  rot: 0,
  props: partDef('jumper-wires')!.props ?? {},
});

/** Talks to the screen in the same steps as Adafruit's library. */
function startScreen(on: Item[], isBitByBit = false) {
  const bench = start(on);
  const { api } = bench;
  for (const pin of [CS, DC, RST]) api.setMode(pin, OUTPUT);
  api.write(CS, 1);
  api.write(RST, 1);
  if (isBitByBit) for (const pin of [SCK, MOSI]) api.setMode(pin, OUTPUT);
  else api.spiPins(SCK, MISO, MOSI, true);

  const send = (bytes: number[]) => {
    if (!isBitByBit) return api.spi(SCK, MOSI, CLOCK, Uint8Array.from(bytes));
    for (const byte of bytes)
      for (let bit = 7; bit >= 0; bit--) {
        api.write(MOSI, (byte >> bit) & 1);
        api.write(SCK, 1);
        api.write(SCK, 0);
      }
  };
  const command = (code: number, data: number[] = []) => {
    api.write(CS, 0);
    api.write(DC, 0);
    send([code]);
    api.write(DC, 1);
    if (data.length) send(data);
    api.write(CS, 1);
  };
  const init = () => {
    command(0x01);
    command(0x11);
    command(0x3a, [0x55]);
    command(0x36, [0xc0]);
    command(0x21);
    command(0x29);
  };
  const fill = (x: number, y: number, w: number, h: number, color: number) => {
    const range = (from: number, size: number) => {
      const to = from + size - 1;
      return [from >> 8, from & 255, to >> 8, to & 255];
    };
    command(0x2a, range(x, w));
    command(0x2b, range(y, h));
    command(0x2c, Array.from({ length: w * h }, () => [color >> 8, color & 255]).flat());
  };
  /** The picture, seen from the front of the board: from the left and from the back. */
  const colorAt = (x: number, y: number) => {
    bench.delay(50);
    const into = new Uint8Array(WIDTH * HEIGHT * 4);
    const { picture } = bench.reading('screen');
    if (!picture) return 'dark';
    picture.draw(into);
    const at = ((HEIGHT - 1 - y) * WIDTH + WIDTH - 1 - x) * 4;
    return [...into.subarray(at, at + 3)].join();
  };
  return { bench, api, send, command, init, fill, colorAt };
}
afterEach(() => vi.restoreAllMocks());

describe('the color screen', () => {
  it('stays dark until code starts it', () => {
    const { init, fill, colorAt } = startScreen(items);
    expect(colorAt(0, 0)).toBe('dark');
    init();
    fill(0, 0, WIDTH, HEIGHT, RED);
    expect(colorAt(0, 0)).toBe('255,0,0');
    expect(colorAt(WIDTH - 1, HEIGHT - 1)).toBe('255,0,0');
  });
  it('draws only inside the chosen place, and the right way up', () => {
    const { init, fill, colorAt } = startScreen(items);
    init();
    fill(0, 0, WIDTH, HEIGHT, 0);
    fill(10, 20, 5, 3, GREEN);
    expect(colorAt(10, 20)).toBe('0,255,0');
    expect(colorAt(14, 22)).toBe('0,255,0');
    expect(colorAt(15, 22)).toBe('0,0,0');
    expect(colorAt(14, 23)).toBe('0,0,0');
  });
  it('can be turned by a quarter', () => {
    const { init, command, fill, colorAt } = startScreen(items);
    init();
    fill(0, 0, WIDTH, HEIGHT, 0);
    command(0x36, [0xa0]);
    fill(300, 0, 5, 5, BLUE);
    expect(colorAt(WIDTH - 1, 300)).toBe('0,0,255');
  });
  it('shows a photo negative when it isn’t told how its glass works', () => {
    const { init, command, fill, colorAt } = startScreen(items);
    init();
    fill(0, 0, 5, 5, RED);
    command(0x20);
    expect(colorAt(0, 0)).toBe('0,255,255');
  });
  it('also hears code that switches the clock and the data itself', () => {
    const { init, fill, colorAt, bench } = startScreen(items, true);
    init();
    fill(3, 4, 2, 2, GREEN);
    expect(colorAt(4, 5)).toBe('0,255,0');
    expect(bench.notes).toEqual([]);
  });
  it('goes dark with a LOW on RST, and keeps its picture', () => {
    const { api, init, fill, colorAt } = startScreen(items);
    init();
    fill(0, 0, 5, 5, RED);
    api.write(RST, 0);
    expect(colorAt(0, 0)).toBe('dark');
    api.write(RST, 1);
    expect(colorAt(0, 0)).toBe('dark');
    init();
    expect(colorAt(0, 0)).toBe('255,0,0');
  });
  it('forgets its picture without power', () => {
    const { bench, init, colorAt } = startScreen(items);
    init();
    bench.items = without('screen-red');
    expect(colorAt(0, 0)).toBe('dark');
    expect(bench.reading('screen').light).toBe(0);
    bench.items = items;
    expect(colorAt(0, 0)).toBe('dark');
    expect(bench.reading('screen').light).toBeGreaterThan(0.9);
  });
  it('takes about 60 mA for its light', () => {
    const { bench } = startScreen(items);
    bench.delay(50);
    expect(bench.reading('screen').amps).toBeCloseTo(0.068, 2);
  });
  it('takes as long as a real wire', () => {
    const { api, send } = startScreen(items);
    const before = api.micros();
    send(Array.from({ length: 4000 }, () => 0));
    expect(api.micros() - before).toBeCloseTo(1001, -1);
  });
  it('takes several commands in one go', () => {
    const { api, command, send, fill, colorAt } = startScreen(items);
    command(0x3a, [0x55]);
    command(0x36, [0xc0]);
    api.write(CS, 0);
    api.write(DC, 0);
    send([0x11, 0x21, 0x29]);
    fill(0, 0, 5, 5, RED);
    expect(colorAt(0, 0)).toBe('255,0,0');
  });
  it('forgets half a byte when it is reset', () => {
    const on = [...without('screen-select'), wire('f24', 'f30')];
    const { api, init, fill, colorAt } = startScreen(on, true);
    for (const level of [1, 0, 1, 0, 1, 0]) api.write(SCK, level);
    api.write(RST, 0);
    api.passTime(1000);
    api.write(RST, 1);
    init();
    fill(0, 0, 5, 5, RED);
    expect(colorAt(0, 0)).toBe('255,0,0');
  });
  it('isn’t held up by a second one without power', () => {
    const second: Item = {
      ...items.find(({ id }) => id === 'screen')!,
      id: 'aaa',
      holes: [50, 51, 52, 53, 54, 55, 56].map(column => `j${column}`),
    };
    const shared = [0, 1, 2, 3, 4, 6].map(i => wire(`${'i'}${24 + i}`, `g${50 + i}`));
    const free = without('screen-data').concat(wire('j13', 'f27'));
    const { init, fill, colorAt, bench } = startScreen([second, ...free, ...shared]);
    init();
    fill(0, 0, 5, 5, RED);
    expect(colorAt(0, 0)).toBe('255,0,0');
    expect(bench.notes.join()).toMatch(/no power/);
  });
  it('doesn’t complain about RST when the program stops', () => {
    const { bench, init } = startScreen(items);
    init();
    bench.delay(500);
    bench.programs.stop('xiao');
    for (let i = 0; i < 60; i++) bench.frame();
    expect(bench.warnings()).toEqual([]);
    expect(bench.reading('screen').picture).toBeDefined();
  });
  it('doesn’t slow down the bench with its pulses', () => {
    const { bench, init, command } = startScreen(items);
    init();
    bench.delay(50);
    bench.steps = 0;
    for (let i = 0; i < 1000; i++) command(0x00);
    bench.delay(50);
    expect(bench.steps).toBeLessThan(40);
  });
});

describe('a screen that stays dark', () => {
  const noteFor = (on: Item[]) => {
    const { bench, init } = startScreen(on);
    init();
    bench.delay(50);
    return bench.notes.join('\n');
  };
  it('has no power', () => {
    expect(noteFor(without('screen-red'))).toMatch(/no power/);
  });
  it('has its clock and data swapped', () => {
    const on = [...without('screen-data', 'screen-clock'), wire('j13', 'h28'), wire('j15', 'i27')];
    expect(noteFor(on)).toMatch(
      /SCL and SDA are swapped.*Connect its SCL to D8 and its SDA to D10/,
    );
  });
  it('misses a wire', () => {
    expect(noteFor(without('screen-clock'))).toMatch(/Connect its SCL to D8/);
    expect(noteFor(without('screen-select'))).toMatch(/CS of the .* isn’t connected/);
    expect(noteFor(without('screen-dc'))).toMatch(/DC of the .* isn’t connected/);
  });
  it('is on another pin than in the code', () => {
    const on = [...without('screen-select'), wire('a10', 'f24')];
    expect(noteFor(on)).toMatch(/wired to D0, but your code doesn’t switch D0/);
  });
  it('is held in reset', () => {
    expect(noteFor([...without('screen-reset'), wire('h26', 'h30')])).toMatch(/RST is at LOW/);
  });
  it('has a loose RST, or a GND of its own', () => {
    expect(noteFor(without('screen-reset'))).toMatch(
      /RST of the .* isn’t connected.*may stay dark/,
    );
    const ownPower: Item[] = [
      { id: 'battery', part: 'battery-9v', holes: ['a50', 'a52'], rot: 0, props: { volts: 4.5 } },
      wire('b50', 'f29'),
      wire('b52', 'f30'),
    ];
    const on = [...without('screen-red', 'screen-black'), ...ownPower];
    expect(noteFor(on)).toMatch(/GND of the .* isn’t joined to the GND/);
    expect(noteFor(items)).toBe('');
  });
  it('isn’t what the code sends to', () => {
    const chip: Item = {
      id: 'chip',
      part: 'chip-74hc595',
      holes: EXAMPLES.flatMap(one => one.items).find(({ part }) => part === 'chip-74hc595')!.holes,
      rot: 0,
      props: {},
    };
    const leg = (id: string) =>
      chip.holes[partDef(chip.part)!.pins.findIndex(pin => pin.id === id)]!;
    const next = (hole: string) => `${hole[0] === 'e' ? 'd' : 'g'}${hole.slice(1)}`;
    const on = [items[0]!, chip, wire('j15', next(leg('SRCLK'))), wire('j13', next(leg('SER')))];
    expect(noteFor(on)).toMatch(/can’t get SPI in this app yet/);
  });
  it('isn’t there', () => {
    expect(noteFor(items.slice(0, 1))).toMatch(/no part on the board can listen/);
  });
  it('lost its pin to something else', () => {
    const { bench, api, init } = startScreen(items);
    api.setMode(MOSI, OUTPUT);
    init();
    expect(bench.notes.join()).toMatch(/SPI can’t use D10/);
  });
});
