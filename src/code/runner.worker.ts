// Runs one compiled program. It may wait here for as long as it wants, without holding up the app.
import type { PinState } from '../sim/model';
import { Link } from './link';

export interface RunnerStart {
  program: WebAssembly.Module;
  memory: SharedArrayBuffer;
}
/** Sent when a program stops by itself. A good one never does. */
export interface RunnerStopped {
  reason: string;
}

/** What one call takes, in microseconds. The real board is a bit faster. */
const CALL_MICROS = 1;
// The bits of a mode in Arduino.h.
const OUTPUT_BIT = 0x02;
const PULLUP_BIT = 0x04;
const PULLDOWN_BIT = 0x08;

onmessage = async ({ data }: MessageEvent<RunnerStart>) => {
  const link = new Link(data.memory);
  const started = link.floor;
  let now = started;

  /** Thinking takes time too: the bench may have moved on since the last call. */
  function passTime(micros: number) {
    now = Math.max(now, link.floor) + micros;
    if (now > link.limit || micros > CALL_MICROS) link.waitUntil(now);
  }

  const modes = new Map<number, number>();
  const levels = new Map<number, PinState>();
  const has = (pin: number, bit: number) => !!((modes.get(pin) ?? 0) & bit);
  const isOutput = (pin: number) => has(pin, OUTPUT_BIT);
  function stateOf(pin: number): PinState | undefined {
    if (isOutput(pin)) return levels.get(pin) ?? 'low';
    if (has(pin, PULLUP_BIT)) return 'pullup';
    return has(pin, PULLDOWN_BIT) ? 'pulldown' : undefined;
  }
  function drive(pin: number) {
    passTime(CALL_MICROS);
    link.write({ micros: now, gpio: pin, state: stateOf(pin) });
  }

  const app = {
    setMode(pin: number, mode: number) {
      modes.set(pin, mode);
      drive(pin);
    },
    // As on the real board, a pin that isn't an output yet ignores this.
    write(pin: number, value: number) {
      if (!isOutput(pin)) {
        passTime(CALL_MICROS);
        return;
      }
      levels.set(pin, value ? 'high' : 'low');
      drive(pin);
    },
    wait: passTime,
    micros() {
      passTime(CALL_MICROS);
      return now - started;
    },
    random: () => crypto.getRandomValues(new Uint32Array(1))[0]!,
  };
  // C++ asks for these at the start. A board has no files and no command line.
  const NOT_SUPPORTED = 52;
  const wasi = new Proxy({}, { get: () => () => NOT_SUPPORTED });

  try {
    const { exports } = await WebAssembly.instantiate(data.program, {
      app,
      wasi_snapshot_preview1: wasi,
    });
    const { _initialize, setup, loop } = exports as Record<string, () => void>;
    _initialize?.();
    setup!();
    for (;;) {
      loop!();
      // An empty loop must not run away from the bench.
      passTime(CALL_MICROS);
    }
  } catch (error) {
    postMessage({ reason: (error as Error).message } satisfies RunnerStopped);
  }
};
