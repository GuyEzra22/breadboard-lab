import { amount, WIRE_OHMS, type Model, type PartInput } from '../model';
import type { Element } from '../solver';

// Two AMS1117 regulators behind one switch. Datasheet: about 1.1V dropout, 5 mA for itself, limit from 1.1A.
const legs = (side: 'F' | 'B') => [`${side}+1`, `${side}+2`];
const GROUND = ['F-1', 'F-2', 'B-1', 'B-2'];
const wire = (id: string, a: string, b: string): Element => ({
  id,
  kind: 'resistor',
  a,
  b,
  ohms: WIRE_OHMS,
});
const volts = (p: PartInput, side: 'F' | 'B') => p.props[side === 'F' ? 'front' : 'back'];

const model: Model = {
  elements(p) {
    const g = p.leg('in-');
    const sw = p.leg('#switched');
    const r5 = p.leg('5V-1');
    const r3 = p.leg('3V-1');
    const out: Element[] = [];
    const regulator = (id: string, output: string, v: number): Element => ({
      id,
      kind: 'regulator',
      input: sw,
      output,
      ground: g,
      volts: v,
      dropout: 1.1,
      limit: 1.1,
      idle: 0.005,
    });
    out.push(regulator('reg5', r5, 5), regulator('reg3', r3, 3.3));
    if (p.props.on) out.push(wire('switch', p.leg('in+'), sw));
    out.push(wire('5V', r5, p.leg('5V-2')), wire('3V', r3, p.leg('3V-2')));
    for (const x of [...GROUND, 'G1', 'G2', 'G3', 'G4']) out.push(wire(x, p.leg(x), g));
    for (const side of ['F', 'B'] as const) {
      const from = volts(p, side) === '5' ? r5 : volts(p, side) === '3.3' ? r3 : null;
      if (from) for (const x of legs(side)) out.push(wire(x, from, p.leg(x)));
      else out.push(wire(`${side}+`, p.leg(legs(side)[0]!), p.leg(legs(side)[1]!)));
    }
    return out;
  },
  flows: [
    ...[...legs('F'), ...legs('B')].map((x): [string, string, string] => ['in+', x, x]),
    ...GROUND.map((x): [string, string, string] => [x, 'in-', x]),
  ],
  reading(p, a) {
    const vin = a.volts(p.leg('in+'));
    const gnd = a.volts(p.leg('in-'));
    const amps = a.amps('reg5') + a.amps('reg3');
    const live = !!p.props.on && vin !== null && gnd !== null && vin - gnd > 3;
    const side = (s: 'F' | 'B') =>
      volts(p, s) === 'off' ? 'off' : amount((a.volts(p.leg(`${s}+1`)) ?? 0) - (gnd ?? 0), 'V');
    return {
      amps,
      volts: vin === null || gnd === null ? null : vin - gnd,
      light: live ? 1 : 0,
      text:
        vin === null
          ? 'No power. Plug a 9V battery or the 9V adapter into the round socket.'
          : !live
            ? 'Switched off. Click its white button.'
            : `On. Front rails: ${side('F')}. Back rails: ${side('B')}.`,
    };
  },
  warnings(p, a, r) {
    if (!p.props.on || r.volts === null) return [];
    const out: ReturnType<NonNullable<Model['warnings']>> = [];
    const shorted = (
      [
        ['reg5', '5V-1'],
        ['reg3', '3V-1'],
      ] as const
    ).some(
      ([id, leg]) =>
        a.state(id) === 'limit' && (a.volts(p.leg(leg)) ?? 0) - (a.volts(p.leg('in-')) ?? 0) < 1,
    );
    if (shorted)
      out.push({
        id: 'short',
        level: 'danger',
        title: 'Short circuit',
        text: 'The + and − sides are joined with almost nothing in between, so far too much current flows. On a real board things get very hot. Switch the module off and take out the wire outlined in red.',
      });
    else if (r.amps > 0.7)
      out.push({
        id: 'overload',
        level: 'danger',
        title: 'Too much current for the power module',
        text: `Your circuit takes ${amount(r.amps, 'A')}. The module can give about 0.7 A.`,
      });
    if (r.volts < 6.5 && !shorted)
      out.push({
        id: 'low',
        level: 'watch',
        title: 'The power source is too weak',
        text: `The module gets ${amount(r.volts, 'V')}, but it needs 6.5V to 12V to make a steady 5V. Use a new battery or the adapter.`,
      });
    if (r.volts > 12.2)
      out.push({
        id: 'high',
        level: 'danger',
        title: 'Wrong voltage into the module',
        text: `The module gets ${amount(r.volts, 'V')}. More than 12V can break it.`,
      });
    return out;
  },
};
export default model;
