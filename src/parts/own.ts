// Parts the person adds with the form. What they filled in is kept and shared. The rest is made from it.
import { ceramic, electrolytic } from './capacitor';
import { led } from './led';
import { ohmsText, resistor } from './resistor';
import type { PartDef, PinDef } from './types';

export type OwnPart = { quantity: number } & (
  | { kind: 'resistor'; ohms: number }
  | { kind: 'led'; color: string }
  | { kind: 'electrolytic'; microfarads: number; volts: number }
  | { kind: 'ceramic'; picofarads: number }
  /** Anything else. It can be placed and wired, but it isn't simulated. */
  | { kind: 'other'; id: string; name: string; what: string; legs: string[]; rows: 1 | 2 }
);
export type OwnKind = OwnPart['kind'];

/** LED colors that aren't in the kit. The voltages are typical for these colors. */
export const OWN_LED_COLORS: Record<string, { lens: string; volts: number }> = {
  orange: { lens: '#ff7a1a', volts: 2 },
  pink: { lens: '#ff6fb0', volts: 3.1 },
  purple: { lens: '#8a3cff', volts: 3.2 },
  'warm white': { lens: '#ffe2b0', volts: 3.1 },
};

const MAX_QUANTITY = 999;
const MAX_LEGS = 40;
const MAX_NAME = 40;
const MAX_LEG_NAME = 20;
const MAX_WHAT = 300;

const between = (value: unknown, min: number, max: number): value is number =>
  typeof value === 'number' && value >= min && value <= max;
const isText = (value: unknown, max: number): value is string =>
  typeof value === 'string' && value.trim() !== '' && value.trim().length <= max;
/** Color bands and printed codes only have room for two digits and a number of zeros. */
const hasTwoDigits = (value: number) => Number(value.toPrecision(2)) === value;

/** Returns the checked part, or what is wrong with it in plain words. Files from outside come here too. */
export function checkOwnPart(raw: unknown): OwnPart | string {
  if (typeof raw !== 'object' || raw === null) return 'This part is damaged.';
  const part = raw as Record<string, unknown>;
  const { kind, quantity } = part;
  if (!between(quantity, 1, MAX_QUANTITY) || !Number.isInteger(quantity))
    return `Type how many you own, from 1 to ${MAX_QUANTITY}.`;

  switch (kind) {
    case 'resistor': {
      const { ohms } = part;
      if (!between(ohms, 1, 1e7)) return 'Type a value from 1 ohm to 10M ohm.';
      if (!hasTwoDigits(ohms)) return 'Use a value with two digits, like 470 ohm or 4.7K ohm.';
      return { kind, quantity, ohms };
    }
    case 'led': {
      const { color } = part;
      if (typeof color !== 'string' || !Object.hasOwn(OWN_LED_COLORS, color))
        return 'Pick a color.';
      return { kind, quantity, color };
    }
    case 'electrolytic': {
      const { microfarads, volts } = part;
      if (!between(microfarads, 0.1, 10000)) return 'Type a value from 0.1 to 10000 uF.';
      if (!between(volts, 1, 1000)) return 'Type the voltage that is printed on it, like 25.';
      return { kind, quantity, microfarads, volts };
    }
    case 'ceramic': {
      const { picofarads } = part;
      if (!between(picofarads, 10, 1e7)) return 'Type a value from 10 pF to 10 uF.';
      if (!hasTwoDigits(picofarads)) return 'Use a value with two digits, like 22 pF or 4.7 nF.';
      return { kind, quantity, picofarads };
    }
    case 'other': {
      const { id, name, what, legs, rows } = part;
      if (typeof id !== 'string' || !/^[a-z0-9]{1,20}$/.test(id)) return 'This part is damaged.';
      if (!isText(name, MAX_NAME)) return `Type a name of up to ${MAX_NAME} letters.`;
      if (!isText(what, MAX_WHAT)) return `Say in up to ${MAX_WHAT} letters what it does.`;
      if (!Array.isArray(legs) || !between(legs.length, 2, MAX_LEGS))
        return `Type a name for each leg. A part has 2 to ${MAX_LEGS} legs.`;
      if (!legs.every(leg => isText(leg, MAX_LEG_NAME)))
        return `Keep each leg’s name under ${MAX_LEG_NAME + 1} letters.`;
      if (rows !== 1 && rows !== 2) return 'Pick how its legs stand.';
      if (rows === 2 && legs.length % 2) return 'With two rows, the number of legs must be even.';
      const names = legs.map(leg => (leg as string).trim());
      return { kind, quantity, id, name: name.trim(), what: what.trim(), legs: names, rows };
    }
    default:
      return 'Pick what kind of part it is.';
  }
}

