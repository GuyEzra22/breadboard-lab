import { ampsText, ohmsText, voltsAcross, voltsText, type Model, type PartInput } from '../model';

// Bourns 3296 datasheet: 0.5 watt. Turned all the way, less than 100 ohm is left.
const MAX_WATTS = 0.5;
const END_OHMS = 10;

function sides({ props, options }: PartInput) {
  const whole = options.ohms as number;
  const share = (props.turned as number) / 100;
  return {
    toLeg1: Math.max(END_OHMS, whole * share),
    toLeg3: Math.max(END_OHMS, whole * (1 - share)),
  };
}

const model: Model = {
  elements(part) {
    const { toLeg1, toLeg3 } = sides(part);
    return [
      { id: 'side1', kind: 'resistor', a: part.leg('1'), b: part.leg('2'), ohms: toLeg1 },
      { id: 'side3', kind: 'resistor', a: part.leg('2'), b: part.leg('3'), ohms: toLeg3 },
    ];
  },
  flows: [
    ['1', '2', 'side1'],
    ['2', '3', 'side3'],
  ],
  reading(part, answers) {
    const { toLeg1, toLeg3 } = sides(part);
    const middle = answers.volts(part.leg('2'));
    const ohms = `From the middle leg: ${ohmsText(toLeg1)} to leg 1, ${ohmsText(toLeg3)} to leg 3.`;
    return {
      amps: Math.max(Math.abs(answers.amps('side1')), Math.abs(answers.amps('side3'))),
      volts: voltsAcross(part, answers, '1', '3'),
      text: middle === null ? ohms : `The middle leg is at ${voltsText(middle)}. ${ohms}`,
    };
  },
  warnings(part, answers, { amps }) {
    const { toLeg1, toLeg3 } = sides(part);
    const watts = answers.amps('side1') ** 2 * toLeg1 + answers.amps('side3') ** 2 * toLeg3;
    if (watts <= MAX_WATTS) return [];
    return [
      {
        id: 'hot',
        level: 'danger',
        title: 'Too much current for the potentiometer',
        text: `${ampsText(amps)} flows through it. Turned to one end, it hardly limits the current. Put a 220 ohm resistor in line with it.`,
      },
    ];
  },
};
export default model;
