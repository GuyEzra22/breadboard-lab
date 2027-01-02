// The memory that a running program and the app share. The program runs in a worker and stops there while
// it waits, so the two can't send each other messages. All times are in microseconds on the bench's clock.
import type { PinState } from '../sim/model';

export interface PinChange {
  micros: number;
  gpio: number;
  /** Undefined when the program lets go of the pin. */
  state?: PinState;
}

/** Bytes that the program sends out over a clock and a data pin (SPI), without waiting for an answer. */
export interface Sending {
  micros: number;
  sck: number;
  mosi: number;
  bytes: Uint8Array;
}
/** What a program does to its pins. */
export type Change = PinChange | Sending;

/** What the bench knows about the pins, for a program that reads them. */
export interface PinVolts {
  /** For each part of the round of a dimmed pin. When nothing is dimmed, there is only one. */
  phases: {
    /** From 0 to 1: when in the round it starts. */
    phase: number;
    /** By pin number. null when nothing holds the pin at a voltage. */
    volts: ReadonlyMap<number, number | null>;
  }[];
  /** True while they can change without this program, like with a capacitor. */
  isChanging: boolean;
  /** How many of the program's own changes are in them. */
  applied: number;
}

/** Bytes that the program sends to a chip over two pins, and how many it wants back. */
export interface Message {
  sda: number;
  scl: number;
  address: number;
  bytes: Uint8Array;
  answerLength: number;
}

/** Where each number is. */
const LIMIT = 0; // The app lets the program run up to here.
const FLOOR = 1; // The app is already here. A program that was busy thinking goes on from this time.
const HORIZON = 2; // The program promises that nothing more happens before this.
const WRITTEN = 3; // How many changes the program has written so far.
const READ = 4; // How many of them the app has read.
const APPLIED = 5; // How many of them are in the voltages below.
const CHANGING = 6; // 1 while the voltages can change without this program.
const ASKED = 7; // How often the program has asked for the voltages of this very moment.
const ANSWERED = 8; // How often it got them.
const PRINTED = 9; // How many bytes of text the program has written so far.
const SHOWN = 10; // How many of them the app has taken.
const TYPED = 11; // How many bytes the person has sent to the program.
const HEARD = 12; // How many of them the program has read.
const PHASES = 13; // How many parts the round of the dimmed pins has.
const STARTS = 14; // For each of these parts, when it starts, in microseconds.
const MOST_PHASES = 32;
const VOLTS = STARTS + MOST_PHASES; // For each part and each pin, in microvolts.
const PINS = 64;
const CHANGES = VOLTS + MOST_PHASES * PINS;
/** A program that draws letters on a screen makes thousands of changes in one frame. */
const ROOM = 32768;
const INPUT = CHANGES + ROOM;
const INPUT_ROOM = 1024;
const SENT = INPUT + INPUT_ROOM; // 1 while a message waits for its answer. After it: what the message says.
const MESSAGE_PARTS = 5;
const ANSWER = SENT + 1 + MESSAGE_PARTS; // 1 when a chip has answered the last message.
const POSTED = ANSWER + 1; // How many bytes the program has sent over SPI, with one more for each time.
const FETCHED = POSTED + 1; // How many of them the app has taken.
const CELLS = FETCHED + 1;
const TEXT_ROOM = 65536;
const POST_ROOM = 262_144;
/** The most bytes in one message, and in its answer. */
export const MESSAGE_ROOM = 4096;

const LOOSE = -(2n ** 62n);
/** The voltages of a circuit that changes by itself may be this old, in microseconds. */
const OLDEST = 1000;
/** One round of a dimmed pin: the real board switches it 1000 times a second. */
const ROUND = 1000;

const STATES: (PinState | undefined)[] = [undefined, 'high', 'low', 'pullup', 'pulldown', 'input'];
const DIMMED = 7;
const SENDING = 6;
const FULL = 4095;
const MOST_BYTES = 4095;
// One change in one number: the time, 6 bits for the pin, 3 bits for its state, and 12 bits for how much
// of the time a dimmed pin is high. For a sending, they say how many bytes it has.
const pack = ({ micros, gpio, state }: PinChange) => {
  const isDimmed = typeof state === 'number';
  const kind = isDimmed ? DIMMED : STATES.indexOf(state);
  // A dimmed pin is never fully on or off, however small its share is.
  const share = isDimmed ? Math.min(FULL - 1, Math.max(1, Math.round(state * FULL))) : 0;
  return (BigInt(micros) << 21n) | BigInt((gpio << 15) | (kind << 12) | share);
};
const unpack = (packed: bigint): PinChange => {
  const kind = Number((packed >> 12n) & 7n);
  return {
    micros: Number(packed >> 21n),
    gpio: Number((packed >> 15n) & 63n),
    state: kind === DIMMED ? Number(packed & 4095n) / FULL : STATES[kind],
  };
};

