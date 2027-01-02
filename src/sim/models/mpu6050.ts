import { between, combine, DEGREES, inverse, turned, type Turn } from '../../board/turn';
import { CONTROLLER_LIGHT } from '../led-light';
import {
  voltsAcross,
  voltsText,
  type Answers,
  type Memory,
  type Model,
  type ModelWarning,
  type PartInput,
} from '../model';

// The chip: MPU-6000/MPU-6050 datasheet, revision 3.4, and its register map, revision 4.0.
const MIN_CHIP_VOLTS = 2.375;
const AWAKE_AMPS = 0.0038;
const ASLEEP_AMPS = 5e-6;
/** The most a leg may get, compared with the chip's own 3.3V. */
const MAX_LEG_VOLTS = 3.3 + 0.5;
const ADDRESS = 0x68;
/** Above this share of the chip's voltage, AD0 counts as HIGH. */
const HIGH = 0.7;

// The blue board around it. The numbers on its resistors are easy to read: 222, 472 and 102.
const PULL_UP_OHMS = 2200;
const AD0_OHMS = 4700;
/** The power light with its 1K resistor: about 1.3 mA. */
const LIGHT_OHMS = 2500;
/** The shop says 3V to 5V. */
const MAX_VOLTS = 5.5;
// The print on its regulator doesn't say which type it is. These are typical for one this small.
const DROPOUT_VOLTS = 0.1;
const LIMIT_AMPS = 0.15;
const IDLE_AMPS = 1e-5;

const REGISTERS = 128;
const CONFIG = 0x1a;
const GYRO_CONFIG = 0x1b;
const ACCEL_CONFIG = 0x1c;
const INT_STATUS = 0x3a;
const ACCEL_OUT = 0x3b;
const TEMP_OUT = 0x41;
const GYRO_OUT = 0x43;
const LAST_OUT = 0x60;
const SIGNAL_PATH_RESET = 0x68;
const POWER = 0x6b;
const STANDBY = 0x6c;
const WHO_AM_I = 0x75;
const RESET_BIT = 0x80;
const SLEEP_BIT = 0x40;

/** Steps per g and per degree a second, in the smallest range. Each next range has half as many. */
const STEPS_PER_G = 16384;
const STEPS_PER_DEGREE = 131;
/** How much the numbers jump around, for each square root of the filter's speed in Hz. */
const G_NOISE = 400e-6;
const DEGREE_NOISE = 0.005;
/** The filter speeds that the low 3 bits of CONFIG pick. */
const FILTER_HZ = [256, 188, 98, 42, 20, 10, 5, 256];

/** A slider jumps from one value to the next, but a hand turns the board smoothly. In seconds. */
const HAND_SECONDS = 0.06;

const afterReset = () => {
  const registers = Array.from({ length: REGISTERS }, () => 0);
  registers[POWER] = SLEEP_BIT;
  registers[WHO_AM_I] = ADDRESS;
  return registers;
};
const registersOf = ({ memory }: PartInput) => memory.registers as number[] | undefined;
const isAsleep = (registers: readonly number[]) => !!(registers[POWER]! & SLEEP_BIT);

/** How the sensor lies now, and how fast it turns around each axis, in degrees a second. */
const motionOf = ({ memory, turn }: PartInput) => ({
  turn: (memory.turn as Turn | undefined) ?? turn,
  speeds: (memory.speeds as number[] | undefined) ?? [0, 0, 0],
});
/** What pulls on each axis, in g. Lying still, it only feels that the Earth holds it. */
const pull = (turn: Turn) => turned(inverse(turn), [0, 0, 1]);

/** How many degrees it turned around each of its own axes. */
function turnedBy(from: Turn, to: Turn): number[] {
  const [x, y, z, w] = combine(inverse(from), to);
  const size = Math.hypot(x, y, z);
  const degrees = 2 * Math.atan2(size, w) * DEGREES;
  return [x, y, z].map(part => (size ? (part / size) * degrees : 0));
}

/** Random, but mostly close to 0, like the noise of a real sensor. */
const noise = () =>
  Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());

/** Writes what the sensor feels into the registers. */
function measure(part: PartInput, registers: number[]) {
  const put = (register: number, value: number) => {
    const steps = Math.max(-32768, Math.min(32767, Math.round(value)));
    registers[register] = (steps >> 8) & 0xff;
    registers[register + 1] = steps & 0xff;
  };
  const { turn, speeds } = motionOf(part);
  const blur = Math.sqrt(FILTER_HZ[registers[CONFIG]! & 7]!);
  const range = (register: number) => 2 ** ((registers[register]! >> 3) & 3);
  const axes = [
    ...pull(turn).map(g => (g + noise() * G_NOISE * blur) * (STEPS_PER_G / range(ACCEL_CONFIG))),
    ...speeds.map(
      speed => (speed + noise() * DEGREE_NOISE * blur) * (STEPS_PER_DEGREE / range(GYRO_CONFIG)),
    ),
  ];
  axes.forEach((value, i) => {
    const isOff = registers[STANDBY]! & (0x20 >> i);
    if (!isOff) put(i < 3 ? ACCEL_OUT + 2 * i : GYRO_OUT + 2 * (i - 3), value);
  });
  put(TEMP_OUT, ((part.props.celsius as number) - 36.53) * 340);
  // New numbers are ready.
  registers[INT_STATUS] = 1;
}

