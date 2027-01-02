import { describe, expect, it, vi } from 'vitest';
import { arduinoDoc } from '../src/code/arduino-docs';
import { readCompletions, readSignatures } from '../src/code/analyze';
import { Link } from '../src/code/link';
import { Programs, type Chips } from '../src/code/programs';
import { readFailure, readProblems } from '../src/code/problems';
import { fileNameProblem, pinsHeader, readSketch, toCpp } from '../src/code/sketch';
import { symbolsOf } from '../src/code/symbols';
import { partDef } from '../src/parts';
import type { PinState } from '../src/sim/model';

const { controller } = partDef('xiao-esp32s3')!;

describe('a sketch', () => {
  it('can use a function that is written further down', () => {
    const { text: cpp, lineOf } = toCpp(
      'int pin = D0;\nvoid setup() {\n  blink(3);\n}\nvoid loop() {}\nvoid blink(int times) {\n}\n',
    );
    expect(cpp).toContain('void setup();\nvoid loop();\nvoid blink(int times);\n#line 2');
    // Every line of the sketch can be found back.
    const lines = cpp.split('\n');
    expect([1, 3, 6].map(line => lines[lineOf(line) - 1])).toEqual([
      'int pin = D0;',
      '  blink(3);',
      'void blink(int times) {',
    ]);
    expect(cpp.indexOf('int pin')).toBeLessThan(cpp.indexOf('void setup();'));
  });
  it('is not confused by comments, texts, classes and templates', () => {
    const { text: cpp } = toCpp(`// void no1() {
const char *text = "void no2() {";
struct Lamp { void on() {} };
template <class T> T twice(T x) { return x + x; }
int list[] = {1, 2};
void setup() { if (list[0]) { } }
void loop() {}`);
    const prototypes = cpp.split('\n').filter(line => /^\S.*\);$/.test(line));
    expect(prototypes).toEqual(['void setup();', 'void loop();']);
  });
  it('announces functions outside an #if block, and conditional ones under their condition', () => {
    const { text: cpp } = toCpp(`#ifdef DEBUG
void log(int x) {}
#else
void log(long x) {}
#endif
void setup() { blink(); }
void blink() {}`);
    const added = cpp.split('#line 1 "sketch.ino"\n')[1]!.trim();
    expect(added.split('\n').slice(1)).toEqual([
      '#ifdef DEBUG',
      'void log(int x);',
      '#endif',
      '#ifdef DEBUG',
      '#else',
      'void log(long x);',
      '#endif',
      'void setup();',
      'void blink();',
    ]);
  });
  it('knows the pins of the board', () => {
    const header = pinsHeader(controller!);
    expect(header).toContain('static const uint8_t D0 = 1;');
    expect(header).toContain('static const uint8_t LED_BUILTIN = 21;');
  });
});

describe('the files of a sketch', () => {
  it('need a name that C++ can use, and that is still free', () => {
    const files = { 'sketch.ino': '', 'motor.h': '' };
    expect(fileNameProblem('lamp.cpp', files)).toBeNull();
    expect(fileNameProblem('Motor.h', files)).toMatch(/already/);
    expect(fileNameProblem('lamp', files)).toMatch(/end with/);
    expect(fileNameProblem('../lamp.h', files)).toMatch(/end with/);
    expect(fileNameProblem('arduino.h', files)).toMatch(/Arduino/);
  });
  it('are checked one by one when they come from outside', () => {
    const files = { 'sketch.ino': 'a', 'lamp.h': 'b', '../bad.h': 'c', 'number.h': 5 };
    expect(readSketch({ files })!.files).toEqual({ 'sketch.ino': 'a', 'lamp.h': 'b' });
    expect(readSketch({ files: { 'lamp.h': 'b' } })).toBeNull();
  });
});

