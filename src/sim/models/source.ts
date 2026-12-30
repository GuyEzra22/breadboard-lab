import { voltsAcross, type Model } from '../model';

/** A battery or wall adapter: a steady voltage with a little resistance inside. */
const model: Model = {
  elements: part => [
    {
      id: 'cell',
      kind: 'battery',
      plus: part.leg('+'),
      minus: part.leg('-'),
      volts: (part.props.volts ?? part.options.volts) as number,
      ohms: part.options.ohms as number,
    },
  ],
  flows: [['-', '+', 'cell']],
  reading: (part, answers) => ({
    amps: answers.amps('cell'),
    volts: voltsAcross(part, answers, '+', '-'),
  }),
};
export default model;
