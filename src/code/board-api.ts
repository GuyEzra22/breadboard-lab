// What a program can ask of its board. The Arduino functions in core/ are built on these.
import type { ControllerDef } from '../parts/types';
import type { PinState } from '../sim/model';
import type { Link, Message } from './link';

/** What one call takes, in microseconds. The real board is a bit faster. */
const CALL_MICROS = 1;
// The bits of a mode in Arduino.h.
const OUTPUT_BIT = 0x02;
const PULLUP_BIT = 0x04;
const PULLDOWN_BIT = 0x08;
const FULL_NUMBER = 4095;
/** What Wire gives back: no chip answered, or something else is wrong. */
const NO_ANSWER = 2;
const OTHER_ERROR = 4;
/** On the two wires, each byte takes one more bit: the chip's OK. */
const BITS_PER_BYTE = 9;
/** The fastest that the chip can send over SPI, in bits a second. */
const MAX_SPI_CLOCK = 80e6;

const WHY_NO_OUTPUT = {
  dimmed: 'analogWrite is using the pin',
  wire: 'Wire is using the pin',
  spi: 'SPI is using the pin',
  measured: 'the pin isn’t an output',
};

/** `note` tells the person about something that does nothing on the real board either. */
export function boardApi(link: Link, controller: ControllerDef, note: (text: string) => void) {
  const { gpio, led, analog, highFrom } = controller;
  const started = link.floor;
  let now = started;

  const legs = new Map(Object.entries(gpio).map(([leg, pin]) => [pin, leg]));
  const nameOf = (pin: number) => legs.get(pin) ?? 'LED_BUILTIN';
  const isKnown = (pin: number) => legs.has(pin) || pin === led.gpio;

  /** Each thing is said once, or a loop would fill the screen with it. */
  const said = new Set<string>();
  function sayOnce(text: string) {
    if (said.has(text)) return;
    said.add(text);
    note(text);
  }
  function check(pin: number): boolean {
    if (isKnown(pin)) return true;
    const names = [...legs.values()];
    sayOnce(
      `The ${controller.name} has no leg for pin ${pin}, so nothing happens there. Use a name that is printed on the board: ${names[0]} to ${names.at(-1)}.`,
    );
    return false;
  }

  /** Thinking takes time too: the bench may have moved on since the last call. */
  function passTime(micros = CALL_MICROS) {
    now = Math.max(now, link.floor) + micros;
    if (now > link.limit || micros > CALL_MICROS) link.waitUntil(now);
  }

  /** What the code last did with a pin: a mode of pinMode, or something that took the pin over. */
  const uses = new Map<number, number | 'dimmed' | 'measured' | 'wire' | 'spi'>();
  const levels = new Map<number, 'high' | 'low'>();
  const driven = new Map<number, PinState>();
  const has = (pin: number, bit: number) => {
    const use = uses.get(pin);
    return typeof use === 'number' && !!(use & bit);
  };
  const isOutput = (pin: number) => has(pin, OUTPUT_BIT);

  function drive(pin: number, state: PinState) {
    if (driven.get(pin) === state) return;
    driven.set(pin, state);
    link.write({ micros: now, gpio: pin, state });
  }
  function stateOf(pin: number): PinState {
    if (isOutput(pin)) return levels.get(pin) ?? 'low';
    if (has(pin, PULLUP_BIT)) return 'pullup';
    return has(pin, PULLDOWN_BIT) ? 'pulldown' : 'input';
  }

  /** null when the pin is loose. */
  function voltsOn(pin: number, call: string): number | null {
    const volts = link.volts(pin, now);
    if (volts === null && legs.has(pin))
      sayOnce(
        `Nothing holds ${nameOf(pin)} at + or − right now, so ${call}(${nameOf(pin)}) gives random numbers. ` +
          (call === 'digitalRead'
            ? `Check the wires. For a button between ${nameOf(pin)} and GND, write pinMode(${nameOf(pin)}, INPUT_PULLUP) in setup().`
            : 'Check the wires.'),
      );
    return volts;
  }
  /** Undefined when this pin can't measure. */
  function measure(pin: number, call: string): number | undefined {
    passTime();
    if (!check(pin)) return undefined;
    if (!analog.legs.includes(nameOf(pin))) {
      sayOnce(
        `${nameOf(pin)} can’t measure a voltage, so ${call} always gives 0. Use one of these: ${analog.legs.join(', ')}.`,
      );
      return undefined;
    }
    uses.set(pin, 'measured');
    if (driven.get(pin) !== 'input') {
      drive(pin, 'input');
      // Once the pin is let go, its voltage needs a moment to become what the circuit makes of it.
      passTime();
    }
    const volts = voltsOn(pin, call) ?? Math.random() * analog.fullVolts;
    return Math.min(analog.fullVolts, Math.max(0, volts));
  }

  /** Says it when a pin that Wire or SPI needs got another job from the code. */
  function isTaken(pins: number[], by: 'wire' | 'spi'): boolean {
    const taken = pins.find(pin => uses.get(pin) !== by);
    if (taken === undefined) return false;
    passTime();
    if (legs.has(taken))
      sayOnce(
        `${by === 'wire' ? 'Wire' : 'SPI'} can’t use ${nameOf(taken)} any more, because your code gave this pin another job. Take out the pinMode or the other call for ${nameOf(taken)}.`,
      );
    return true;
  }

  return {
    passTime,
    micros() {
      passTime();
      return now - started;
    },
    setMode(pin: number, mode: number) {
      passTime();
      if (!check(pin)) return;
      uses.set(pin, mode);
      drive(pin, stateOf(pin));
    },
    write(pin: number, value: number) {
      passTime();
      if (!check(pin)) return;
      const use = uses.get(pin);
      const name = nameOf(pin);
      if (typeof use !== 'number') {
        const why = use ? WHY_NO_OUTPUT[use] : WHY_NO_OUTPUT.measured;
        sayOnce(
          `digitalWrite(${name}, …) does nothing, because ${why}. Call pinMode(${name}, OUTPUT) first.`,
        );
        return;
      }
      levels.set(pin, value ? 'high' : 'low');
      if (isOutput(pin)) drive(pin, stateOf(pin));
      else
        sayOnce(
          `digitalWrite(${name}, …) does nothing, because ${name} is an input. Call pinMode(${name}, OUTPUT) first.`,
        );
    },
    /** `share` is from 0 to 1: how much of the time the pin is high. */
    dim(pin: number, share: number) {
      passTime();
      if (!check(pin)) return;
      uses.set(pin, 'dimmed');
      if (share <= 0) drive(pin, 'low');
      else drive(pin, share >= 1 ? 'high' : share);
    },
    read(pin: number): number {
      passTime();
      if (!check(pin)) return 0;
      if (!legs.has(pin)) return Number(driven.get(pin) === 'high');
      if (!uses.has(pin))
        sayOnce(
          `Tell ${nameOf(pin)} that your code reads it: put pinMode(${nameOf(pin)}, INPUT) or INPUT_PULLUP in setup().`,
        );
      const volts = voltsOn(pin, 'digitalRead');
      return Number(volts === null ? Math.random() < 0.5 : volts >= highFrom);
    },
    /** From 0 to 4095. */
    readNumber(pin: number): number {
      const volts = measure(pin, 'analogRead') ?? 0;
      return Math.round((volts / analog.fullVolts) * FULL_NUMBER);
    },
    readMillivolts: (pin: number) => Math.round((measure(pin, 'analogReadMilliVolts') ?? 0) * 1000),
    /** Gives two pins to Wire, or takes them back. */
    i2cPins(sda: number, scl: number, isStarted: boolean) {
      passTime();
      for (const pin of [sda, scl]) {
        if (!check(pin)) continue;
        // Chips only ever pull these wires down. The pull-ups bring them back to HIGH.
        drive(pin, isStarted ? 'pullup' : 'input');
        if (isStarted) uses.set(pin, 'wire');
        else uses.delete(pin);
      }
    },
    /** Gives the chip's answer, or one of Wire's error numbers. */
    i2c(message: Message, clock: number): Uint8Array | number {
      if (isTaken([message.sda, message.scl], 'wire')) return OTHER_ERROR;
      const { bytes, answerLength } = message;
      // Each direction starts with the address.
      const sent = bytes.length || !answerLength ? 1 + bytes.length : 0;
      const read = answerLength ? 1 + answerLength : 0;
      passTime(Math.ceil(((sent + read) * BITS_PER_BYTE * 1e6) / clock));
      return link.send(message, now) ?? NO_ANSWER;
    },
    /** Gives pins to SPI, or takes them back. A pin below 0 isn't used. */
    spiPins(sck: number, miso: number, mosi: number, isStarted: boolean) {
      passTime();
      for (const pin of [sck, miso, mosi]) {
        if (pin < 0 || !check(pin)) continue;
        drive(pin, isStarted && pin !== miso ? 'low' : 'input');
        if (isStarted) uses.set(pin, 'spi');
        else uses.delete(pin);
      }
    },
    /** Sends bytes, and goes on without an answer. */
    spi(sck: number, mosi: number, clock: number, bytes: Uint8Array) {
      if (isTaken([sck, mosi], 'spi')) return;
      const speed = Math.min(MAX_SPI_CLOCK, Math.max(1, clock));
      passTime(Math.ceil((bytes.length * 8 * 1e6) / speed));
      link.sendOut({ micros: now, sck, mosi, bytes });
    },
    notSimulated(name: string) {
      passTime();
      sayOnce(`${name} isn’t simulated, so it does nothing here. It does work on the real board.`);
    },
    printTooEarly() {
      sayOnce(
        'Serial prints nothing yet. Put Serial.begin(115200) in setup(), before the first print.',
      );
    },
    print(bytes: Uint8Array) {
      link.print(bytes);
      // USB carries about one byte in a microsecond.
      passTime(Math.max(CALL_MICROS, bytes.length));
    },
    typed(): number {
      passTime();
      return link.waiting;
    },
    hear(isTaken: boolean): number {
      passTime();
      return link.hear(isTaken);
    },
  };
}
