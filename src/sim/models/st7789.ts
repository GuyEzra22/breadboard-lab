import { Screen } from '../screen';
import {
  voltsAcross,
  voltsText,
  type Answers,
  type Memory,
  type Model,
  type ModelWarning,
  type PartInput,
} from '../model';

// The chip: ST7789VW datasheet, version 1.0.
const MIN_CHIP_VOLTS = 2.4;
/** From this share of the chip's voltage on, RST counts as LOW. */
const LOW = 0.3;
const MAX_LEG_VOLTS = 3.3 + 0.3;
/** Its datasheet has no number for the whole chip while it shows a picture. Typical for this size. */
const CHIP_OHMS = 3.3 / 0.008;

/** A guide for this screen measured about 60 mA for the light behind it. */
const LIGHT_AMPS = 0.06;
const LIGHT_OHMS = 3.3 / LIGHT_AMPS;
/** The maker says 3V to 5V. */
const MAX_VOLTS = 5.5;
// The maker doesn't say which regulator is on the board. These are typical for one this small.
const DROPOUT_VOLTS = 0.1;
const LIMIT_AMPS = 0.25;
const IDLE_AMPS = 1e-5;

const screenOf = ({ memory }: PartInput) => memory.screen as Screen | undefined;
const chipVolts = (part: PartInput, answers: Pick<Answers, 'volts'>) =>
  voltsAcross(part, answers, '#3V3', 'GND') ?? 0;

const model: Model = {
  elements(part) {
    const [supply, ground] = [part.leg('#3V3'), part.leg('GND')];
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
      { id: 'chip', kind: 'resistor', a: supply, b: ground, ohms: CHIP_OHMS },
      { id: 'light', kind: 'resistor', a: supply, b: ground, ohms: LIGHT_OHMS },
    ];
  },
  flows: [['VCC', 'GND', 'regulator']],

  remember(part, answers): Memory {
    const volts = chipVolts(part, answers);
    if (volts < MIN_CHIP_VOLTS) return {};
    const { memory } = part;
    const reset = voltsAcross(part, answers, 'RST', 'GND');
    const isHeld = reset !== null && reset < LOW * volts;
    // The screen itself finds out about a reset with the next byte. This runs for circuits that are
    // only tried out too, and they must not clear the real one.
    const resets = ((memory.resets as number) ?? 0) + Number(isHeld && !memory.isHeld);
    return { screen: screenOf(part) ?? new Screen(), isHeld, resets };
  },
  spi: {
    clock: 'SCL',
    data: 'SDA',
    select: 'CS',
    others: ['DC'],
    receive(part, bytes, isHigh) {
      const { name, memory } = part;
      const screen = screenOf(part);
      if (!screen) return `The ${name} has no power. Connect its VCC to 3V3 and its GND to GND.`;
      if (memory.isHeld)
        return `The ${name} doesn’t listen, because its RST is at LOW. Connect RST to the pin that your code uses for it.`;
      screen.resetOnce(memory.resets as number);
      const missing = screen.receive(bytes, isHigh('DC'));
      return missing && `${missing} of the ${name} isn’t simulated, so you don’t see it here.`;
    },
  },

  reading(part, answers) {
    const light = Math.min(1, answers.amps('light') / LIGHT_AMPS);
    const picture = pictureOf(part);
    return {
      amps: answers.amps('regulator'),
      volts: voltsAcross(part, answers, 'VCC', 'GND'),
      light: Math.max(0, light),
      picture,
      text: describe(part, picture),
    };
  },
  warnings(part, answers) {
    const { name } = part;
    const volts = voltsAcross(part, answers, 'VCC', 'GND') ?? 0;
    const warnings: ModelWarning[] = [];
    if (volts > MAX_VOLTS)
      warnings.push({
        id: 'too-high',
        level: 'danger',
        title: 'Too much voltage for the screen',
        text: `It gets ${voltsText(volts)}. Use the 3V3 pin of your board.`,
      });
    if (volts < -0.5)
      warnings.push({
        id: 'swapped',
        level: 'danger',
        title: 'The power of the screen is backwards',
        text: 'A real one gets hot and breaks. VCC goes to + and GND goes to −.',
      });
    const tooHigh = ['SCL', 'SDA', 'RST', 'DC', 'CS'].filter(
      leg => (voltsAcross(part, answers, leg, 'GND') ?? 0) > MAX_LEG_VOLTS,
    );
    if (tooHigh.length)
      warnings.push({
        id: 'leg',
        level: 'danger',
        title: `Too much voltage on ${tooHigh.join(' and ')} of the screen`,
        text: 'These legs are made for 3.3V. Only VCC can take 5V.',
      });
    if (screenOf(part) && voltsAcross(part, answers, 'RST', 'GND') === null && pictureOf(part))
      warnings.push({
        id: 'reset',
        level: 'watch',
        title: 'RST of the screen isn’t connected',
        text: `It works here, but a real ${name} may stay dark. Connect RST to a pin of your board, and use that pin in your code.`,
      });
    return warnings;
  },
};
export default model;

/** Undefined while it is dark. */
function pictureOf(part: PartInput): Screen | undefined {
  const { isHeld, resets } = part.memory;
  const screen = screenOf(part);
  return screen?.isShowing && !isHeld && !screen.missed(resets as number) ? screen : undefined;
}

function describe(part: PartInput, picture?: Screen): string {
  if (!screenOf(part)) return 'It has no power.';
  if (part.memory.isHeld) return 'Its RST is at LOW, so it does nothing.';
  return picture
    ? 'It shows what your code draws.'
    : 'Its light is on, but it shows nothing until your code starts it.';
}
