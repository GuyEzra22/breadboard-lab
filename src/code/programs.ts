// Runs the clock that all programs and the circuit share. Each change of a pin reaches the circuit at its
// own time, also when many come within one frame.
import type { ControllerDef } from '../parts/types';
import type { PinState, PinStates } from '../sim/model';
import type { Delivery, WireMessage } from '../sim/bus';
import { legVolts, type Simulation } from '../sim/simulate';
import type { Signal } from '../sim/spi';
import { Link, type Change } from './link';

/** The most time one frame may spend on the circuit, in milliseconds. After that, the bench runs slower. */
const MAX_WORK_MS = 9;
/** What it may take on top of that to get to the end of the frame, when a program holds it up. */
const MAX_EXTRA_MS = 3;
/** How far ahead a program may run, in microseconds. A bit more than one frame. */
const SHORTEST_LEAD = 20_000;
const LONGEST_LEAD = 60_000;
/**
 * After an answer, a program often asks again within microseconds. It's worth waiting this long for it,
 * in milliseconds, instead of leaving it for the next frame. The app stands still meanwhile.
 */
const LONGEST_LOOK_MS = 1;
const MOST_LOOKS = 10_000;
/** A program that says nothing for this long, in milliseconds, is busy thinking. Time goes on without it. */
const SILENT_MS = 100;

/** The circuit, right after some time has passed. */
export interface Bench {
  /** One for each part of the round of a dimmed pin. */
  phases: {
    phase: number;
    /** The voltage on a leg. null when nothing holds it. */
    volts(id: string, leg: string): number | null;
  }[];
  isChanging: boolean;
}

/** What the programs get to know about the circuit. */
export const benchOf = ({ phases, isChanging }: Simulation): Bench => ({
  phases: phases.map(one => ({
    phase: one.phase,
    volts: (id, leg) => legVolts(one, id, leg),
  })),
  isChanging,
});

/** The chips that code can talk to. */
export interface Chips {
  /** Brings a message to those that are wired to a board, and gets the answer. */
  deliver(id: string, message: WireMessage): Delivery;
  /** Tells them what a board does on its legs. Gives back what goes wrong, in simple words. */
  hear(id: string, signal: Signal, pins: PinStates): string | undefined;
  /** True when a change of this leg means nothing to the rest of the circuit. */
  isQuiet(id: string, leg: string): boolean;
}

interface Program {
  id: string;
  controller: ControllerDef;
  /** By pin number. */
  legs: ReadonlyMap<number, string>;
  link: Link;
  stop(): void;
  pins: PinStates;
  /** What it did that the circuit doesn't have yet, from `next` on. */
  changes: Change[];
  next: number;
  /** How many of its changes the circuit has. */
  applied: number;
  /** It waits for the voltages of this very moment. */
  isAsking: boolean;
  horizon: number;
  /** When it last got further, on the computer's clock. */
  movedAt: number;
}

export class Programs {
  private running = new Map<string, Program>();
  private now = 0;
  /** Gets what a program prints. */
  onText: (id: string, bytes: Uint8Array) => void = () => undefined;
  /** Gets why no chip answers a program. */
  onNote: (id: string, text: string) => void = () => undefined;

  constructor(private clock = () => performance.now()) {}

  /** `launch` starts the worker with this link, and returns how to stop it. */
  start(id: string, controller: ControllerDef, launch: (link: Link) => () => void) {
    this.stop(id);
    const link = new Link();
    link.passed(this.now);
    this.running.set(id, {
      id,
      controller,
      legs: new Map(Object.entries(controller.gpio).map(([leg, pin]) => [pin, leg])),
      link,
      stop: launch(link),
      pins: {},
      changes: [],
      next: 0,
      applied: 0,
      isAsking: false,
      horizon: this.now,
      movedAt: this.clock(),
    });
  }
  stop(id: string) {
    const program = this.running.get(id);
    if (!program) return;
    program.stop();
    this.passOnText(id, program);
    this.running.delete(id);
  }
  type(id: string, text: string) {
    this.running.get(id)?.link.type(new TextEncoder().encode(text));
  }

  get isRunning() {
    return this.running.size > 0;
  }
  /** What each program does with its pins right now, by item. */
  get pins(): ReadonlyMap<string, PinStates> {
    return new Map([...this.running].map(([id, { pins }]) => [id, pins]));
  }

  /** Lets time pass. Calls `solve` for each stretch of time in which no pin changes. */
  pass(seconds: number, solve: (seconds: number) => Bench, chips: Chips) {
    const programs = [...this.running.values()];
    const frame = seconds * 1e6;
    const target = this.now + frame;
    const lead = Math.min(LONGEST_LEAD, Math.max(SHORTEST_LEAD, frame * 1.3));
    const started = this.clock();
    const isLate = (extra = 0) => this.clock() - started >= MAX_WORK_MS + extra;
    /** Those that got an answer in this frame. They may well ask again. */
    let answered: Program[] = [];

    for (;;) {
      for (const program of programs) this.listen(program);
      const reach = Math.min(target, ...programs.map(({ horizon }) => horizon));
      this.goTo(reach, programs, solve, chips, () => isLate());
      // No time left for more questions in this frame. The program waits instead of the whole bench: it
      // looks as if it was a bit slower. Its changes still count one by one, because a chip needs each of
      // them. When there are many, the bench does wait.
      if (isLate() && programs.some(({ isAsking }) => isAsking)) {
        const others = programs.filter(({ isAsking }) => !isAsking);
        const othersReach = Math.min(target, ...others.map(({ horizon }) => horizon));
        this.goTo(othersReach, programs, solve, chips, () => isLate(MAX_EXTRA_MS));
      }
      const asking = programs.filter(({ isAsking, horizon }) => isAsking && horizon <= this.now);
      for (const { link } of programs) {
        link.passed(this.now);
        link.allowUntil(this.now + lead);
      }
      for (const program of asking) {
        this.deliver(program, chips);
        program.link.answer();
      }
      if (this.now >= target || isLate()) break;
      answered = programs.filter(one => asking.includes(one) || answered.includes(one));
      const lookUntil = Math.min(this.clock() + LONGEST_LOOK_MS, started + MAX_WORK_MS);
      if (!answered.some(program => this.movesOn(program, lookUntil))) break;
    }
    for (const [id, program] of this.running) this.passOnText(id, program);
  }

