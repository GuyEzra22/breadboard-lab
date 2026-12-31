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
/** A program that says nothing for this long, in milliseconds, is busy thinking. Time goes on without it. */
const SILENT_MS = 100;

interface Program {
  controller: ControllerDef;
  link: Link;
  stop(): void;
  pins: PinStates;
  changes: PinChange[];
  horizon: number;
  /** When it last got further, on the computer's clock. */
  movedAt: number;
}

export class Programs {
  private running = new Map<string, Program>();
  private now = 0;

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
      horizon: this.now,
      movedAt: this.clock(),
    });
  }
  stop(id: string) {
    this.running.get(id)?.stop();
    this.running.delete(id);
  }

  get isRunning() {
    return this.running.size > 0;
  }
  /** What each program does with its pins right now, by item. */
  get pins(): ReadonlyMap<string, PinStates> {
    return new Map([...this.running].map(([id, { pins }]) => [id, pins]));
  }

  /** Lets time pass. Calls `solve` for each stretch of time in which no pin changes. */
  pass(seconds: number, solve: (seconds: number) => void) {
    const programs = [...this.running.values()];
    const frame = seconds * 1e6;
    const target = this.now + frame;
    for (const program of programs) this.listen(program);
    const reach = Math.min(target, ...programs.map(({ horizon }) => horizon));

    const started = this.clock();
    while (this.now < reach && this.clock() - started < MAX_WORK_MS) {
      for (const program of programs) applyChanges(program, this.now);
      const next = Math.min(
        reach,
        ...programs.map(({ changes }) => changes[0]?.micros ?? Infinity),
      );
      solve((next - this.now) / 1e6);
      this.now = next;
    }

    const lead = Math.min(LONGEST_LEAD, Math.max(SHORTEST_LEAD, frame * 1.3));
    for (const { link } of programs) {
      link.passed(this.now);
      link.allowUntil(this.now + lead);
    }
  }

  private listen(program: Program) {
    // The horizon first: by then, all changes before it have been written.
    const { horizon } = program.link;
    const changes = program.link.take();
    // A program that was thinking for long can be behind the bench.
    for (const change of changes)
      program.changes.push({ ...change, micros: Math.max(change.micros, this.now) });
    if (horizon > program.horizon || changes.length) program.movedAt = this.clock();
    const isSilent = this.clock() - program.movedAt > SILENT_MS;
    program.horizon = isSilent && horizon <= this.now ? Infinity : horizon;
  }
}

function applyChanges(program: Program, now: number) {
  const { controller, changes } = program;
  while (changes.length && changes[0]!.micros <= now) {
    const { gpio, state } = changes.shift()!;
    const leg = Object.keys(controller.gpio).find(id => controller.gpio[id] === gpio);
    if (leg) program.pins = { ...program.pins, [leg]: state };
    if (gpio === controller.led.gpio)
      program.pins = { ...program.pins, LED: ledState(controller, state) };
  }
}

/** The light on the board can work the other way round: on at LOW. Here, high always means lit. */
const ledState = ({ led }: ControllerDef, state?: PinState): PinState | undefined =>
  state && (state === led.litWhen ? 'high' : 'low');