describe('what the compiler says', () => {
  it('becomes a list with places and simple words', () => {
    const output = [
      "sketch.ino:3:15: error: expected ';' after expression",
      "./lamp.h:2:7:{9:7-9:12}: warning: unused variable 'count' [-Wunused-variable]",
      'core/Arduino.h:5:1: error: not the person’s problem',
      '1 error generated.',
    ].join('\n');
    expect(readProblems(output)).toEqual([
      {
        level: 'error',
        at: { file: 'sketch.ino', line: 3, column: 15 },
        text: "expected ';' after expression",
        hint: 'Add a ; here.',
      },
      {
        level: 'warning',
        at: { file: 'lamp.h', line: 2, column: 7, endColumn: 12 },
        text: "unused variable 'count'",
        hint: 'Nothing uses “count”. You can delete it.',
      },
    ]);
  });
  it('counts letters, not bytes', () => {
    const files = { 'sketch.ino': 'const char *x = "é"; int y = foo;' };
    const output = "sketch.ino:1:31:{1:31-1:34}: error: use of undeclared identifier 'foo'";
    const { at } = readProblems(output, files)[0]!;
    expect(files['sketch.ino'].slice(at!.column - 1, at!.endColumn! - 1)).toBe('foo');
  });
  it('points at the function when only its announcement is wrong', () => {
    const files = {
      'sketch.ino': 'void setup() {}\nstruct Led { int pin; };\n  void blink(Led led) {}\n',
    };
    const output = "core/functions:2:12: error: unknown type name 'Led'";
    const [problem] = readProblems(output, files);
    expect(problem!.at).toEqual({ file: 'sketch.ino', line: 3, column: 3 });
    expect(problem!.hint).toMatch(/above your first function/);
    // Said only once when the compiler finds it in the function too.
    const both = `${output}\nsketch.ino:3:14: error: unknown type name 'Led'`;
    expect(readProblems(both, files).map(({ at }) => at!.column)).toEqual([14]);
  });
  it('says once that something is not simulated yet', () => {
    const line = (name: string) =>
      `sketch.ino:7:10: error: '${name}' is unavailable: Serial works on the real board\n`;
    const problems = readProblems(line('begin') + line('begin<int>'));
    expect(problems.map(({ text }) => text)).toEqual(['Serial works on the real board']);
  });
  it('explains a missing function', () => {
    const missing = (name: string) => `wasm-ld: error: sketch.o: undefined symbol: ${name}\n`;
    expect(readFailure(missing('loop()'))[0]!.text).toMatch(/no loop\(\)/);
    expect(readFailure(missing('blink(int)'))[0]!.text).toMatch(/blink\(int\)/);
    expect(readFailure('something else')).toEqual([{ level: 'error', text: 'something else' }]);
  });
  it('gives completions', () => {
    const answer = [
      'COMPLETION: Lamp : Lamp::',
      'COMPLETION: level : [#int#]level',
      'COMPLETION: on : [#void#]on(<#int times#>{#, bool slow#})',
      'COMPLETION: ~Lamp : [#void#]~Lamp()',
      'COMPLETION: HIGH',
      'COMPLETION: Pattern : [#size_t#]sizeof(<#type#>)',
    ].join('\n');
    expect(readCompletions(answer)).toEqual([
      { name: 'level', type: 'int', parameters: '', isFunction: false },
      { name: 'on', type: 'void', parameters: '(int times, bool slow)', isFunction: true },
      { name: 'HIGH', type: '', parameters: '', isFunction: false },
    ]);
  });
  it('gives the parameters of a function', () => {
    const answer = 'OVERLOAD: [#void#]show(<#std::map<int, int> values#>, int pin)';
    expect(readSignatures(answer)).toEqual([
      {
        label: 'void show(std::map<int, int> values, int pin)',
        parameters: ['std::map<int, int> values', 'int pin'],
      },
    ]);
  });
});

describe('the names in the code', () => {
  it('can be ones that JavaScript uses itself', () => {
    expect(arduinoDoc('delay')).toMatch(/milliseconds/);
    expect(arduinoDoc('toString')).toBeUndefined();
  });
  it('are found where they are made', () => {
    const code = `#define SPEED 5
const int led = D0; // int no;
int values[] = {1, 2};
class Lamp { int inside; };
void blink(int times) {
  int local = 1;
}`;
    const found = symbolsOf(code).map(({ name, kind }) => `${kind} ${name}`);
    expect(found).toEqual([
      'constant SPEED',
      'variable led',
      'variable values',
      'class Lamp',
      'function blink',
    ]);
    for (const { name, start } of symbolsOf(code)) expect(code.startsWith(name, start)).toBe(true);
  });
});

