// The memory that a running program and the app share. The program runs in a worker and stops there while
// it waits, so the two can't send each other messages. All times are in microseconds on the bench's clock.
import type { PinState } from '../sim/model';

export interface PinChange {
  micros: number;
  gpio: number;
  /** Undefined when the program lets go of the pin. */
  state?: PinState;
}

/** Where each number is. */
const LIMIT = 0; // The app lets the program run up to here.
const FLOOR = 1; // The app is already here. A program that was busy thinking goes on from this time.
const HORIZON = 2; // The program promises that nothing more happens before this.
const WRITTEN = 3; // How many changes the program has written so far.
const READ = 4; // How many of them the app has read.
const CHANGES = 5;
const ROOM = 4096;

const STATES: (PinState | undefined)[] = [undefined, 'high', 'low', 'pullup', 'pulldown'];
// One change in one number: the time, 8 bits for the pin, 8 bits for its state.
const pack = ({ micros, gpio, state }: PinChange) =>
  (BigInt(micros) << 16n) | BigInt((gpio << 8) | STATES.indexOf(state));
const unpack = (packed: bigint): PinChange => ({
  micros: Number(packed >> 16n),
  gpio: Number((packed >> 8n) & 255n),
  state: STATES[Number(packed & 255n)],
});

export class Link {
  private cells: BigInt64Array;

  constructor(readonly memory = new SharedArrayBuffer((CHANGES + ROOM) * 8)) {
    this.cells = new BigInt64Array(memory);
  }

  private get(cell: number) {
    return Number(Atomics.load(this.cells, cell));
  }
  private set(cell: number, value: number) {
    Atomics.store(this.cells, cell, BigInt(Math.floor(value)));
  }

  // ---------- the app's side
  get horizon() {
    return this.get(HORIZON);
  }
  allowUntil(micros: number) {
    this.set(LIMIT, micros);
    Atomics.notify(this.cells, LIMIT);
  }
  passed(micros: number) {
    this.set(FLOOR, micros);
  }
  /** The changes that came in since the last call. */
  take(): PinChange[] {
    const from = this.get(READ);
    const to = this.get(WRITTEN);
    const changes = Array.from({ length: to - from }, (_, i) =>
      unpack(Atomics.load(this.cells, CHANGES + ((from + i) % ROOM))),
    );
    this.set(READ, to);
    Atomics.notify(this.cells, READ);
    return changes;
  }

  // ---------- the program's side
  get floor() {
    return this.get(FLOOR);
  }
  get limit() {
    return this.get(LIMIT);
  }
  write(change: PinChange) {
    const written = this.get(WRITTEN);
    for (;;) {
      const read = this.get(READ);
      if (written - read < ROOM) break;
      this.set(HORIZON, change.micros);
      Atomics.wait(this.cells, READ, BigInt(read));
    }
    Atomics.store(this.cells, CHANGES + (written % ROOM), pack(change));
    this.set(WRITTEN, written + 1);
  }
  /** Stops the program here until the bench's clock gets to this time. */
  waitUntil(micros: number) {
    this.set(HORIZON, micros);
    for (;;) {
      const limit = this.get(LIMIT);
      if (limit >= micros) return;
      Atomics.wait(this.cells, LIMIT, BigInt(limit));
    }
  }
}
