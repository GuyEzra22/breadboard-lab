import { describe, expect, it } from 'vitest';
import { diodeCurrent, solve, type Element } from '../src/sim/solver';

const same = (x: string) => x;
const R = (id: string, a: string, b: string, ohms: number): Element => ({
  id,
  kind: 'resistor',
  a,
  b,
  ohms,
});
const B = (volts: number, ohms = 1e-3): Element => ({
  id: 'v',
  kind: 'battery',
  plus: '+',
  minus: '0',
  volts,
  ohms,
});
const D = (id: string, a: string, b: string, volts = 2): Element => ({
  id,
  kind: 'diode',
  a,
  b,
  volts,
  amps: 0.0136,
  series: 6,
});
const reg = (input = '+', volts = 5): Element => ({
  id: 'reg',
  kind: 'regulator',
  input,
  output: 'out',
  ground: '0',
  volts,
  dropout: 1.1,
  limit: 1.1,
  idle: 0.005,
});

describe('the solver, against answers worked out by hand', () => {
  it('Ohm’s law', () => {
    const s = solve([B(9), R('r', '+', '0', 1000)], same);
    expect(s.amps.get('r')).toBeCloseTo(0.009, 6);
    expect(s.amps.get('v')).toBeCloseTo(0.009, 6);
  });
  it('a divider and a parallel pair', () => {
    const s = solve(
      [B(10), R('a', '+', 'm', 1000), R('b', 'm', '0', 2000), R('c', 'm', '0', 2000)],
      same,
    );
    expect(s.volts.get('m')).toBeCloseTo(5, 4);
  });
  it('an unbalanced bridge, which can’t be simplified to series and parallel', () => {
    const s = solve(
      [
        B(10, 1e-4),
        R('1', '+', 'l', 100),
        R('2', '+', 'r', 200),
        R('3', 'l', '0', 300),
        R('4', 'r', '0', 100),
        R('5', 'l', 'r', 150),
      ],
      same,
    );
    // Solved by hand: (1/100+1/300+1/150)L - R/150 = 0.1 and (1/200+1/100+1/150)R - L/150 = 0.05
    const a = 1 / 100 + 1 / 300 + 1 / 150;
    const d = 1 / 200 + 1 / 100 + 1 / 150;
    const m = 1 / 150;
    const det = a * d - m * m;
    expect(s.volts.get('l')).toBeCloseTo((0.1 * d + 0.05 * m) / det, 3);
    expect(s.volts.get('r')).toBeCloseTo((0.05 * a + 0.1 * m) / det, 3);
  });
  it('the diode passes through its rated point and blocks backwards', () => {
    expect(diodeCurrent(2, { volts: 2, amps: 0.0136, series: 6 }).amps).toBeCloseTo(0.0136, 6);
    expect(Math.abs(diodeCurrent(-5, { volts: 2, amps: 0.0136, series: 6 }).amps)).toBeLessThan(
      1e-7,
    );
    for (const v of [0.5, 1.5, 1.9, 2.5, 5]) {
      // the slope matches the curve
      const h = 1e-5;
      const slope =
        (diodeCurrent(v + h, { volts: 2, amps: 0.0136, series: 6 }).amps -
          diodeCurrent(v - h, { volts: 2, amps: 0.0136, series: 6 }).amps) /
        (2 * h);
      expect(
        diodeCurrent(v, { volts: 2, amps: 0.0136, series: 6 }).conductance / slope,
      ).toBeCloseTo(1, 3);
    }
  });
  it('points with no source have no voltage', () => {
    const s = solve([B(9), R('r', '+', '0', 1000), R('x', 'p', 'q', 100)], same);
    expect(s.volts.has('p')).toBe(false);
    expect(s.amps.get('x')).toBe(0);
  });
  it('gives the same drop to two LEDs in a row', () => {
    const s = solve([B(9), R('r', '+', 'a', 330), D('1', 'a', 'b'), D('2', 'b', '0')], same);
    expect(s.volts.get('a')).toBeCloseTo(2 * s.volts.get('b')!, 4);
    expect(s.amps.get('1')).toBeCloseTo(s.amps.get('r')!, 6);
  });
});

describe('the voltage regulator', () => {
  it('holds 5V and passes its load on to the battery', () => {
    const s = solve([B(9, 1.7), reg(), R('r', 'out', '0', 100)], same);
    expect(s.volts.get('out')).toBeCloseTo(5, 2);
    expect(s.amps.get('v')).toBeCloseTo(0.05 + 0.005, 2);
  });
  it('sags when the input is too low, limits a short, and never sucks current in', () => {
    const low = solve([B(5.5), reg(), R('r', 'out', '0', 1000)], same);
    expect(low.states.get('reg')).toBe('low-input');
    expect(low.volts.get('out')).toBeCloseTo(4.4, 1);
    const short = solve([B(9, 0.2), reg(), R('r', 'out', '0', 0.02)], same);
    expect(short.states.get('reg')).toBe('limit');
    expect(short.amps.get('r')).toBeCloseTo(1.1, 2);
    const pushed = solve(
      [B(9), reg('+', 3.3), R('r', '+', 'out', 10), R('s', 'out', '0', 1000)],
      same,
    );
    expect(pushed.ok).toBe(true);
    expect(pushed.amps.get('reg')).toBe(0);
    expect(pushed.volts.get('out')).toBeGreaterThan(8);
  });
});

it('current in equals current out at every point, in 2000 random circuits', () => {
  let seed = 7;
  const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  for (let k = 0; k < 2000; k++) {
    const points = ['+', '0', 'out', 'a', 'b', 'c', 'd', 'e'];
    const pick = () => points[Math.floor(rnd() * points.length)]!;
    const els: Element[] = [B(9, 1.7), reg('+', rnd() < 0.5 ? 5 : 3.3)];
    for (let i = 0; i < 3 + rnd() * 12; i++) {
      const a = pick();
      const b = pick();
      if (a !== b)
        els.push(
          rnd() < 0.35
            ? D(`d${i}`, a, b, rnd() < 0.5 ? 2 : 3.1)
            : R(`r${i}`, a, b, 10 ** (rnd() * 8 - 2)),
        );
    }
    const s = solve(els, same);
    expect(s.ok, `circuit ${k}: ${JSON.stringify(els)}`).toBe(true);
    for (const n of s.volts.keys()) {
      if (n === '0' || n === '+' || n === 'out') continue;
      const sum = els.reduce(
        (t, element) =>
          element.kind === 'resistor' || element.kind === 'diode'
            ? t +
              (element.a === n ? s.amps.get(element.id)! : 0) -
              (element.b === n ? s.amps.get(element.id)! : 0)
            : t,
        0,
      );
      expect(Math.abs(sum), `circuit ${k} point ${n}`).toBeLessThan(1e-6);
    }
  }
});
