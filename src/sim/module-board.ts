// What small boards around a 3.3V chip have in common: power on VCC and GND, and a regulator that makes
// 3.3V out of it.
import { voltsAcross, voltsText, type Answers, type ModelWarning, type PartInput } from './model';
import type { Element } from './solver';

/** The 3.3V that the regulator makes. No leg is joined to it. */
export const SUPPLY = '#3V3';
/** Shops say that these boards take 3V to 5V. */
const MAX_VOLTS = 5.5;
// Shops never say which regulator is on a board. These are typical for one this small.
const DROPOUT_VOLTS = 0.1;
const IDLE_AMPS = 1e-5;

export const regulator = (part: PartInput, limit: number): Element => ({
  id: 'regulator',
  kind: 'regulator',
  input: part.leg('VCC'),
  output: part.leg(SUPPLY),
  ground: part.leg('GND'),
  volts: 3.3,
  dropout: DROPOUT_VOLTS,
  limit,
  idle: IDLE_AMPS,
});

export const chipVolts = (part: PartInput, answers: Pick<Answers, 'volts'>) =>
  voltsAcross(part, answers, SUPPLY, 'GND') ?? 0;

interface Signals {
  /** What the texts call the part. */
  name: string;
  /** The legs that go straight to the chip, and the most they can take. */
  legs: string[];
  maxVolts: number;
}
export function powerWarnings(
  part: PartInput,
  answers: Answers,
  { name, legs, maxVolts }: Signals,
): ModelWarning[] {
  const volts = voltsAcross(part, answers, 'VCC', 'GND') ?? 0;
  const warnings: ModelWarning[] = [];
  if (volts > MAX_VOLTS)
    warnings.push({
      id: 'too-high',
      level: 'danger',
      title: `Too much voltage for ${name}`,
      text: `It gets ${voltsText(volts)}. It is made for 3V to 5V. Use the 3V3 pin of your board.`,
    });
  if (volts < -0.5)
    warnings.push({
      id: 'swapped',
      level: 'danger',
      title: `The power of ${name} is backwards`,
      text: 'A real one gets hot and breaks. VCC goes to + and GND goes to −.',
    });
  const tooHigh = legs.filter(leg => (voltsAcross(part, answers, leg, 'GND') ?? 0) > maxVolts);
  if (tooHigh.length)
    warnings.push({
      id: 'leg',
      level: 'danger',
      title: `Too much voltage on ${tooHigh.join(' and ')} of ${name}`,
      text: 'These legs go straight to the chip, and it runs on 3.3V. Only VCC can take 5V.',
    });
  return warnings;
}
