import { chipVolts, powerWarnings, regulator, SUPPLY } from '../module-board';
import { Screen } from '../screen';
import { voltsAcross, type Memory, type Model, type PartInput } from '../model';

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
/** Typical for a regulator this small. The maker doesn't say which one it is. */
const LIMIT_AMPS = 0.25;

const screenOf = ({ memory }: PartInput) => memory.screen as Screen | undefined;

const model: Model = {
  elements(part) {
    const [supply, ground] = [part.leg(SUPPLY), part.leg('GND')];
    return [
      regulator(part, LIMIT_AMPS),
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
    reset: 'RST',
    listener: part => (part.memory.isHeld ? undefined : screenOf(part)),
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
  warnings: (part, answers) =>
    powerWarnings(part, answers, {
      name: 'the screen',
      legs: ['SCL', 'SDA', 'RST', 'DC', 'CS'],
      maxVolts: MAX_LEG_VOLTS,
    }),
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
