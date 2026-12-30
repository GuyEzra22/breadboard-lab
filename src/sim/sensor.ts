// A resistor whose ohms depend on its surroundings.
import type { Props } from '../parts/types';
import { ampsText, ohmsText, voltsAcross, type Model } from './model';

export const sensor = (ohmsFor: (props: Props) => number, maxWatts: number): Model => ({
  elements: part => [
    {
      id: 'body',
      kind: 'resistor',
      a: part.leg('1'),
      b: part.leg('2'),
      ohms: ohmsFor(part.props),
    },
  ],
  flows: [['1', '2', 'body']],
  reading: (part, answers) => ({
    amps: answers.amps('body'),
    volts: voltsAcross(part, answers, '1', '2'),
    text: `It has about ${ohmsText(ohmsFor(part.props))} now.`,
  }),
  warnings(part, _answers, { amps, volts }) {
    if (Math.abs(amps * (volts ?? 0)) <= maxWatts) return [];
    return [
      {
        id: 'hot',
        level: 'danger',
        title: `Too much current for the ${part.name.toLowerCase()}`,
        text: `${ampsText(Math.abs(amps))} flows through it, and it gets too hot. Put a resistor in line with it.`,
      },
    ];
  },
});