describe('the shared clock', () => {
  const FRAME = 0.016;
  const noChips: Chips = {
    deliver: () => ({ answer: null }),
    hear: () => undefined,
    isQuiet: () => false,
  };
  /** Runs the bench, with a program that the test plays itself. */
  function bench() {
    let clock = 0;
    const programs = new Programs(() => clock);
    let link!: Link;
    let isStopped = false;
    programs.start('xiao', controller!, shared => {
      link = new Link(shared.memory);
      return () => {
        isStopped = true;
      };
    });
    const pass = () => {
      const stretches: [seconds: number, d0: PinState | undefined][] = [];
      clock += FRAME * 1000;
      const solve = (seconds: number) => {
        stretches.push([Number(seconds.toFixed(6)), programs.pins.get('xiao')!.D0]);
        return { phases: [], isChanging: false };
      };
      programs.pass(FRAME, solve, noChips);
      return stretches;
    };
    return { programs, link, pass, stopped: () => isStopped };
  }
  const promise = (link: Link, micros: number) => {
    link.allowUntil(micros);
    link.waitUntil(micros);
  };

  it('gives each change of a pin its own time, also within one frame', () => {
    const { link, pass } = bench();
    link.write({ micros: 4000, gpio: 1, state: 'high' });
    link.write({ micros: 10000, gpio: 1, state: 'low' });
    promise(link, 50000);
    expect(pass()).toEqual([
      [0.004, undefined],
      [0.006, 'high'],
      [0.006, 'low'],
    ]);
  });
  it('waits for a program that has just started, but not for one that keeps thinking', () => {
    const { pass } = bench();
    expect(pass()).toEqual([]);
    let frames = 1;
    while (!pass().length) frames++;
    expect(frames).toBeGreaterThan(3);
    expect(frames).toBeLessThan(10);
  });
  it('shows the light on the board, which is on at LOW', () => {
    const { programs, link, pass } = bench();
    link.write({ micros: 0, gpio: 21, state: 'low' });
    promise(link, 50000);
    pass();
    expect(programs.pins.get('xiao')!.LED).toBe('high');
  });
  it('stops in time when a program has made very many changes and then asks', () => {
    let clock = 0;
    let solved = 0;
    const programs = new Programs(() => clock);
    let link!: Link;
    programs.start('xiao', controller!, shared => {
      link = shared;
      return () => undefined;
    });
    for (let i = 1; i <= 2000; i++)
      link.write({ micros: i, gpio: 1, state: i % 2 ? 'high' : 'low' });
    vi.spyOn(Atomics, 'wait').mockImplementationOnce(() => {
      const solve = () => {
        solved++;
        clock += 0.3;
        return { phases: [], isChanging: false };
      };
      programs.pass(FRAME, solve, noChips);
      link.answer();
      return 'ok';
    });
    link.volts(1, 2001);
    vi.restoreAllMocks();
    expect(clock).toBeLessThan(13);
    expect(solved).toBeGreaterThan(10);
  });
  it('lets go of the pins when the program stops', () => {
    const { programs, stopped } = bench();
    programs.stop('xiao');
    expect(stopped()).toBe(true);
    expect(programs.isRunning).toBe(false);
    expect(programs.pins.size).toBe(0);
  });
  it('forgets the changes that the circuit has', () => {
    const { programs, link, pass } = bench();
    for (let micros = 0; micros < 1e6; micros += 500) {
      link.write({ micros, gpio: 1, state: (micros / 500) % 2 ? 'high' : 'low' });
      // It is always some milliseconds ahead, as a real one.
      if (micros % 16000 === 0 && micros > 32000) {
        promise(link, micros);
        pass();
      }
    }
    expect(programs['running'].get('xiao')!.changes.length).toBeLessThan(500);
  });
  it('goes on at its own pace while no program runs', () => {
    const programs = new Programs(() => 0);
    const stretches: number[] = [];
    const solve = (seconds: number) => {
      stretches.push(seconds);
      return { phases: [], isChanging: false };
    };
    programs.pass(FRAME, solve, noChips);
    expect(stretches).toEqual([FRAME]);
  });
});
