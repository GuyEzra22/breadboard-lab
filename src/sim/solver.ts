// Finds the voltage at every point of a circuit, so that the current flowing in and out of each
// point balances. This is the "nodal analysis" that circuit simulators use.
// It knows nothing about boards or parts.
import { Equations, GROUND } from './equations';
import { Groups } from './groups';

export type Element = { id: string } & (
  | { kind: 'resistor'; a: string; b: string; ohms: number }
  /** Conducts from a to b. `volts` is the drop at `amps`. `series` is the resistance inside. */
  | { kind: 'diode'; a: string; b: string; volts: number; amps: number; series: number }
  /**
   * NPN. A current into the base lets `gain` times as much flow from collector to emitter.
   * `volts` is the drop from base to emitter at `amps` into the base.
   */
  | {
      kind: 'transistor';
      base: string;
      collector: string;
      emitter: string;
      gain: number;
      /** The gain when collector and emitter are swapped. */
      reverseGain: number;
      volts: number;
      amps: number;
      /** The resistance inside the base. */
      series: number;
    }
  /**
   * Current from a to b, made by the light of a lamp: a diode, given by its id. It is `share` times
   * the lamp's current. Only light passes between the two, so they can be in circuits that don't touch.
   */
  | { kind: 'light'; a: string; b: string; lamp: string; share: number }
  /** `ohms` is the resistance inside. */
  | { kind: 'capacitor'; a: string; b: string; farads: number; ohms: number }
  | { kind: 'battery'; plus: string; minus: string; volts: number; ohms: number }
  /** Turns a higher voltage into a steady lower one. It can't take current back in. */
  | {
      kind: 'regulator';
      input: string;
      output: string;
      ground: string;
      volts: number;
      /** How much higher the input must be than the output. */
      dropout: number;
      /** The most current it gives. */
      limit: number;
      /** The current it uses itself. */
      idle: number;
    }
);
type Diode = Extract<Element, { kind: 'diode' }>;
type DiodeCurve = Pick<Diode, 'volts' | 'amps' | 'series'>;
type Transistor = Extract<Element, { kind: 'transistor' }>;
type Light = Extract<Element, { kind: 'light' }>;
type Capacitor = Extract<Element, { kind: 'capacitor' }>;
type Regulator = Extract<Element, { kind: 'regulator' }>;

export type RegulatorState = 'steady' | 'low-input' | 'limit' | 'off';

export interface Solution {
  /** False when no stable answer was found. The app must say so instead of showing numbers. */
  ok: boolean;
  /** Voltage compared with the − side of the power source. Points with no path to a source are missing. */
  volts: Map<string, number>;
  /**
   * a to b, plus to minus through the outside circuit, input to output, or into the collector.
   * The current into a transistor's base is under its id plus "/base".
   */
  amps: Map<string, number>;
  states: Map<string, RegulatorState>;
  /** The voltage each capacitor holds at the end. */
  charges: Map<string, number>;
}

/** Says which piece of metal an end touches. Ends on the same metal are the same point. */
type NodeOf = (end: string) => string;

// Diodes
const DIODE_SLOPE = 2 * 0.02585; // volts; a typical LED's curve steepness at room temperature
const TRANSISTOR_SLOPE = 0.02585; // steeper: half of the above
/** From about this voltage on, a transistor's current grows very fast. */
const TRANSISTOR_STEEP_VOLTS = 0.6;
const DIODE_LEAK = 1e-9; // keeps points behind a dark diode defined

// Capacitors
/** A fully charged capacitor lets nothing through. This little bit keeps points behind it defined. */
const CAPACITOR_LEAK = 1e-9;
/** With less than this left in it, a capacitor can't power anything. */
const EMPTY_VOLTS = 1e-3;

// Regulators
const REGULATOR_OUTPUT_OHMS = 0.03;
const REGULATOR_DROPOUT_OHMS = 0.2;
const REGULATOR_BLEED_OHMS = 1e4;
const REGULATOR_WAKE_VOLTS = 1.5;

const SMALLEST_OHMS = 1e-4;

// Searching for the answer
const MAX_GUESSES = 200;
const MAX_REGULATOR_ROUNDS = 120;
const FINE_TOLERANCE = 1e-9;
/**
 * A point that hangs on by almost nothing, like the loose leg of an LED, never stops moving by a tiny
 * bit, because of rounding. From this guess on, it's enough that the guess fits the parts' curves.
 */
