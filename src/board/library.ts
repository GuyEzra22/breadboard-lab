// Saved circuits and settings, kept in the browser on this computer.
import { emptyCircuit, newId, type Circuit, type FindPart } from './circuit';
import { fromJson, toJson } from './file';

export type KeyValue = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
export interface Entry {
  id: string;
  name: string;
  updated: number;
}

const INDEX = 'bbl:index';
const CURRENT = 'bbl:current';
const QUANTITIES = 'bbl:quantities';
const SETTINGS = 'bbl:settings';
const key = (id: string) => `bbl:circuit:${id}`;

export interface Settings {
  splitRails: boolean;
  labels: boolean;
  night: boolean;
  sound: boolean;
  dots: boolean;
}

export class Library {
  constructor(
    private store: KeyValue,
    private find: FindPart,
  ) {}

  private read<T>(k: string, fallback: T): T {
    try {
      return (JSON.parse(this.store.getItem(k) ?? 'null') as T | null) ?? fallback;
    } catch {
      return fallback;
    }
  }

  list(): Entry[] {
    return this.read<Entry[]>(INDEX, []).sort((entry, b) => b.updated - entry.updated);
  }

  save(circuit: Circuit) {
    this.store.setItem(key(circuit.id), toJson(circuit));
    const rest = this.list().filter(entry => entry.id !== circuit.id);
    this.store.setItem(
      INDEX,
      JSON.stringify([{ id: circuit.id, name: circuit.name, updated: Date.now() }, ...rest]),
    );
    this.store.setItem(CURRENT, JSON.stringify(circuit.id));
  }

  load(id: string): { circuit: Circuit; skipped: string[] } | null {
    const text = this.store.getItem(key(id));
    if (!text) return null;
    try {
      const r = fromJson(text, this.find);
      return { circuit: { ...r.circuit, id }, skipped: r.skipped };
    } catch {
      return null;
    }
  }

  /** The circuit from last time, or a new empty one. */
  loadLast() {
    const id = this.read<string>(CURRENT, '');
    return (
      (id && this.load(id)) || { circuit: emptyCircuit(this.freeName('My circuit')), skipped: [] }
    );
  }

  /** Small pictures for the circuits window. Losing one doesn't matter, so a full storage is ignored. */
  setPicture(id: string, data: string) {
    try {
      this.store.setItem(`bbl:picture:${id}`, data);
    } catch {
      /* no room */
    }
  }
  picture(id: string) {
    return this.store.getItem(`bbl:picture:${id}`);
  }

  remove(id: string) {
    this.store.removeItem(`bbl:picture:${id}`);
    this.store.removeItem(key(id));
    this.store.setItem(INDEX, JSON.stringify(this.list().filter(entry => entry.id !== id)));
  }

  duplicate(circuit: Circuit): Circuit {
    return { ...circuit, id: newId(), name: this.freeName(`${circuit.name} copy`) };
  }

  freeName(base: string) {
    const names = new Set(this.list().map(entry => entry.name));
    if (!names.has(base)) return base;
    for (let n = 2; ; n++) if (!names.has(`${base} ${n}`)) return `${base} ${n}`;
  }

  quantity(partId: string, fallback: number) {
    return this.read<Record<string, number>>(QUANTITIES, {})[partId] ?? fallback;
  }
  setQuantity(partId: string, n: number) {
    this.store.setItem(QUANTITIES, JSON.stringify({ ...this.read(QUANTITIES, {}), [partId]: n }));
  }

  get settings(): Settings {
    return {
      splitRails: false,
      labels: false,
      night: false,
      sound: true,
      dots: true,
      ...this.read<Partial<Settings>>(SETTINGS, {}),
    };
  }
  set settings(s: Settings) {
    this.store.setItem(SETTINGS, JSON.stringify(s));
  }
}
