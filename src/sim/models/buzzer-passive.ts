import { ampsText, voltsAcross, type Model } from '../model';

/** Typical for a 12 mm passive buzzer. The part's "Check your part" says that it can differ. */
const COIL_OHMS = 42;
/** Enough to pull its metal plate, which makes the click. */
const CLICK_AMPS = 0.01;

const model: Model = {
  elements: part => [
    { id: 'coil', kind: 'resistor', a: part.leg('+'), b: part.leg('-'), ohms: COIL_OHMS },
  ],
  flows: [['+', '-', 'coil']],
  reading(part, answers) {
    const amps = answers.amps('coil');
    const isPulled = Math.abs(amps) > CLICK_AMPS;
    return {
      amps,
      volts: voltsAcross(part, answers, '+', '-'),
      text: isPulled ? 'It clicked once. Steady power makes no tone.' : 'Silent.',
      ...(isPulled && { sound: 'click' as const }),
    };
  },
  warnings(_part, _answers, { amps, sound }) {
    if (!sound) return [];
    return [
      {
        id: 'steady',
        level: 'watch',
        title: 'This buzzer needs a signal',
        text: `Steady power sends ${ampsText(Math.abs(amps))} through it. It makes no tone and gets warm. Use the active buzzer if you want a beep.`,
      },
    ];
  },
};
export default model;