const LOOSEN_AFTER = 12;
/** How well it has to fit: a share of the current, plus a few amps too small to matter. */
const FIT = { share: 1e-5, amps: 1e-12 };
const HALVE_STEPS_AFTER = 80;
/** For the second try: conductance from every point to ground, from easy to solve down to none. */
const EASING_LEAKS = [1e-2, 1e-3, 1e-4, 1e-5, 1e-6, 1e-7, 1e-8, 1e-9, 0];

/** Current through a diode, and how fast that changes with voltage (its conductance). */
export function diodeCurrent(
  volts: number,
  diode: DiodeCurve,
  slope = DIODE_SLOPE,
): { amps: number; conductance: number } {
  const { series } = diode;
  const saturation = diode.amps / (Math.exp((diode.volts - diode.amps * series) / slope) - 1);
  if (volts <= 0) {
    const growth = Math.exp(volts / slope);
    return {
      amps: saturation * (growth - 1) + volts * DIODE_LEAK,
      conductance: (saturation / slope) * growth + DIODE_LEAK,
    };
  }

  // Newton's method on: slope * x + series * saturation * (e^x - 1) = volts.
  // Starting above the answer, it always walks down to it.
  let x = Math.min(volts / slope, Math.log(volts / (series * saturation) + 1));
  for (let guess = 0; guess < 60; guess++) {
    const growth = Math.exp(x);
    const error = slope * x + series * saturation * (growth - 1) - volts;
    const step = error / (slope + series * saturation * growth);
    x -= step;
    if (Math.abs(step) < 1e-13) break;
  }
  const amps = saturation * (Math.exp(x) - 1);
  return {
    amps: amps + volts * DIODE_LEAK,
    conductance: 1 / (series + slope / (amps + saturation)) + DIODE_LEAK,
  };
}

/**
 * A transistor acts like two diodes that start at the base (the Ebers-Moll model). The current
 * through each one pulls `gain` times as much along, from the opposite leg.
 */
function junctionsOf({ base, collector, emitter, ...values }: Transistor) {
  const { gain, reverseGain, volts, amps, series } = values;
  const share = gain / reverseGain;
  return [
    {
      side: 'emitter',
      base,
      end: emitter,
      opposite: collector,
      gain,
      diode: { volts, amps, series },
    },
    {
      side: 'collector',
      base,
      end: collector,
      opposite: emitter,
      gain: reverseGain,
      diode: { volts, amps: amps * share, series: series / share },
    },
  ];
}

/**
 * Keeps a guess for a transistor from jumping too far. Its current grows so steeply with voltage
 * that the search would otherwise overshoot, back and forth. Circuit simulators call this "pnjlim".
 */
function limitedGuess(volts: number, before: number): number {
  const isSmallStep = Math.abs(volts - before) <= 2 * TRANSISTOR_SLOPE;
  if (volts < TRANSISTOR_STEEP_VOLTS || isSmallStep) return volts;
  if (before <= 0) return TRANSISTOR_STEEP_VOLTS;
  const steps = 1 + (volts - before) / TRANSISTOR_SLOPE;
  return steps > 0 ? before + TRANSISTOR_SLOPE * Math.log(steps) : TRANSISTOR_STEEP_VOLTS;
}

function endsOf(element: Element): string[] {
  switch (element.kind) {
    case 'transistor':
      return [element.base, element.collector, element.emitter];
    case 'battery':
      return [element.plus, element.minus];
    case 'regulator':
      return [element.input, element.output, element.ground];
    default:
      return [element.a, element.b];
  }
}

/**
 * Finds the state of the circuit `seconds` after `before`. Only capacitors care about time. Without
 * it, they have had all the time they need to fill up.
 */
