// Solves a circuit: finds the voltage at every point so that the current flowing in and out of each point balances.
// This is the "nodal analysis" that circuit simulators use. It knows nothing about boards or parts.

export type Element = { id: string } & (
  | { kind: 'resistor'; a: string; b: string; ohms: number }
  /** Conducts from a to b. `volts` is the drop at `amps`. `series` is the resistance inside. */
  | { kind: 'diode'; a: string; b: string; volts: number; amps: number; series: number }
  | { kind: 'battery'; plus: string; minus: string; volts: number; ohms: number }
  /** Turns a higher voltage into a steady lower one. It can't take current back in. */
  | {
      kind: 'regulator';
      input: string;
      output: string;
      ground: string;
      volts: number;
      dropout: number;
      limit: number;
      idle: number;
    }
);

export type RegulatorState = 'steady' | 'low-input' | 'limit' | 'off';
export interface Solution {
  /** False when no stable answer was found. The app must say so instead of showing numbers. */
  ok: boolean;
  /** Voltage compared with the − side of the power source. Points with no path to a source are missing. */
  volts: Map<string, number>;
  /** a to b, plus to minus through the outside circuit, or input to output. */
  amps: Map<string, number>;
  states: Map<string, RegulatorState>;
}

const SLOPE = 2 * 0.02585; // a typical LED's curve steepness at room temperature, in volts
const LEAK = 1e-9; // keeps points behind a dark diode defined
const OUT_OHMS = 0.03;
const DROP_OHMS = 0.2;
const BLEED = 1e4;

/** Current through a diode with a resistance inside, and how fast it changes with voltage. */
export function diodeCurrent(
  v: number,
  volts: number,
  amps: number,
  series: number,
): { i: number; g: number } {
  const is = amps / (Math.exp((volts - amps * series) / SLOPE) - 1);
  if (v <= 0)
    return {
      i: is * (Math.exp(v / SLOPE) - 1) + v * LEAK,
      g: (is / SLOPE) * Math.exp(v / SLOPE) + LEAK,
    };
  // Solve SLOPE*x + series*is*(e^x - 1) = v. Starting above the answer, this always walks down to it.
  let x = Math.min(v / SLOPE, Math.log(v / (series * is) + 1));
  for (let n = 0; n < 60; n++) {
    const e = Math.exp(x);
    const step = (SLOPE * x + series * is * (e - 1) - v) / (SLOPE + series * is * e);
    x -= step;
    if (Math.abs(step) < 1e-13) break;
  }
  const i = is * (Math.exp(x) - 1);
  return { i: i + v * LEAK, g: 1 / (series + SLOPE / (i + is)) + LEAK };
}

/** Solves A x = b in place. Returns false when there is no single answer. */
function gauss(A: Float64Array[], b: Float64Array): boolean {
  const n = b.length;
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(A[r]![c]!) > Math.abs(A[p]![c]!)) p = r;
    if (Math.abs(A[p]![c]!) < 1e-15) return false;
    [A[c], A[p]] = [A[p]!, A[c]!];
    [b[c], b[p]] = [b[p]!, b[c]!];
    const top = A[c]!;
    for (let r = c + 1; r < n; r++) {
      const row = A[r]!;
      const f = row[c]! / top[c]!;
      if (!f) continue;
      for (let k = c; k < n; k++) row[k]! -= f * top[k]!;
      b[r]! -= f * b[c]!;
    }
  }
  for (let r = n - 1; r >= 0; r--) {
    let s = b[r]!;
    for (let k = r + 1; k < n; k++) s -= A[r]![k]! * b[k]!;
    b[r] = s / A[r]![r]!;
  }
  return b.every(Number.isFinite);
}

const ends = (e: Element) =>
  e.kind === 'battery'
    ? [e.plus, e.minus]
    : e.kind === 'regulator'
      ? [e.input, e.output, e.ground]
      : [e.a, e.b];

/** `nodeOf` says which piece of metal each end touches. Ends on the same metal are the same point. */
export function solve(elements: Element[], nodeOf: (end: string) => string): Solution {
  const out: Solution = { ok: true, volts: new Map(), amps: new Map(), states: new Map() };
  for (const e of elements) out.amps.set(e.id, 0);

  // Split into separate circuits. Each one with a power source gets its own zero point.
  const parent = new Map<string, string>();
  const root = (n: string): string => {
    const p = parent.get(n) ?? n;
    if (p === n) return n;
    const r = root(p);
    parent.set(n, r);
    return r;
  };
  for (const e of elements) {
    const ns = ends(e).map(nodeOf);
    for (const n of ns) {
      if (!parent.has(n)) parent.set(n, n);
      parent.set(root(n), root(ns[0]!));
    }
  }
  const zero = new Map<string, string>();
  for (const e of elements)
    if (e.kind === 'battery' && !zero.has(root(nodeOf(e.minus))))
      zero.set(root(nodeOf(e.minus)), nodeOf(e.minus));

  for (const [group, ground] of zero) {
    const mine = elements.filter(e => root(nodeOf(ends(e)[0]!)) === group);
    if (!solveGroup(mine, nodeOf, ground, out)) out.ok = false;
  }
  return out;
}