const packSending = ({ micros, sck, bytes }: Sending) =>
  (BigInt(micros) << 21n) | BigInt((sck << 15) | (SENDING << 12) | bytes.length);
/** How many bytes a sending has, or 0 when it is another change. */
const sendingLength = (packed: bigint) =>
  (packed >> 12n) % 8n === BigInt(SENDING) ? Number(packed & 4095n) : 0;

export class Link {
  private cells: BigInt64Array;
  private text: Uint8Array;
  /** The bytes of a message, and then those of its answer. */
  private message: Uint8Array;
  /** For each sending: the number of its data pin, and then its bytes. */
  private post: Uint8Array;

  constructor(readonly memory = newMemory()) {
    this.cells = new BigInt64Array(memory, 0, CELLS);
    this.text = new Uint8Array(memory, CELLS * 8, TEXT_ROOM);
    this.message = new Uint8Array(memory, CELLS * 8 + TEXT_ROOM, MESSAGE_ROOM);
    this.post = new Uint8Array(memory, CELLS * 8 + TEXT_ROOM + MESSAGE_ROOM, POST_ROOM);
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
  take(): Change[] {
    const from = this.get(READ);
    const to = this.get(WRITTEN);
    const changes = Array.from({ length: to - from }, (_, i): Change => {
      const packed = Atomics.load(this.cells, CHANGES + ((from + i) % ROOM));
      const length = sendingLength(packed);
      if (!length) return unpack(packed);
      const { micros, gpio: sck } = unpack(packed);
      const [mosi] = this.fetch(1);
      return { micros, sck, mosi: mosi!, bytes: this.fetch(length) };
    });
    this.set(READ, to);
    Atomics.notify(this.cells, READ);
    Atomics.notify(this.cells, FETCHED);
    return changes;
  }
  private fetch(length: number): Uint8Array {
    const fetched = this.get(FETCHED);
    const start = fetched % POST_ROOM;
    const bytes = new Uint8Array(length);
    const end = this.post.subarray(start, start + length);
    bytes.set(end);
    bytes.set(this.post.subarray(0, length - end.length), end.length);
    this.set(FETCHED, fetched + length);
    return bytes;
  }

  get isAsking() {
    return this.get(ASKED) > this.get(ANSWERED);
  }
  publish({ phases, isChanging, applied }: PinVolts) {
    const kept = phases.slice(0, MOST_PHASES);
    kept.forEach(({ phase, volts }, i) => {
      this.set(STARTS + i, phase * ROUND);
      for (const [gpio, value] of volts) {
        const microvolts = value === null ? LOOSE : BigInt(Math.round(value * 1e6));
        Atomics.store(this.cells, VOLTS + i * PINS + gpio, microvolts);
      }
    });
    this.set(PHASES, kept.length);
    this.set(CHANGING, Number(isChanging));
    this.set(APPLIED, applied);
  }
  answer() {
    this.set(ANSWERED, this.get(ASKED));
    Atomics.notify(this.cells, ANSWERED);
  }
  /** The message that waits for an answer, if any. */
  takeMessage(): Message | null {
    if (!this.get(SENT)) return null;
    this.set(SENT, 0);
    const part = (i: number) => this.get(SENT + 1 + i);
    return {
      sda: part(0),
      scl: part(1),
      address: part(2),
      bytes: this.message.slice(0, part(3)),
      answerLength: part(4),
    };
  }
  /** null when no chip answers. */
  reply(answer: Uint8Array | null) {
    if (answer) this.message.set(answer);
    this.set(ANSWER, Number(!!answer));
  }
  /** What the program has printed since the last call. */
  takeText(): Uint8Array<ArrayBuffer> {
    const from = this.get(SHOWN);
    const to = this.get(PRINTED);
    const bytes = Uint8Array.from({ length: to - from }, (_, i) =>
      Atomics.load(this.text, (from + i) % TEXT_ROOM),
    );
    this.set(SHOWN, to);
    Atomics.notify(this.cells, SHOWN);
    return bytes;
  }
  /** Sends text to the program. What doesn't fit is lost, like on the real board. */
  type(bytes: Uint8Array) {
    const typed = this.get(TYPED);
    const room = INPUT_ROOM - (typed - this.get(HEARD));
    const fitting = bytes.subarray(0, room);
    fitting.forEach((byte, i) => this.set(INPUT + ((typed + i) % INPUT_ROOM), byte));
    this.set(TYPED, typed + fitting.length);
  }

  // ---------- the program's side
  /**
   * The voltage on a pin at this time, or null when nothing holds it. When something could have changed
   * since the bench last looked, the program stops here until it has looked again.
   */
  volts(gpio: number, micros: number): number | null {
    const isOld = this.get(CHANGING) === 1 && micros - this.floor > OLDEST;
    if (this.get(APPLIED) < this.get(WRITTEN) || isOld) this.ask(micros);
    let part = this.get(PHASES) - 1;
    while (part > 0 && this.get(STARTS + part) > micros % ROUND) part--;
    const value = Atomics.load(this.cells, VOLTS + Math.max(0, part) * PINS + gpio);
    return value === LOOSE ? null : Number(value) / 1e6;
  }
  private ask(micros: number) {
    this.set(HORIZON, micros);
    const asked = this.get(ASKED) + 1;
    this.set(ASKED, asked);
    for (;;) {
      const answered = this.get(ANSWERED);
      if (answered >= asked) return;
      Atomics.wait(this.cells, ANSWERED, BigInt(answered));
    }
  }
  /** Sends bytes to a chip, and waits for what it sends back. null when no chip answers. */
  send({ sda, scl, address, bytes, answerLength }: Message, micros: number): Uint8Array | null {
    this.message.set(bytes);
    const parts = [sda, scl, address, bytes.length, answerLength];
    parts.forEach((part, i) => this.set(SENT + 1 + i, part));
    this.set(SENT, 1);
    this.ask(micros);
    return this.get(ANSWER) ? this.message.slice(0, answerLength) : null;
  }
  print(bytes: Uint8Array) {
    let printed = this.get(PRINTED);
    for (const byte of bytes) {
      for (;;) {
        const shown = this.get(SHOWN);
        if (printed - shown < TEXT_ROOM) break;
        this.set(PRINTED, printed);
        Atomics.wait(this.cells, SHOWN, BigInt(shown));
      }
      Atomics.store(this.text, printed % TEXT_ROOM, byte);
      printed++;
    }
    this.set(PRINTED, printed);
  }
  /** How many typed bytes the program hasn't read yet. */
  get waiting() {
    return this.get(TYPED) - this.get(HEARD);
  }
  /** The next typed byte, or -1. */
  hear(isTaken: boolean): number {
    if (!this.waiting) return -1;
    const heard = this.get(HEARD);
    if (isTaken) this.set(HEARD, heard + 1);
    return this.get(INPUT + (heard % INPUT_ROOM));
  }

  get floor() {
    return this.get(FLOOR);
  }
  get limit() {
    return this.get(LIMIT);
  }
  /** Sends bytes out. The program doesn't wait for anyone to take them. */
  sendOut({ micros, sck, mosi, bytes }: Sending) {
    for (let from = 0; from < bytes.length; from += MOST_BYTES) {
      const some = bytes.subarray(from, from + MOST_BYTES);
      this.putInPost(Uint8Array.of(mosi), micros);
      this.putInPost(some, micros);
      this.write({ micros, sck, mosi, bytes: some });
    }
  }
  private putInPost(bytes: Uint8Array, micros: number) {
    const posted = this.get(POSTED);
    for (;;) {
      const fetched = this.get(FETCHED);
      if (posted + bytes.length - fetched <= POST_ROOM) break;
      this.set(HORIZON, micros);
      Atomics.wait(this.cells, FETCHED, BigInt(fetched));
    }
    const start = posted % POST_ROOM;
    const fitting = bytes.subarray(0, POST_ROOM - start);
    this.post.set(fitting, start);
    this.post.set(bytes.subarray(fitting.length), 0);
    this.set(POSTED, posted + bytes.length);
  }
  write(change: Change) {
    const written = this.get(WRITTEN);
    for (;;) {
      const read = this.get(READ);
      if (written - read < ROOM) break;
      this.set(HORIZON, change.micros);
      Atomics.wait(this.cells, READ, BigInt(read));
    }
    Atomics.store(
      this.cells,
      CHANGES + (written % ROOM),
      'bytes' in change ? packSending(change) : pack(change),
    );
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

function newMemory() {
  const memory = new SharedArrayBuffer(CELLS * 8 + TEXT_ROOM + MESSAGE_ROOM + POST_ROOM);
  const cells = new BigInt64Array(memory, 0, CELLS);
  // Nothing is known about the pins yet, so the first read has to ask.
  cells[APPLIED] = -1n;
  cells.fill(LOOSE, VOLTS, CHANGES);
  return memory;
}