  private goTo(
    reach: number,
    programs: Program[],
    solve: (seconds: number) => Bench,
    chips: Chips,
    isLate: () => boolean,
  ) {
    let bench: Bench | null = null;
    while (this.now < reach && !isLate()) {
      for (const program of programs) this.apply(program, chips);
      const stop = Math.min(reach, ...programs.map(program => stopBefore(reach, program, chips)));
      bench = solve((stop - this.now) / 1e6);
      this.now = stop;
    }
    if (!bench) return;
    // Another program can change a pin at any time.
    const isChanging = bench.isChanging || this.running.size > 1;
    for (const [id, { controller, link, applied }] of this.running) {
      const phases = bench.phases.map(({ phase, volts }) => ({
        phase,
        volts: new Map(Object.entries(controller.gpio).map(([leg, pin]) => [pin, volts(id, leg)])),
      }));
      link.publish({ phases, isChanging, applied });
    }
  }

  /** Lets the circuit and the chips have everything that the program did up to now. */
  private apply(program: Program, chips: Chips) {
    const { id, controller, changes, legs } = program;
    const pins = { ...program.pins };
    const hear = (signal: Signal) => {
      const note = chips.hear(id, signal, pins);
      if (note) this.onNote(id, note);
    };
    for (; (changes[program.next]?.micros ?? Infinity) <= this.now; program.next++) {
      const change = changes[program.next]!;
      program.applied++;
      if ('bytes' in change) {
        const { sck, mosi, bytes } = change;
        hear({ clock: legs.get(sck)!, data: legs.get(mosi)!, bytes });
        continue;
      }
      const { gpio, state } = change;
      const leg = legs.get(gpio);
      if (leg) {
        pins[leg] = state;
        hear({ leg });
      }
      if (gpio === controller.led.gpio) pins.LED = ledState(controller, state);
    }
    program.pins = pins;
    // A busy program is always ahead, so there are always some left. Copying them each time would be slow.
    if (program.next < changes.length / 2) return;
    program.changes = changes.slice(program.next);
    program.next = 0;
  }

  private deliver({ id, legs, link }: Program, chips: Chips) {
    const message = link.takeMessage();
    if (!message) return;
    const { sda, scl } = message;
    const wires = { sda: legs.get(sda)!, scl: legs.get(scl)! };
    const { answer, note } = chips.deliver(id, { ...message, ...wires });
    link.reply(answer);
    if (note) this.onNote(id, note);
  }

  /** Waits a very short time for a program that just got an answer. */
  private movesOn({ link, horizon }: Program, until: number): boolean {
    for (let look = 0; look < MOST_LOOKS && this.clock() < until; look++)
      if (link.isAsking || link.horizon > horizon) return true;
    return false;
  }

  private passOnText(id: string, { link }: Program) {
    const bytes = link.takeText();
    if (bytes.length) this.onText(id, bytes);
  }

  private listen(program: Program) {
    // In this order: once it asks, its horizon is set, and all changes before that have been written.
    program.isAsking = program.link.isAsking;
    const { horizon } = program.link;
    const changes = program.link.take();
    // A program that was thinking for long can be behind the bench.
    for (const change of changes)
      program.changes.push({ ...change, micros: Math.max(change.micros, this.now) });
    if (horizon > program.horizon || changes.length) program.movedAt = this.clock();
    const isSilent = this.clock() - program.movedAt > SILENT_MS;
    if (program.isAsking) program.horizon = this.momentFor(horizon);
    else program.horizon = isSilent && horizon <= this.now ? Infinity : horizon;
  }
  /** A question can only be answered after some time has passed, even if it is very little. */
  private momentFor(micros: number) {
    return Math.max(micros, this.now + 1);
  }
}

/**
 * The next moment at which the circuit has to be solved for this program. A screen gets thousands of
 * short pulses in a frame that nothing else notices, so those are passed on together.
 */
function stopBefore(reach: number, program: Program, chips: Chips): number {
  const { id, changes, legs } = program;
  let last = reach;
  for (let i = program.next; (changes[i]?.micros ?? Infinity) < reach; i++) {
    const change = changes[i]!;
    last = change.micros;
    if ('bytes' in change) continue;
    const leg = legs.get(change.gpio);
    if (!leg || !chips.isQuiet(id, leg)) return last;
  }
  return last;
}

/** The light on the board can work the other way round: on at LOW. Here, high always means lit. */
function ledState({ led }: ControllerDef, state?: PinState): PinState | undefined {
  if (typeof state === 'number') return led.litWhen === 'low' ? 1 - state : state;
  return state && (state === led.litWhen ? 'high' : 'low');
}
