import { WIRE_OHMS, type Model } from '../model';

const model: Model = {
  conductor: true,
  elements: part => [
    { id: 'wire', kind: 'resistor', a: part.leg('1'), b: part.leg('2'), ohms: WIRE_OHMS },
  ],
  flows: [['1', '2', 'wire']],
  reading: (part, answers) => ({
    amps: answers.amps('wire'),
    volts: answers.volts(part.leg('1')),
  }),
};
export default model;
