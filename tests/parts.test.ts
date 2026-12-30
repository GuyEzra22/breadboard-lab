import { readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PARTS, partDef } from '../src/parts';
import { hasModel } from '../src/sim/simulate';
import { bandColors } from '../src/parts/resistor';

const shapes = new Set(readdirSync('src/view/shapes').map(f => f.replace('.ts', '')));

describe('part files', () => {
  it('match the kit list', () => {
    const q = Object.fromEntries(PARTS.map(p => [p.id, p.quantity]));
    expect(q).toMatchObject({
      'resistor-220': 30,
      'resistor-10': 10,
      'resistor-100': 10,
      'resistor-330': 10,
      'resistor-1000': 10,
      'resistor-2000': 10,
      'resistor-5100': 10,
      'resistor-10000': 10,
      'resistor-100000': 10,
      'resistor-1000000': 10,
      'led-red': 10,
      'led-yellow': 10,
      'led-blue': 10,
      'led-green': 10,
      'led-white': 10,
      'led-rgb': 1,
      'push-button': 10,
      'jumper-wires': 65,
      'dupont-wires': 20,
      'pin-header': 2,
      'power-module': 1,
      'chip-74hc595': 1,
      'optocoupler-4n35': 1,
      'potentiometer-10k': 1,
      'buzzer-active': 1,
      'buzzer-passive': 1,
      photoresistor: 2,
      thermistor: 1,
      'capacitor-100uf': 5,
      'capacitor-10uf': 5,
      'capacitor-22pf': 10,
      'capacitor-100nf': 10,
      'transistor-pn2222': 5,
      diode: 5,
      'battery-9v': 1,
      'adapter-9v': 1,
    });
    expect(PARTS).toHaveLength(38);
  });
  it('have legs, text and an existing shape once they can be placed', () => {
    for (const p of PARTS.filter(p => !p.comingIn)) {
      expect(p.pins.length, p.id).toBeGreaterThanOrEqual(2);
      expect(new Set(p.pins.map(x => x.id)).size, p.id).toBe(p.pins.length);
      expect(p.pins[0]!.at, p.id).toEqual([0, 0]);
      expect(shapes.has(p.shape!.kind), p.id).toBe(true);
      expect(hasModel(p.sim!.model), p.id).toBe(true);
      expect(p.info.what && p.info.direction && p.info.howTo, p.id).toBeTruthy();
    }
  });
  it('give the right resistor colors', () => {
    expect(bandColors(220, 2)).toEqual(['red', 'red', 'brown', 'gold']);
    expect(bandColors(10, 2)).toEqual(['brown', 'black', 'black', 'gold']);
    expect(bandColors(5100, 2)).toEqual(['green', 'brown', 'red', 'gold']);
    expect(bandColors(1000000, 2)).toEqual(['brown', 'black', 'green', 'gold']);
    expect(bandColors(220, 3)).toEqual(['red', 'red', 'black', 'black', 'brown']);
    expect(bandColors(10, 3)).toEqual(['brown', 'black', 'black', 'gold', 'brown']);
    expect(bandColors(5100, 3)).toEqual(['green', 'brown', 'black', 'brown', 'brown']);
  });
  it('mark direction only on parts that have one', () => {
    expect(partDef('led-red')!.pins.map(p => p.polarity)).toEqual(['+', '-']);
    expect(partDef('push-button')!.pins.some(p => p.polarity)).toBe(false);
  });
});