export function solve(
  elements: Element[],
  nodeOf: NodeOf,
  seconds = Infinity,
  before?: Solution,
): Solution {
  const chargeOf = ({ id }: Element) => before?.charges.get(id) ?? 0;
  const solution: Solution = {
    ok: true,
    volts: new Map(),
    amps: new Map(elements.map(element => [element.id, 0])),
    states: new Map(),
    charges: new Map(
      elements.flatMap(element =>
        element.kind === 'capacitor' ? [[element.id, chargeOf(element)] as const] : [],
      ),
    ),
  };

  // Circuits that don't touch are solved apart. Each one with a power source gets its own zero point.
  const groups = new Groups();
  for (const element of elements) {
    const [first, ...others] = endsOf(element).map(nodeOf);
    for (const other of others) groups.join(other, first!);
  }
  const groupOf = (end: string) => groups.find(nodeOf(end));

  const grounds = new Map<string, string>();
  /** A capacitor with something in it is a power source, also when nothing else is. */
  function minusOf(element: Element): string | null {
    if (element.kind === 'battery') return element.minus;
    const isCharged = element.kind === 'capacitor' && Math.abs(chargeOf(element)) > EMPTY_VOLTS;
    return isCharged ? element.b : null;
  }
  // Batteries first: next to one, a capacitor's − leg is not the zero point.
  const batteriesFirst = [...elements].sort(
    (a, b) => Number(b.kind === 'battery') - Number(a.kind === 'battery'),
  );
  for (const element of batteriesFirst) {
    const minus = minusOf(element);
    if (minus && !grounds.has(groupOf(minus))) grounds.set(groupOf(minus), nodeOf(minus));
  }

  // Circuits with light between them are still solved together, each with its own zero point.
  const lit = new Groups();
  const isPowered = (element: Element) => grounds.has(groupOf(endsOf(element)[0]!));
  const powered = elements.filter(isPowered);
  const byId = new Map(powered.map(element => [element.id, element]));
  for (const element of powered) {
    const lamp = element.kind === 'light' && byId.get(element.lamp);
    if (lamp) lit.join(groupOf(endsOf(lamp)[0]!), groupOf(element.a));
  }

  for (const together of new Set([...grounds.keys()].map(group => lit.find(group)))) {
    const isMember = (group: string) => lit.find(group) === together;
    const members = powered.filter(element => isMember(groupOf(endsOf(element)[0]!)));
    const zeros = new Set([...grounds].flatMap(([group, zero]) => (isMember(group) ? [zero] : [])));
    // Going on from the last answer is best. When that leads nowhere, a fresh start often works.
    const solved = [before, undefined]
      .map(start => new GroupSolver(members, nodeOf, zeros, seconds, chargeOf, start))
      .find(solver => solver.solve());
    if (solved) solved.writeTo(solution);
    else solution.ok = false;
  }
  return solution;
}

/** Solves one connected circuit, or a few with light between them. */
class GroupSolver {
  private names: string[];
  private pointOfName: Map<string, number>;
  private volts: Float64Array;
  private lamps: Map<string, Diode>;
  /** The last guess for each side of each transistor. */
  private junctionVolts = new Map<string, number>();
  private isLimiting = false;
  private isTipping = false;
  /** This transistor is kept off for now. */
  private heldOff: Transistor | null = null;
  private regulators: { element: Regulator; state: RegulatorState; load: number }[];

  constructor(
    private elements: Element[],
    private nodeOf: NodeOf,
    private grounds: ReadonlySet<string>,
    private seconds: number,
    private chargeOf: (capacitor: Capacitor) => number,
    private start?: Solution,
  ) {
    const nodes = new Set(elements.flatMap(element => endsOf(element).map(nodeOf)));
    for (const ground of grounds) nodes.delete(ground);
    this.names = [...nodes];
    this.pointOfName = new Map(this.names.map((name, i) => [name, i]));
    // A circuit with transistors can have more than one answer. The right one is close to the last.
    this.volts = Float64Array.from(this.names, name => start?.volts.get(name) ?? 0);
    this.lamps = new Map(
      elements.flatMap(element =>
        element.kind === 'diode' ? [[element.id, element] as const] : [],
      ),
    );
    this.regulators = elements
      .filter(element => element.kind === 'regulator')
      .map(element => {
        const state = start?.states.get(element.id) ?? 'off';
        const load = state === 'steady' ? Math.max(0, start!.amps.get(element.id)!) : 0;
        return { element, state, load };
      });
    for (const element of elements)
      if (element.kind === 'transistor' && start)
        for (const { side, base, end } of junctionsOf(element))
          this.junctionVolts.set(`${element.id}/${side}`, this.voltsBetween(base, end));
  }