/** Everything the app needs to know about the part. */
export function ownPartDef(own: OwnPart): PartDef {
  return { ...definitionOf(own), id: idOf(own), quantity: own.quantity, own };
}

/** The same value always gets the same id, so a part from a shared file isn't added twice. */
function idOf(own: OwnPart): string {
  switch (own.kind) {
    case 'resistor':
      return `own-resistor-${own.ohms}`;
    case 'led':
      return `own-led-${own.color.replace(' ', '-')}`;
    case 'electrolytic':
      return `own-electrolytic-${own.microfarads}uf-${own.volts}v`;
    case 'ceramic':
      return `own-ceramic-${own.picofarads}pf`;
    case 'other':
      return `own-${own.id}`;
  }
}

function definitionOf(own: OwnPart): PartDef {
  const { quantity } = own;
  switch (own.kind) {
    case 'resistor':
      return resistor(own.ohms, quantity, `This one is ${ohmsText(own.ohms)}.`);
    case 'led': {
      const { lens, volts } = OWN_LED_COLORS[own.color]!;
      return led(own.color, lens, [{ value: volts, label: `${volts}V` }]);
    }
    case 'electrolytic':
      return electrolytic(own.microfarads, { ...canOf(own.microfarads), volts: own.volts });
    case 'ceramic': {
      const { picofarads } = own;
      const farads = picofarads * 1e-12;
      return ceramic(faradsText(picofarads), { print: printedCode(picofarads), farads, quantity });
    }
    case 'other':
      return otherPart(own);
  }
}

/** Usual sizes in mm, and the usual resistance inside: less in a bigger can. */
function canOf(microfarads: number) {
  const ohms = Number(Math.max(0.05, 130 / microfarads).toPrecision(2));
  if (microfarads < 47) return { ohms, diameter: 5, height: 11 };
  if (microfarads < 330) return { ohms, diameter: 8, height: 11.5 };
  return { ohms, diameter: 10, height: 16 };
}

function faradsText(picofarads: number): string {
  if (picofarads >= 1e6) return `${picofarads / 1e6}uF`;
  if (picofarads >= 1e3) return `${picofarads / 1e3}nF`;
  return `${picofarads}pF`;
}
/** Two digits and the number of zeros: 104 is 10 and four zeros, in pF. */
function printedCode(picofarads: number): string {
  if (picofarads < 100) return String(picofarads);
  const digits = String(Math.round(picofarads));
  return `${digits.slice(0, 2)}${digits.length - 2}`;
}

function otherPart(own: Extract<OwnPart, { kind: 'other' }>): PartDef {
  const { name, what, legs, rows, quantity } = own;
  const perRow = legs.length / rows;
  const pins = legs.map((leg, i): PinDef => {
    const at: PinDef['at'] = i < perRow ? [i, 0] : [legs.length - 1 - i, -3];
    const number = String(i + 1);
    return { id: number, name: `Leg ${number} (${leg})`, short: leg, info: '', at };
  });
  const middle = (perRow - 1) / 2;
  const isChip = rows === 2;
  return {
    id: '',
    name,
    category: 'Other parts',
    quantity,
    legs: 'rigid',
    pins,
    body: isChip
      ? { w: perRow - 0.1, d: 2.5, cx: middle, cz: -1.5 }
      : { w: perRow, d: 0.9, cx: middle, cz: 0 },
    info: {
      what,
      direction: isChip
        ? 'Leg 1 is at the front left. The numbers go to the right, then come back along the other side.'
        : 'Leg 1 is on the left when you read the name.',
      howTo: isChip
        ? 'Place it across the groove in the middle of the board. Check its datasheet for what each leg needs.'
        : 'Put each leg in its own column. Check its datasheet for what each leg needs.',
      check: 'You added this part yourself, so the app can’t check its legs or its limits.',
    },
    shape: { kind: isChip ? 'chip' : 'card', perSide: perRow, print: name },
  };
}
