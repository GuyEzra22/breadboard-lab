import { ampsText, voltsAcross, type Model } from '../model';

/** Small through-hole resistors in kits are normally rated for a quarter of a watt. */
const MAX_WATTS = 0.25;

const model: Model = {
  elements: part => [
    {
      id: 'body',
      kind: 'resistor',
      a: part.leg('1'),
      b: part.leg('2'),
      ohms: part.options.ohms as number,
    },
  ],
  flows: [['1', '2', 'body']],
  reading: (part, answers) => ({
    amps: answers.amps('body'),
    volts: voltsAcross(part, answers, '1', '2'),
  }),
  warnings(part, _answers, { amps, volts }) {
    const watts = Math.abs(amps * (volts ?? 0));
    if (watts <= MAX_WATTS) return [];
    return [
      {
        id: 'hot',
        level: 'danger',
        title: 'This resistor gets too hot',
        text: `${ampsText(Math.abs(amps))} flows through the ${part.name.toLowerCase()}. That’s ${watts.toFixed(1)} watts of heat, and a small resistor can take about 0.25. Use a bigger number of ohms.`,
      },
    ];
  },
};
export default model;
