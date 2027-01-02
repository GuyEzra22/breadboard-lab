import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Item } from '../src/board/circuit';
import { around, type Direction } from '../src/board/turn';
import { EXAMPLES } from '../src/board/examples';
import { librariesFor } from '../src/code/library-files';
import { partDef } from '../src/parts';
import { start } from './bench';

const [SDA, SCL] = [5, 6];
const CLOCK = 100_000;
const POWER = 0x6b;
const ACCEL = 0x3b;
const GYRO = 0x43;
const NO_ANSWER = 2;
/** Where the sensor's axes point on the board: X to the back, and Y to the left. */
const SENSOR_X: Direction = [0, 0, -1];
const SENSOR_Y: Direction = [-1, 0, 0];
const UP: Direction = [0, 1, 0];

const { items } = EXAMPLES.find(({ name }) => name === 'Tilt sensor')!;
const without = (...ids: string[]) => items.filter(({ id }) => !ids.includes(id));
const wire = (from: string, to: string): Item => ({
  id: `${from}-${to}`,
  part: 'jumper-wires',
  holes: [from, to],
  rot: 0,
  props: partDef('jumper-wires')!.props ?? {},
});

function startWire(on: Item[], address = 0x68) {
  const bench = start(on);
  const { api } = bench;
  api.i2cPins(SDA, SCL, true);
  const send = (bytes: number[], answerLength = 0) =>
    api.i2c({ sda: SDA, scl: SCL, address, bytes: Uint8Array.from(bytes), answerLength }, CLOCK);
  /** Numbers of two bytes each, like the sensor's axes. */
  const numbers = (register: number, count: number) => {
    const bytes = send([register], count * 2) as Uint8Array;
    return Array.from({ length: count }, (_, i) =>
      new DataView(bytes.buffer, bytes.byteOffset).getInt16(i * 2),
    );
  };
  return { bench, api, send, numbers };
}
afterEach(() => vi.restoreAllMocks());

describe('the motion sensor', () => {
  it('says who it is, and sleeps until code wakes it up', () => {
    const { send, numbers } = startWire(items);
    expect(send([0x75], 1)).toEqual(Uint8Array.of(0x68));
    expect(numbers(ACCEL, 3)).toEqual([0, 0, 0]);
    send([POWER, 0]);
    expect(numbers(ACCEL, 3)[2]! / 16384).toBeCloseTo(1, 1);
  });
  it('feels on each axis how it is tilted', () => {
    const { bench, send, numbers } = startWire(items);
    send([POWER, 0]);
    const felt = () => numbers(ACCEL, 3).map(steps => Math.round(steps / 1638.4) / 10 + 0);
    bench.turn = around(SENSOR_X, 90);
    bench.delay(1000);
    expect(felt()).toEqual([0, 1, 0]);
    bench.turn = around(SENSOR_Y, 90);
    bench.delay(1000);
    expect(felt()).toEqual([-1, 0, 0]);
  });
  it('feels it on other axes when it stands the other way round on the board', () => {
    const around180 = items.map(item => (item.part === 'mpu6050' ? { ...item, rot: 2 } : item));
    const { bench, send, numbers } = startWire(around180);
    send([POWER, 0]);
    bench.turn = around(SENSOR_X, 90);
    bench.delay(1000);
    expect(numbers(ACCEL, 3)[1]! / 16384).toBeCloseTo(-1, 1);
  });
  it('feels a turn only while it lasts', () => {
    const { bench, send, numbers } = startWire(items);
    send([POWER, 0]);
    bench.turn = around(UP, 20);
    bench.delay(30);
    expect(numbers(GYRO, 3)[2]! / 131).toBeGreaterThan(50);
    bench.delay(1000);
    expect(Math.abs(numbers(GYRO, 3)[2]! / 131)).toBeLessThan(1);
  });
  it('gives smaller numbers in a wider range, and forgets that in a reset', () => {
    const { send, numbers } = startWire(items);
    send([POWER, 0]);
    send([0x1c, 3 << 3]);
    expect(numbers(ACCEL, 3)[2]! / 2048).toBeCloseTo(1, 1);
    send([POWER, 0x80]);
    expect(send([0x1c], 1)).toEqual(Uint8Array.of(0));
    expect(send([POWER], 1)).toEqual(Uint8Array.of(0x40));
  });
  it('measures the temperature', () => {
    const cold = items.map(item =>
      item.part === 'mpu6050' ? { ...item, props: { celsius: -10 } } : item,
    );
    const { send, numbers } = startWire(cold);
    send([POWER, 0]);
    expect(numbers(0x41, 1)[0]! / 340 + 36.53).toBeCloseTo(-10, 1);
  });
  it('has another address with AD0 at 3.3V', () => {
    const on = [...items, wire('b22', 'b28')];
    expect(startWire(on, 0x69).send([0x75], 1)).toEqual(Uint8Array.of(0x68));
    const { bench, send } = startWire(on, 0x68);
    expect(send([])).toBe(NO_ANSWER);
    expect(bench.notes).toEqual([]);
  });
  it('loses its settings with its power', () => {
    const { bench, send } = startWire(items);
    send([POWER, 0]);
    bench.items = without('sensor-red');
    bench.delay(50);
    expect(send([])).toBe(NO_ANSWER);
    bench.items = items;
    bench.delay(50);
    expect(send([POWER], 1)).toEqual(Uint8Array.of(0x40));
  });
  it('takes as long as the real wires', () => {
    const { api, send } = startWire(items);
    const before = api.micros();
    send([ACCEL], 14);
    expect(api.micros() - before).toBeCloseTo(17 * 9 * 10, -2);
  });
});

describe('a sensor that doesn’t answer', () => {
  const noteFor = (on: Item[]) => {
    const { bench, send } = startWire(on);
    expect(send([])).toBe(NO_ANSWER);
    return bench.notes.join();
  };
  it('has no power', () => {
    expect(noteFor(without('sensor-red'))).toMatch(/no power/);
    expect(noteFor(without('sensor-black'))).toMatch(/no power/);
  });
  it('has its two wires swapped', () => {
    const swapped = [...without('sensor-clock', 'sensor-data'), wire('a15', 'b25')];
    expect(noteFor([...swapped, wire('a14', 'b24')])).toMatch(/swapped/);
  });
  it('misses a wire', () => {
    expect(noteFor(without('sensor-data'))).toMatch(/Connect its SDA to D4/);
  });
  it('has a wire that is held at −', () => {
    expect(noteFor([...items, wire('c25', 'c23')])).toMatch(/pulls D4 down/);
  });
  it('isn’t there', () => {
    expect(noteFor(items.slice(0, 1))).toMatch(/no part on the board/);
  });
  it('lost its pin to something else', () => {
    const { bench, api, send } = startWire(items);
    api.setMode(SDA, 3);
    expect(send([])).toBe(4);
    expect(bench.notes.join()).toMatch(/Wire can’t use D4/);
  });
});

describe('libraries', () => {
  const namesFor = (code: string, others = {}) =>
    librariesFor({ 'sketch.ino': code, ...others }).map(({ name }) => name);
  it('come with the libraries that they need themselves', () => {
    expect(namesFor('#include <Wire.h>')).toEqual(['Wire']);
    expect(namesFor('#include <Adafruit_MPU6050.h>')).toEqual([
      'Adafruit_BusIO',
      'Adafruit_MPU6050',
      'Adafruit_Sensor',
      'SPI',
      'Wire',
    ]);
  });
  it('give way to a file of the person with the same name', () => {
    expect(namesFor('#include "Wire.h"', { 'Wire.h': '' })).toEqual([]);
  });
});
