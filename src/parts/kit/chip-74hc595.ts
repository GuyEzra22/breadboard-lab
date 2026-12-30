import type { PartDef } from '../types';

// Placeholder: legs, shape and simulation are added in phase 4, after checking the datasheet.
export default {
  id: 'chip-74hc595',
  name: '74HC595 chip',
  category: 'Chips and transistors',
  quantity: 1,
  comingIn: 4,
  legs: 'rigid',
  pins: [],
  info: { what: 'Controls 8 outputs using only 3 wires.', direction: '', howTo: '' },
} satisfies PartDef;
