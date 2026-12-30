import type { PartDef } from '../types';

// Placeholder: legs, shape and simulation are added in phase 3, after checking the datasheet.
export default {
  id: 'potentiometer-10k',
  name: '10K potentiometer',
  category: 'Buttons and knobs',
  quantity: 1,
  comingIn: 3,
  legs: 'rigid',
  pins: [],
  info: { what: 'A resistor that you can change by turning a knob.', direction: '', howTo: '' },
} satisfies PartDef;