function write(registers: number[], register: number, value: number): number[] {
  const isReadOnly = (register >= INT_STATUS && register <= LAST_OUT) || register === WHO_AM_I;
  if (isReadOnly || register === SIGNAL_PATH_RESET) return registers;
  if (register === POWER && value & RESET_BIT) return afterReset();
  registers[register] = value;
  return registers;
}

const chipVolts = (part: PartInput, answers: Pick<Answers, 'volts'>) =>
  voltsAcross(part, answers, '#3V3', 'GND') ?? 0;

const model: Model = {
  elements(part) {
    const registers = registersOf(part);
    const isAwake = registers && !isAsleep(registers);
    const [supply, ground] = [part.leg('#3V3'), part.leg('GND')];
    const resistor = (id: string, a: string, b: string, ohms: number) =>
      ({ id, kind: 'resistor', a, b, ohms }) as const;
    return [
      {
        id: 'regulator',
        kind: 'regulator',
        input: part.leg('VCC'),
        output: supply,
        ground,
        volts: 3.3,
        dropout: DROPOUT_VOLTS,
        limit: LIMIT_AMPS,
        idle: IDLE_AMPS,
      },
      resistor('chip', supply, ground, 3.3 / (isAwake ? AWAKE_AMPS : ASLEEP_AMPS)),
      resistor('light', supply, ground, LIGHT_OHMS),
      resistor('SCL', supply, part.leg('SCL'), PULL_UP_OHMS),
      resistor('SDA', supply, part.leg('SDA'), PULL_UP_OHMS),
      resistor('AD0', part.leg('AD0'), ground, AD0_OHMS),
    ];
  },
  flows: [
    ['VCC', 'GND', 'regulator'],
    ['VCC', 'SCL', 'SCL'],
    ['VCC', 'SDA', 'SDA'],
    ['AD0', 'GND', 'AD0'],
  ],

  later(part, seconds) {
    const { turn: before } = motionOf(part);
    const turn = between(before, part.turn, 1 - Math.exp(-seconds / HAND_SECONDS));
    const speeds = turnedBy(before, turn).map(degrees => degrees / seconds);
    return { ...part.memory, turn, speeds };
  },
  remember(part, answers) {
    // Without power it forgets its settings, but not how it is held.
    const { registers, pointer, ...motion } = part.memory;
    if (chipVolts(part, answers) < MIN_CHIP_VOLTS) return motion;
    return { ...motion, registers: registers ?? afterReset(), pointer: pointer ?? 0 };
  },
  i2c: {
    sda: 'SDA',
    scl: 'SCL',
    address(part, answers) {
      if (!registersOf(part)) return undefined;
      const isHigh = (voltsAcross(part, answers, 'AD0', 'GND') ?? 0) > HIGH * 3.3;
      return ADDRESS + Number(isHigh);
    },
    /** The first byte says which register comes first. Each byte after it goes one register further. */
    exchange(part, bytes, answerLength) {
      let registers = [...registersOf(part)!];
      let pointer = (bytes[0] ?? (part.memory.pointer as number)) % REGISTERS;
      const next = () => {
        const register = pointer;
        pointer = (pointer + 1) % REGISTERS;
        return register;
      };
      for (const byte of bytes.subarray(1)) registers = write(registers, next(), byte);
      if (answerLength && !isAsleep(registers)) measure(part, registers);
      const answer = Uint8Array.from({ length: answerLength }, () => registers[next()]!);
      return { answer, memory: { ...part.memory, registers, pointer } as Memory };
    },
  },

  reading(part, answers) {
    const registers = registersOf(part);
    return {
      amps: answers.amps('regulator'),
      volts: voltsAcross(part, answers, 'VCC', 'GND'),
      light: registers ? CONTROLLER_LIGHT : 0,
      text: registers ? describe(part, answers, registers) : 'It has no power.',
    };
  },
  warnings(part, answers) {
    const volts = voltsAcross(part, answers, 'VCC', 'GND') ?? 0;
    const warnings: ModelWarning[] = [];
    if (volts > MAX_VOLTS)
      warnings.push({
        id: 'too-high',
        level: 'danger',
        title: 'Too much voltage for the MPU6050',
        text: `It gets ${voltsText(volts)}. It is made for 3V to 5V. Use the 3V3 pin of your board.`,
      });
    if (volts < -0.5)
      warnings.push({
        id: 'swapped',
        level: 'danger',
        title: 'The power of the MPU6050 is backwards',
        text: 'A real one gets hot and breaks. VCC goes to + and GND goes to −.',
      });
    const tooHigh = ['SCL', 'SDA', 'AD0'].filter(
      leg => (voltsAcross(part, answers, leg, 'GND') ?? 0) > MAX_LEG_VOLTS,
    );
    if (tooHigh.length)
      warnings.push({
        id: 'leg',
        level: 'danger',
        title: `Too much voltage on ${tooHigh.join(' and ')} of the MPU6050`,
        text: 'These legs go straight to the chip, and it runs on 3.3V. Only VCC can take 5V.',
      });
    return warnings;
  },
};
export default model;

function describe(part: PartInput, answers: Answers, registers: number[]): string {
  const address = `Its address is 0x${model.i2c!.address(part, answers)!.toString(16)}.`;
  if (isAsleep(registers)) return `${address} It sleeps until your code wakes it up.`;
  const felt = pull(part.turn).map(g => (Math.abs(g) < 0.005 ? 0 : g).toFixed(2));
  return `${address} It’s awake and feels X ${felt[0]} g, Y ${felt[1]} g, Z ${felt[2]} g.`;
}
