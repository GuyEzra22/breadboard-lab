// Looks after the boards that run code: uploads it, and starts and stops it together with the power.
import type { Item } from '../board/circuit';
import { compile } from '../code/compile';
import type { Problem } from '../code/problems';
import type { RunnerMessage, RunnerStart } from '../code/runner.worker';
import { SerialLog } from '../code/serial-log';
import { NEW_SKETCH, type Files, type Sketch } from '../code/sketch';
import { partDef } from '../parts';
import type { ControllerDef } from '../parts/types';
import type { App } from './app';

interface Program {
  code: Files;
  state: 'starting' | 'running' | 'stopped';
  /** Why it stopped by itself. */
  reason?: string;
  /** What it said about its pins, until someone has read it. */
  notes: string[];
  /** All of them since the start. Each one is only said once. */
  said: Set<string>;
}

const controllerOf = (item: Item): ControllerDef | undefined => partDef(item.part)?.controller;

export class Controllers {
  private programs = new Map<string, Program>();

  private logs = new Map<string, SerialLog>();

  constructor(private app: App) {
    app.programs.onText = (id, bytes) => this.serial(id).add(bytes);
    app.programs.onNote = (id, text) => this.addNote(id, text);
  }

  private addNote(id: string, text: string) {
    const program = this.programs.get(id);
    if (!program || program.said.has(text)) return;
    program.said.add(text);
    program.notes.push(text);
    this.app.changed();
  }

  /** What a board has printed. It stays when the board starts again, like in the Arduino editor. */
  serial(id: string): SerialLog {
    const log = this.logs.get(id) ?? new SerialLog();
    this.logs.set(id, log);
    return log;
  }
  /** Sends one line to the program. */
  type(id: string, line: string) {
    this.app.programs.type(id, `${line}\n`);
  }

  sketch(id: string): Sketch {
    return this.app.editor.circuit.code?.[id] ?? { files: NEW_SKETCH };
  }
  program(id: string) {
    return this.programs.get(id);
  }
  isOn(id: string) {
    return !!this.app.sim.readings.get(id)?.isPowered;
  }

  /** Starts and stops programs, so that they match the power and the uploaded code. */
  check() {
    const { app } = this;
    let hasStopped = false;
    for (const [id, { code }] of this.programs) {
      const isSame = app.editor.item(id) && this.sketch(id).uploaded === code;
      if (!isSame || !this.isOn(id)) hasStopped = this.stop(id) || hasStopped;
    }
    for (const item of app.items) {
      const controller = controllerOf(item);
      const code = this.sketch(item.id).uploaded;
      if (controller && code && this.isOn(item.id) && !this.programs.has(item.id))
        void this.start(item.id, controller, code);
    }
    if (hasStopped) app.solveAgain();
  }

  /** What the R button does. */
  restart(id: string) {
    this.stop(id);
    this.app.sound.play('press');
    this.app.solveAgain();
  }
  stopAll() {
    for (const id of this.programs.keys()) this.stop(id);
    this.logs.clear();
  }

  /** Builds the program. Returns why it failed, or an empty list. */
  async verify(id: string): Promise<Problem[]> {
    const result = await compile(this.sketch(id).files, controllerOf(this.app.editor.item(id)!)!);
    return 'problems' in result ? result.problems : [];
  }
  /** Builds the program and puts it on the board, which then runs it from the start. */
  async upload(id: string): Promise<Problem[]> {
    const { editor } = this.app;
    const circuit = editor.circuit.id;
    const files = { ...this.sketch(id).files };
    const problems = await this.verify(id);
    if (problems.length || editor.circuit.id !== circuit || !editor.item(id)) return problems;
    editor.setCode(id, { files: this.sketch(id).files, uploaded: files });
    return [];
  }

  /** Returns whether a program was really running. */
  private stop(id: string): boolean {
    const wasRunning = this.programs.get(id)?.state === 'running';
    this.programs.delete(id);
    this.app.programs.stop(id);
    return wasRunning;
  }

  private async start(id: string, controller: ControllerDef, code: Files) {
    const { app } = this;
    const program: Program = { code, state: 'starting', notes: [], said: new Set() };
    this.programs.set(id, program);
    const fail = (reason: string) => {
      if (this.programs.get(id) !== program) return;
      app.programs.stop(id);
      Object.assign(program, { state: 'stopped', reason });
      app.solveAgain();
    };
    if (!crossOriginIsolated) {
      fail('This browser window can’t run code. Open the app in a recent Chrome, Edge or Firefox.');
      return;
    }

    const result = await compile(code, controller).catch((error: Error) => ({
      problems: [{ text: `The app could not build this code. ${error.message}` }],
    }));
    if (this.programs.get(id) !== program) return;
    if ('problems' in result) {
      fail(result.problems[0]!.text);
      return;
    }
    app.programs.start(id, controller, ({ memory }) => {
      const worker = new Worker(new URL('../code/runner.worker.ts', import.meta.url), {
        type: 'module',
      });
      worker.onmessage = ({ data }: MessageEvent<RunnerMessage>) => {
        if ('reason' in data) {
          fail(crashText(data.reason));
          return;
        }
        this.addNote(id, data.note);
      };
      worker.onerror = () => fail('The program could not start. Reload the page and try again.');
      worker.postMessage({ program: result.program, memory, controller } satisfies RunnerStart);
      return () => worker.terminate();
    });
    program.state = 'running';
    app.solveAgain();
  }
}

const CRASHES: [pattern: RegExp, text: string][] = [
  [/divide by zero/, 'It divided a whole number by 0.'],
  [/call stack/, 'A function kept calling itself until the memory was full.'],
  [
    /unreachable/,
    'It got to a place it can’t go on from. Does every function that promises a value return one?',
  ],
  [/out of bounds/, 'It used memory that isn’t there. Check the numbers between [ and ].'],
];
const crashText = (reason: string) =>
  `Your code crashed. ${CRASHES.find(([pattern]) => pattern.test(reason))?.[1] ?? reason} Change it and press Upload.`;