  /**
   * A regulator behaves differently depending on its input and load. So: assume a state for each one,
   * solve, see which states no longer fit, and repeat until they all do.
   */
  solve(): boolean {
    for (let round = 0; round < MAX_REGULATOR_ROUNDS; round++) {
      if (!this.findVoltages() && !this.findVoltagesSlowly()) return false;
      if (this.isTipping) this.tipOver();
      if (this.updateRegulators()) return true;
    }
    return false;
  }

  writeTo(solution: Solution) {
    for (const ground of this.grounds) solution.volts.set(ground, 0);
    this.names.forEach((name, i) => solution.volts.set(name, this.volts[i]!));
    for (const element of this.elements) {
      if (element.kind === 'transistor') {
        const { base, collector } = this.transistorCurrents(element);
        solution.amps.set(element.id, collector);
        solution.amps.set(`${element.id}/base`, base);
      } else if (element.kind !== 'regulator')
        solution.amps.set(element.id, this.currentThrough(element));
      if (element.kind === 'capacitor')
        solution.charges.set(
          element.id,
          this.voltsBetween(element.a, element.b) - element.ohms * this.currentThrough(element),
        );
    }
    for (const regulator of this.regulators) {
      solution.amps.set(regulator.element.id, this.regulatorCurrent(regulator));
      solution.states.set(regulator.element.id, regulator.state);
    }
  }

  private pointOf(end: string) {
    return this.pointOfName.get(this.nodeOf(end)) ?? GROUND;
  }
  private voltsAt(end: string) {
    const point = this.pointOf(end);
    return point === GROUND ? 0 : this.volts[point]!;
  }
  private voltsBetween(a: string, b: string) {
    return this.voltsAt(a) - this.voltsAt(b);
  }

  private currentThrough(element: Exclude<Element, Regulator | Transistor>): number {
    switch (element.kind) {
      case 'resistor':
        return this.voltsBetween(element.a, element.b) / Math.max(element.ohms, SMALLEST_OHMS);
      case 'diode':
        return diodeCurrent(this.voltsBetween(element.a, element.b), element).amps;
      case 'light':
        return element.share * this.lampCurrent(element).amps;
      case 'capacitor':
        return (
          (this.voltsBetween(element.a, element.b) - this.heldVolts(element)) *
          this.capacitorConductance(element)
        );
      case 'battery':
        return (element.volts - this.voltsBetween(element.plus, element.minus)) / element.ohms;
    }
  }

  /** A lamp without power is dark. */
  private lampCurrent({ lamp: id }: Light) {
    const lamp = this.lamps.get(id);
    return lamp
      ? diodeCurrent(this.voltsBetween(lamp.a, lamp.b), lamp)
      : { amps: 0, conductance: 0 };
  }

  /**
   * Over a short time, a capacitor acts like a battery that holds its charge. The current that flows
   * in raises its voltage by seconds / farads per amp, just like a resistance does.
   */
  private capacitorConductance({ ohms, farads }: Capacitor): number {
    return this.seconds === Infinity ? CAPACITOR_LEAK : 1 / (ohms + this.seconds / farads);
  }

  /** After a long time, it no longer matters what a capacitor held at the start. */
  private heldVolts(capacitor: Capacitor): number {
    return this.seconds === Infinity ? 0 : this.chargeOf(capacitor);
  }

  private transistorCurrents(transistor: Transistor) {
    const [toEmitter, toCollector] = junctionsOf(transistor).map(({ base, end, diode }) => {
      return diodeCurrent(this.voltsBetween(base, end), diode, TRANSISTOR_SLOPE).amps;
    });
    return {
      base: toEmitter! + toCollector!,
      collector:
        transistor.gain * toEmitter! - transistor.reverseGain * toCollector! - toCollector!,
    };
  }

  /**
   * Newton's method: replace each diode by a straight line at the last guess, solve, and use the
   * answer as the next guess.
   */
  private findVoltages(leak = 0): boolean {
    for (let guess = 0; guess < MAX_GUESSES; guess++) {
      const equations = this.buildEquations(leak);
      const next = equations.solve();
      if (!next) return false;
      this.isTipping = equations.isTipping;

      let change = 0;
      next.forEach((volts, i) => {
        change = Math.max(change, Math.abs(volts - this.volts[i]!));
      });
      const isStill = change < FINE_TOLERANCE;
      const settled =
        !this.isLimiting && (isStill || (guess >= LOOSEN_AFTER && this.fitsCurves(next)));

      // If it keeps jumping between two guesses, take smaller steps.
      const halve = !settled && guess > HALVE_STEPS_AFTER;
      this.volts = halve ? next.map((volts, i) => (volts + this.volts[i]!) / 2) : next;
      if (settled) return true;
    }
    return false;
  }

