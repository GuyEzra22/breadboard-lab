// Runs one compiled program. It may wait here for as long as it wants, without holding up the app.
import type { ControllerDef } from '../parts/types';
import { boardApi } from './board-api';
import { Link } from './link';

export interface RunnerStart {
  program: WebAssembly.Module;
  memory: SharedArrayBuffer;
  controller: ControllerDef;
}
export type RunnerMessage =
  /** Something the person should know. The program goes on. */
  | { note: string }
  /** It stopped by itself. A good program never does. */
  | { reason: string };

const send = (message: RunnerMessage) => postMessage(message);

onmessage = async ({ data }: MessageEvent<RunnerStart>) => {
  const api = boardApi(new Link(data.memory), data.controller, note => send({ note }));
  let memory: WebAssembly.Memory;
  const bytesAt = (from: number, length: number) => new Uint8Array(memory.buffer, from, length);
  const app = {
    ...api,
    wait: api.passTime,
    print: (from: number, length: number) => api.print(bytesAt(from, length)),
    hear: (isTaken: number) => api.hear(!!isTaken),
    i2cPins: (sda: number, scl: number, isStarted: number) => api.i2cPins(sda, scl, !!isStarted),
    i2c(
      sda: number,
      scl: number,
      clock: number,
      address: number,
      from: number,
      length: number,
      to: number,
      answerLength: number,
    ) {
      const bytes = bytesAt(from, length);
      const answer = api.i2c({ sda, scl, address, bytes, answerLength }, clock);
      if (typeof answer === 'number') return answer;
      bytesAt(to, answerLength).set(answer);
      return 0;
    },
    spiPins: (sck: number, miso: number, mosi: number, isStarted: number) =>
      api.spiPins(sck, miso, mosi, !!isStarted),
    spi: (sck: number, mosi: number, clock: number, from: number, length: number) =>
      api.spi(sck, mosi, clock, bytesAt(from, length)),
    notSimulated: (from: number, length: number) =>
      api.notSimulated(new TextDecoder().decode(bytesAt(from, length))),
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
    memory = exports.memory as WebAssembly.Memory;
    const { _initialize, setup, loop } = exports as Record<string, () => void>;
    _initialize?.();
    setup!();
    for (;;) {
      loop!();
      // An empty loop must not run away from the bench.
      api.passTime();
    }
  } catch (error) {
    send({ reason: (error as Error).message });
  }
};
