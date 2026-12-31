// Runs the clock that all programs and the circuit share. Each change of a pin reaches the circuit at its
// own time, also when many come within one frame.
import type { ControllerDef } from '../parts/types';
import type { PinState, PinStates } from '../sim/model';
import { Link, type PinChange } from './link';

/** The most time one frame may spend on the circuit, in milliseconds. After that, the bench runs slower. */
const MAX_WORK_MS = 9;
/** How far ahead a program may run, in microseconds. A bit more than one frame. */
const SHORTEST_LEAD = 20_000;
const LONGEST_LEAD = 60_000;
/**
 * After an answer, a program often asks again within microseconds. It's worth looking this many times,
 * which takes about a millisecond, instead of leaving it for the next frame.
 */
const LOOKS = 100_000;
/** A program that says nothing for this long, in milliseconds, is busy thinking. Time goes on without it. */
const SILENT_MS = 100;

/** The circuit, right after some time has passed. */
export interface Bench {
  /** The voltage on a leg at this instant. null when nothing holds it. */
  volts(id: string, leg: string): number | null;
  isChanging: boolean;
}

interface Program {
  controller: ControllerDef;
  link: Link;
  stop(): void;
  pins: PinStates;
  changes: PinChange[];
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

  constructor(private clock = () => performance.now()) {}

  /** `launch` starts the worker with this link, and returns how to stop it. */
  start(id: string, controller: ControllerDef, launch: (link: Link) => () => void) {
    this.stop(id);
    const link = new Link();
    link.passed(this.now);
    this.running.set(id, {
      controller,
      link,
      stop: launch(link),
      pins: {},
      changes: [],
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
  pass(seconds: number, solve: (seconds: number) => Bench) {
    const programs = [...this.running.values()];
    const frame = seconds * 1e6;
    const target = this.now + frame;
    const lead = Math.min(LONGEST_LEAD, Math.max(SHORTEST_LEAD, frame * 1.3));
    const started = this.clock();
    const isLate = () => this.clock() - started >= MAX_WORK_MS;
    /** Those that got an answer in this frame. They may well ask again. */
    let answered: Program[] = [];

    for (;;) {
      for (const program of programs) this.listen(program);
      const reach = Math.min(target, ...programs.map(({ horizon }) => horizon));
      this.goTo(reach, programs, solve, isLate);
      // No time left for more questions in this frame. The program waits instead of the whole bench: it
      // looks as if it was a bit slower.
      if (isLate() && programs.some(({ isAsking }) => isAsking)) {
        const others = programs.filter(({ isAsking }) => !isAsking);
        this.goTo(Math.min(target, ...others.map(({ horizon }) => horizon)), programs, solve);
      }
      const asking = programs.filter(({ isAsking, horizon }) => isAsking && horizon <= this.now);
      for (const { link } of programs) {
        link.passed(this.now);
        link.allowUntil(this.now + lead);
      }
      for (const { link } of asking) link.answer();
      if (this.now >= target || isLate()) break;
      answered = programs.filter(one => asking.includes(one) || answered.includes(one));
      if (!answered.some(hasMovedOn)) break;
    }
    for (const [id, program] of this.running) this.passOnText(id, program);
  }

  private goTo(
    reach: number,
    programs: Program[],
    solve: (seconds: number) => Bench,
    isLate = () => false,
  ) {
    let bench: Bench | null = null;
    while (this.now < reach && !isLate()) {
      for (const program of programs) applyChanges(program, this.now);
      const next = Math.min(
        reach,
        ...programs.map(({ changes }) => changes[0]?.micros ?? Infinity),
      );
      bench = solve((next - this.now) / 1e6);
      this.now = next;
    }
    if (!bench) return;
    const { volts, isChanging } = bench;
    for (const [id, { controller, link, applied }] of this.running) {
      const byPin = Object.entries(controller.gpio).map(
        ([leg, pin]) => [pin, volts(id, leg)] as const,
      );
      link.publish({ volts: new Map(byPin), isChanging, applied });
    }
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

/** Waits a very short time for a program that just got an answer. */
function hasMovedOn({ link, horizon }: Program): boolean {
  for (let look = 0; look < LOOKS; look++) if (link.isAsking || link.horizon > horizon) return true;
  return false;
}

function applyChanges(program: Program, now: number) {
  const { controller, changes } = program;
  while (changes.length && changes[0]!.micros <= now) {
    const { gpio, state } = changes.shift()!;
    program.applied++;
    const leg = Object.keys(controller.gpio).find(id => controller.gpio[id] === gpio);
    if (leg) program.pins = { ...program.pins, [leg]: state };
    if (gpio === controller.led.gpio)
      program.pins = { ...program.pins, LED: ledState(controller, state) };
  }
}

/** The light on the board can work the other way round: on at LOW. Here, high always means lit. */
function ledState({ led }: ControllerDef, state?: PinState): PinState | undefined {
  if (typeof state === 'number') return led.litWhen === 'low' ? 1 - state : state;
  return state && (state === led.litWhen ? 'high' : 'low');
}
