// Runs a program and its bench together, for tests.
import { vi } from 'vitest';
import type { Item } from '../src/board/circuit';
import { boardApi } from '../src/code/board-api';
import { FLAT, type Turn } from '../src/board/turn';
import { Programs } from '../src/code/programs';
import { SerialLog } from '../src/code/serial-log';
import { partDef } from '../src/parts';
import { Average } from '../src/sim/average';
import type { Simulation } from '../src/sim/simulate';
import { Timeline } from '../src/sim/timeline';
import { benchOf } from '../src/ui/app';

const FRAME = 1 / 60;
const { controller } = partDef('xiao-esp32s3')!;

/**
 * A program and its bench in one thread. A real program stops while it waits for the bench, so here the
 * bench gets a frame each time that happens.
 */
export function start(items: Item[]) {
  const programs = new Programs(() => 0);
  const timeline = new Timeline(partDef);
  const pressed = new Set<string>();
  const serial = new SerialLog();
  const notes: string[] = [];
  let api!: ReturnType<typeof boardApi>;
  let sim!: Simulation;
  const bench = { items, turn: FLAT as Turn, pressed, serial, notes, programs, steps: 0 };
  programs.onNote = (_, text) => notes.push(text);
  programs.onText = (_, text) => serial.add(text);
  programs.start('xiao', controller!, link => {
    api = boardApi(link, controller!, note => notes.push(note));
    return () => undefined;
  });
  const frame = () => {
    const average = new Average();
    const solve = (seconds: number) => {
      const step = timeline.next(
        bench.items,
        { pressed, turn: bench.turn, pins: programs.pins },
        seconds,
      );
      average.add(step, seconds);
      bench.steps++;
      return benchOf(step);
    };
    programs.pass(FRAME, solve, timeline);
    sim = average.result() ?? sim;
  };
  vi.spyOn(Atomics, 'wait').mockImplementation(() => {
    frame();
    return 'ok';
  });
  return Object.assign(bench, {
    api,
    frame,
    delay: (ms: number) => api.passTime(ms * 1000),
    reading: (id: string) => sim.readings.get(id)!,
    warnings: () => sim.warnings.map(({ title }) => title),
  });
}
