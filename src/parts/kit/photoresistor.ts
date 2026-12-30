import type { PartDef } from '../types';

/** Light is saved as a power of ten, because eyes and this part both work that way: 2 is 100 lux. */
function lightText(light: number): string {
  const lux = Number((10 ** light).toPrecision(1));
  const names = [
    [0, 'Dark'],
    [1, 'Very dim'],
    [2, 'Dim room'],
    [3, 'Bright room'],
  ] as const;
  const name = names.find(([below]) => light < below)?.[1] ?? 'Daylight';
  return `${name}, about ${lux} lux`;
}

export default {
  id: 'photoresistor',
  name: 'Photoresistor',
  category: 'Sensors',
  quantity: 2,
  keywords: 'light sensor ldr gl5528',
  legs: 'bendy',
  reach: { min: 1, max: 5 },
  pins: [
    { id: '1', name: 'Leg 1', info: 'Either end. Both legs are the same.', at: [0, 0] },
    { id: '2', name: 'Leg 2', info: 'The other end.', at: [2, 0] },
  ],
  info: {
    what: 'A resistor that changes with light. In the dark it lets almost nothing through, and in bright light it lets a lot through.',
    direction: 'No + or −. It works the same both ways round.',
    howTo:
      'Put it in line with a resistor. Then use the slider to change the light that falls on it. The slider counts in lux, the unit for how much light reaches a place. Only the slider changes it here: a lit LED next to it does nothing.',
    check:
      'The values are for a GL5528, the most common kind. It has 10K to 20K ohm in dim light, and yours can differ a lot.',
  },
  props: { light: 2.5 },
  options: [
    {
      prop: 'light',
      label: 'Light on it',
      slider: { min: -2, max: 4, step: 0.1 },
      text: lightText,
    },
  ],
  shape: { kind: 'photoresistor' },
  sim: { model: 'photoresistor' },
} satisfies PartDef;
