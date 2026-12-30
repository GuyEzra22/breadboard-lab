import type { PartDef } from '../types';

export default {
  id: 'thermistor',
  name: 'Thermistor',
  category: 'Sensors',
  quantity: 1,
  keywords: 'temperature heat sensor ntc 103',
  legs: 'bendy',
  reach: { min: 1, max: 5 },
  pins: [
    { id: '1', name: 'Leg 1', info: 'Either end. Both legs are the same.', at: [0, 0] },
    { id: '2', name: 'Leg 2', info: 'The other end.', at: [2, 0] },
  ],
  info: {
    what: 'A resistor that changes with temperature. The warmer it gets, the more it lets through.',
    direction: 'No + or −. It works the same both ways round.',
    howTo:
      'Put it in line with a 10K resistor between + and −. The voltage between the two then follows the temperature. Use the slider to change how warm it is.',
    check:
      'The values are for the most common kind: 10K ohm at 25°C, and less when it gets warmer. The number 103 on it means 10K.',
  },
  props: { celsius: 25 },
  options: [
    {
      prop: 'celsius',
      label: 'Temperature',
      slider: { min: 0, max: 100, step: 1 },
      text: value => `${value}°C (${Math.round(value * 1.8 + 32)}°F)`,
    },
  ],
  shape: { kind: 'thermistor' },
  sim: { model: 'thermistor' },
} satisfies PartDef;