  /** True when the straight lines used for this answer still match the diodes' real curves there. */
  private fitsCurves(next: Float64Array): boolean {
    const voltsAt = (end: string) => {
      const point = this.pointOf(end);
      return point === GROUND ? 0 : next[point]!;
    };
    const fits = (a: string, b: string, before: number, diode: DiodeCurve, slope?: number) => {
      const volts = voltsAt(a) - voltsAt(b);
      const line = diodeCurrent(before, diode, slope);
      const { amps } = diodeCurrent(volts, diode, slope);
      const error = Math.abs(line.amps + line.conductance * (volts - before) - amps);
      return error < FIT.amps + FIT.share * Math.abs(amps);
    };
    return this.elements.every(element => {
      if (element.kind === 'diode')
        return fits(element.a, element.b, this.voltsBetween(element.a, element.b), element);
      if (element.kind !== 'transistor' || element === this.heldOff) return true;
      return junctionsOf(element).every(({ side, base, end, diode }) => {
        const before = this.junctionVolts.get(`${element.id}/${side}`)!;
        return fits(base, end, before, diode, TRANSISTOR_SLOPE);
      });
    });
  }

  /**
   * For circuits where the guesses keep jumping around, like an LED on the edge of lighting up behind
   * a transistor. Solves an easier circuit first, and starts each harder one from the last answer.
   */
  private findVoltagesSlowly(): boolean {
    this.volts.fill(0);
    this.junctionVolts.clear();
    let isFound = false;
    for (const leak of EASING_LEAKS) isFound = this.findVoltages(leak);
    return isFound;
  }

  /**
   * Two transistors that switch each other can balance halfway on paper. A real circuit falls to one
   * side at once. So: keep one transistor off, solve, and go on from there. One that
   * was off already comes first, because it stays off for as long as it can.
   */
  private tipOver() {
    const balanced = this.volts;
    const baseAmps = ({ id }: Element) => this.start?.amps.get(`${id}/base`) ?? 0;
    const transistors = this.elements
      .filter(element => element.kind === 'transistor')
      .sort((a, b) => baseAmps(a) - baseAmps(b));
    for (const element of transistors) {
      this.heldOff = element;
      const isFound = this.findVoltages();
      this.heldOff = null;
      if (isFound && this.findVoltages() && !this.isTipping) return;
    }
    this.volts = balanced;
  }

  private buildEquations(leak: number): Equations {
    const equations = new Equations(this.names.length);
    if (leak) this.names.forEach((_, point) => equations.conduct(point, GROUND, leak));
    this.isLimiting = false;
    for (const element of this.elements) {
      if (element.kind === 'resistor') {
        const conductance = 1 / Math.max(element.ohms, SMALLEST_OHMS);
        equations.conduct(this.pointOf(element.a), this.pointOf(element.b), conductance);
      } else if (element.kind === 'capacitor') {
        const a = this.pointOf(element.a);
        const b = this.pointOf(element.b);
        const conductance = this.capacitorConductance(element);
        equations.conduct(a, b, conductance);
        equations.push(b, a, this.heldVolts(element) * conductance);
      } else if (element.kind === 'battery') {
        const plus = this.pointOf(element.plus);
        const minus = this.pointOf(element.minus);
        equations.conduct(plus, minus, 1 / element.ohms);
        equations.push(minus, plus, element.volts / element.ohms);
      } else if (element.kind === 'diode') {
        const a = this.pointOf(element.a);
        const b = this.pointOf(element.b);
        const volts = this.voltsBetween(element.a, element.b);
        const { amps, conductance } = diodeCurrent(volts, element);
        equations.conduct(a, b, conductance);
        equations.push(a, b, amps - conductance * volts);
      } else if (element.kind === 'light') {
        this.addLight(equations, element);
      } else if (element.kind === 'transistor' && element !== this.heldOff)
        this.addTransistor(equations, element);
    }
    for (const regulator of this.regulators) this.addRegulator(equations, regulator);
    return equations;
  }

