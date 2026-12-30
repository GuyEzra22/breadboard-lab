import type { PartDef } from '../types';

// Placeholder: legs, shape and simulation are added in phase 3, after checking the datasheet.
export default {
  id: 'led-rgb',
  name: 'RGB LED',
  category: 'Lights',
  quantity: 1,
  comingIn: 3,
  legs: 'rigid',
  pins: [],
  info: { what: 'Red, green and blue lights in one LED.', direction: '', howTo: '' },
} satisfies PartDef;
