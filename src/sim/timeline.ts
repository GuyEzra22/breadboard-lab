// Remembers what happened a moment ago, so that the simulation can go on from there.
import type { FindPart, Item } from '../board/circuit';
import { Average, phasesOf } from './average';
import { deliver, type Delivery, type WireMessage } from './bus';
import type { PinStates, Warning } from './model';
import { dangerFirst, simulate, type Conditions, type Moment, type Simulation } from './simulate';
import { SpiBus, type Signal } from './spi';

/** How far a change moves time ahead, in seconds. Too short to notice. */
const MOMENT = 0.004;
/**
 * An empty capacitor takes a short burst of current, and code can't switch two pins at the very same
 * time. That's normal and harms nothing, so while things change or code runs, a problem only counts
 * once it has lasted this many seconds.
 */
const BURST_SECONDS = 0.25;
/**
 * In a blinking circuit, a problem comes and goes. Its time adds up over the blinks, and fades this
 * many times slower while the problem is away.
 */
const FADING = 5;
/**
 * How long one round of a dimmed pin takes here, in seconds. A real one is shorter, but that only makes
 * a difference for a capacitor, and each round is more work.
 */
const LONGEST_ROUND = 0.004;

interface Problem {
  warning: Warning;
  /** How long it has been true, up to BURST_SECONDS. */
  seconds: number;
  /** Once shown, it stays until it has faded away, so that it doesn't blink too. */
  isShown: boolean;
}

export class Timeline {
  private before?: Moment;
  private isChanging = false;
  private items: Item[] = [];
  private conditions: Conditions = {};
  private problems = new Map<string, Problem>();
  /** By the board that sends. They only fit the circuit that they were made for. */
  private buses = { items: this.items, split: false, byBoard: new Map<string, SpiBus>() };

  constructor(private find: FindPart) {}

  /** Empties every capacitor and chip. */
  reset() {
    this.before = undefined;
    this.problems.clear();
  }

  next(items: Item[], conditions: Conditions, seconds = MOMENT): Simulation {
    this.conditions = conditions;
    const phases = phasesOf(conditions.pins);
    const rounds = phases.length > 1 && this.isChanging ? Math.ceil(seconds / LONGEST_ROUND) : 1;
    const average = new Average();
    let last: Simulation[] = [];
    for (let round = 0; round < rounds; round++) {
      last = phases.map(({ phase, share }) => {
        const time = (seconds * share) / rounds;
        const { before } = this;
        const sim = simulate(items, this.find, { ...conditions, phase, before, seconds: time });
        this.before = sim.moment;
        average.add(sim, time);
        return sim;
      });
      this.isChanging = last.some(sim => sim.isChanging);
      // Each pulse of a dimmed pin does its harm, however short it is. So a problem in one phase counts
      // for the whole round.
      const found = new Map(last.flatMap(sim => sim.warnings).map(one => [one.id, one]));
      this.count([...found.values()], items, conditions, seconds / rounds);
    }
    const shown = [...this.problems.values()].filter(({ isShown }) => isShown);
    return {
      ...average.result()!,
      phases: last.flatMap(sim => sim.phases),
      warnings: dangerFirst(shown.map(({ warning }) => warning)),
    };
  }

  /** Brings a message from the code of one item to the chips it is wired to. */
  deliver(from: string, message: WireMessage): Delivery {
    const { items, find, conditions, before } = this;
    const { memory, ...delivery } = deliver(items, find, { ...conditions, before }, from, message);
    if (memory && before)
      this.before = { ...before, memories: new Map([...before.memories, memory]) };
    return delivery;
  }

  /** Brings what code does with a pin, or sends over SPI, to the chips. Gives back what goes wrong. */
  hear(from: string, signal: Signal, pins: PinStates): string | undefined {
    return this.busOf(from).hear(signal, pins, this.before);
  }
  /** True when only such chips notice a change of this leg. */
  isQuiet(from: string, leg: string): boolean {
    return this.busOf(from).isQuiet(leg);
  }
  private busOf(board: string): SpiBus {
    const { items, find, conditions } = this;
    const { split = false } = conditions;
    if (items !== this.buses.items || split !== this.buses.split)
      this.buses = { items, split, byBoard: new Map() };
    const { byBoard } = this.buses;
    const bus = byBoard.get(board) ?? new SpiBus(items, find, split, board);
    byBoard.set(board, bus);
    return bus;
  }

  private count(warnings: Warning[], items: Item[], conditions: Conditions, seconds: number) {
    // After an edit, or once all is still, what isn't true now is solved. With code running, nothing is
    // still: a problem can come back with every blink.
    const isStill = !this.isChanging && !conditions.pins?.size;
    if (items !== this.items || isStill) this.keepOnly(warnings);
    else this.fade(warnings, seconds);
    this.items = items;
    for (const warning of warnings) {
      const age = (this.problems.get(warning.id)?.seconds ?? 0) + seconds;
      const total = isStill ? BURST_SECONDS : Math.min(age, BURST_SECONDS);
      const isShown = total >= BURST_SECONDS || !!this.problems.get(warning.id)?.isShown;
      this.problems.set(warning.id, { warning, seconds: total, isShown });
    }
  }

  /** Forgets the other problems, and takes over the order of these. */
  private keepOnly(warnings: Warning[]) {
    const kept = warnings.flatMap(({ id }) => {
      const problem = this.problems.get(id);
      return problem ? [[id, problem] as const] : [];
    });
    this.problems = new Map(kept);
  }

  private fade(warnings: Warning[], seconds: number) {
    const isTrue = new Set(warnings.map(({ id }) => id));
    for (const [id, problem] of this.problems) {
      if (isTrue.has(id)) continue;
      problem.seconds -= seconds / FADING;
      if (problem.seconds <= 0) this.problems.delete(id);
    }
  }
}