function solveGroup(
  elements: Element[],
  nodeOf: (end: string) => string,
  ground: string,
  out: Solution,
): boolean {
  const names = [...new Set(elements.flatMap(e => ends(e).map(nodeOf)))].filter(n => n !== ground);
  const index = new Map(names.map((n, i) => [n, i]));
  const at = (end: string) => index.get(nodeOf(end)) ?? -1;
  const n = names.length;
  let x = new Float64Array(n);
  const V = (i: number) => (i < 0 ? 0 : x[i]!);
  type Regulator = Extract<Element, { kind: 'regulator' }>;
  const regs = elements
    .filter((e): e is Regulator => e.kind === 'regulator')
    .map(e => ({ e, state: 'off' as RegulatorState, load: 0 }));

  const regAmps = (r: (typeof regs)[number]) => {
    const i = V(at(r.e.input));
    const o = V(at(r.e.output));
    const g = V(at(r.e.ground));
    return r.state === 'steady'
      ? (r.e.volts - (o - g)) / OUT_OHMS
      : r.state === 'low-input'
        ? (i - o - r.e.dropout) / DROP_OHMS
        : r.state === 'limit'
          ? r.e.limit
          : 0;
  };

  function newton(): boolean {
    for (let round = 0; round < 200; round++) {
      const A = Array.from({ length: n }, () => new Float64Array(n));
      const b = new Float64Array(n);
      const conduct = (p: number, q: number, g: number) => {
        if (p >= 0) {
          A[p]![p]! += g;
          if (q >= 0) A[p]![q]! -= g;
        }
        if (q >= 0) {
          A[q]![q]! += g;
          if (p >= 0) A[q]![p]! -= g;
        }
      };
      /** A fixed current leaving p and entering q. */
      const push = (p: number, q: number, i: number) => {
        if (p >= 0) b[p]! -= i;
        if (q >= 0) b[q]! += i;
      };
      for (const e of elements) {
        if (e.kind === 'resistor') conduct(at(e.a), at(e.b), 1 / Math.max(e.ohms, 1e-4));
        else if (e.kind === 'battery') {
          conduct(at(e.plus), at(e.minus), 1 / e.ohms);
          push(at(e.minus), at(e.plus), e.volts / e.ohms);
        } else if (e.kind === 'diode') {
          const p = at(e.a);
          const q = at(e.b);
          const v = V(p) - V(q);
          const { i, g } = diodeCurrent(v, e.volts, e.amps, e.series);
          conduct(p, q, g);
          push(p, q, i - g * v);
        }
      }
      for (const r of regs) {
        const i = at(r.e.input);
        const o = at(r.e.output);
        const g = at(r.e.ground);
        conduct(o, g, 1 / BLEED);
        conduct(i, g, 1 / BLEED);
        if (r.state === 'off') continue;
        push(i, g, r.e.idle);
        if (r.state === 'steady') {
          conduct(o, g, 1 / OUT_OHMS);
          push(g, o, r.e.volts / OUT_OHMS);
          push(i, g, r.load);
        } else if (r.state === 'low-input') {
          conduct(i, o, 1 / DROP_OHMS);
          push(o, i, r.e.dropout / DROP_OHMS);
        } else push(i, o, r.e.limit);
      }
      if (!gauss(A, b)) return false;
      let change = 0;
      for (let k = 0; k < n; k++) change = Math.max(change, Math.abs(b[k]! - x[k]!));
      // Points that hang on by almost nothing only settle to within rounding noise, a few millionths of a volt.
      if (change < (round < 40 ? 1e-9 : 1e-5)) {
        x = b;
        return true;
      }
      // If it keeps jumping between two guesses, take smaller steps.
      if (round > 80) for (let k = 0; k < n; k++) b[k] = (b[k]! + x[k]!) / 2;
      x = b;
    }
    return false;
  }

  let ok = false;
  for (let round = 0; round < 120; round++) {
    if (!newton()) return false;
    let settled = true;
    for (const r of regs) {
      const vin = V(at(r.e.input)) - V(at(r.e.ground));
      const vout = V(at(r.e.output)) - V(at(r.e.ground));
      const i = regAmps(r);
      const enough = vin >= r.e.volts + r.e.dropout;
      const was = r.state;
      if (was === 'off') {
        if (vin > 1.5 && vout < Math.min(r.e.volts, vin - r.e.dropout) - 0.01)
          r.state = enough ? 'steady' : 'low-input';
      } else if (was === 'limit') {
        if (vout > Math.min(r.e.volts, vin - r.e.dropout))
          r.state = enough ? 'steady' : 'low-input';
      } else if (i < -1e-7) r.state = 'off';
      else if (i > r.e.limit) r.state = 'limit';
      else if (was === 'steady' && !enough) r.state = 'low-input';
      else if (was === 'low-input' && vout > r.e.volts) r.state = 'steady';
      const load = r.state === 'steady' ? Math.max(0, i) : 0;
      if (r.state !== was || Math.abs(load - r.load) > 1e-9) settled = false;
      r.load = load;
    }
    if (settled) {
      ok = true;
      break;
    }
  }
  if (!ok) return false;

  out.volts.set(ground, 0);
  names.forEach((name, i) => out.volts.set(name, x[i]!));
  for (const e of elements) {
    const v = (p: string, q: string) => V(at(p)) - V(at(q));
    if (e.kind === 'resistor') out.amps.set(e.id, v(e.a, e.b) / Math.max(e.ohms, 1e-4));
    if (e.kind === 'diode')
      out.amps.set(e.id, diodeCurrent(v(e.a, e.b), e.volts, e.amps, e.series).i);
    if (e.kind === 'battery') out.amps.set(e.id, (e.volts - v(e.plus, e.minus)) / e.ohms);
  }
  for (const r of regs) {
    out.amps.set(r.e.id, regAmps(r));
    out.states.set(r.e.id, r.state);
  }
  return true;
}