  private addLight(equations: Equations, light: Light) {
    const lamp = this.lamps.get(light.lamp);
    if (!lamp) return;
    const [a, b] = [this.pointOf(light.a), this.pointOf(light.b)];
    const { amps, conductance } = this.lampCurrent(light);
    const fixed = amps - conductance * this.voltsBetween(lamp.a, lamp.b);
    equations.control(a, b, this.pointOf(lamp.a), this.pointOf(lamp.b), light.share * conductance);
    equations.push(a, b, light.share * fixed);
  }

  private addTransistor(equations: Equations, transistor: Transistor) {
    for (const { side, gain, diode, ...ends } of junctionsOf(transistor)) {
      const base = this.pointOf(ends.base);
      const end = this.pointOf(ends.end);
      const opposite = this.pointOf(ends.opposite);
      const wanted = this.voltsBetween(ends.base, ends.end);
      const key = `${transistor.id}/${side}`;
      const volts = limitedGuess(wanted, this.junctionVolts.get(key) ?? 0);
      this.junctionVolts.set(key, volts);
      if (volts !== wanted) this.isLimiting = true;
      const { amps, conductance } = diodeCurrent(volts, diode, TRANSISTOR_SLOPE);
      const fixed = amps - conductance * volts;
      equations.conduct(base, end, conductance);
      equations.push(base, end, fixed);
      equations.control(opposite, end, base, end, gain * conductance);
      equations.push(opposite, end, gain * fixed);
    }
  }

  private addRegulator(
    equations: Equations,
    { element, state, load }: (typeof this.regulators)[number],
  ) {
    const input = this.pointOf(element.input);
    const output = this.pointOf(element.output);
    const ground = this.pointOf(element.ground);
    equations.conduct(output, ground, 1 / REGULATOR_BLEED_OHMS);
    equations.conduct(input, ground, 1 / REGULATOR_BLEED_OHMS);
    if (state === 'off') return;

    equations.push(input, ground, element.idle);
    if (state === 'steady') {
      equations.conduct(output, ground, 1 / REGULATOR_OUTPUT_OHMS);
      equations.push(ground, output, element.volts / REGULATOR_OUTPUT_OHMS);
      equations.push(input, ground, load);
    } else if (state === 'low-input') {
      equations.conduct(input, output, 1 / REGULATOR_DROPOUT_OHMS);
      equations.push(output, input, element.dropout / REGULATOR_DROPOUT_OHMS);
    } else {
      equations.push(input, output, element.limit);
    }
  }

  private regulatorCurrent({ element, state }: (typeof this.regulators)[number]): number {
    switch (state) {
      case 'steady':
        return (
          (element.volts - this.voltsBetween(element.output, element.ground)) /
          REGULATOR_OUTPUT_OHMS
        );
      case 'low-input':
        return (
          (this.voltsBetween(element.input, element.output) - element.dropout) /
          REGULATOR_DROPOUT_OHMS
        );
      case 'limit':
        return element.limit;
      case 'off':
        return 0;
    }
  }

  /** Moves each regulator to the state that fits the voltages. Returns true when nothing changed. */
  private updateRegulators(): boolean {
    let settled = true;
    for (const regulator of this.regulators) {
      const amps = this.regulatorCurrent(regulator);
      const state = this.nextState(regulator, amps);
      const load = state === 'steady' ? Math.max(0, amps) : 0;
      if (state !== regulator.state || Math.abs(load - regulator.load) > 1e-9) settled = false;
      regulator.state = state;
      regulator.load = load;
    }
    return settled;
  }

  private nextState(
    { element, state }: (typeof this.regulators)[number],
    amps: number,
  ): RegulatorState {
    const inputVolts = this.voltsBetween(element.input, element.ground);
    const outputVolts = this.voltsBetween(element.output, element.ground);
    const reachable = Math.min(element.volts, inputVolts - element.dropout);
    const running = inputVolts >= element.volts + element.dropout ? 'steady' : 'low-input';

    if (state === 'off') {
      const canStart = inputVolts > REGULATOR_WAKE_VOLTS && outputVolts < reachable - 0.01;
      return canStart ? running : 'off';
    }
    if (state === 'limit') return outputVolts > reachable ? running : 'limit';
    if (amps < -1e-7) return 'off';
    if (amps > element.limit) return 'limit';
    if (state === 'steady') return running;
    return outputVolts > element.volts ? 'steady' : 'low-input';
  }
}
