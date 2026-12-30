import { WIRE_OHMS, type Model } from '../model';

const model: Model = {
  elements: p => [{ id: 'w', kind: 'resistor', a: p.leg('1'), b: p.leg('2'), ohms: WIRE_OHMS }],
  flows: [['1', '2', 'w']],
  reading: (p, a) => ({ amps: a.amps('w'), volts: a.volts(p.leg('1')) }),
};
export default model;
