// Saved circuits and settings, kept in the browser on this computer.
import { checkOwnPart, ownPartDef, type OwnPart } from '../parts/own';
import { emptyCircuit, newId, type Circuit, type FindPart } from './circuit';
import { fromJson, toJson } from './file';

export type KeyValue = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export interface Entry {
  id: string;
  name: string;
  updated: number;
}
export interface LoadedCircuit {
  circuit: Circuit;
  /** Why some parts were left out. */
  skipped: string[];
  /** Added parts that this circuit uses. */
  ownParts: OwnPart[];
}

export interface Settings {
  splitRails: boolean;
  labels: boolean;
  night: boolean;
  sound: boolean;
  dots: boolean;
  music: 'off' | 'lofi' | 'calm' | 'rain';
  /** From 0 to 100. */
  musicVolume: number;
  /** Width of the code editor next to the bench, in pixels. 0 = not chosen yet. */
  codeWidth: number;
  codeFullScreen: boolean;
  codeSidebar: boolean;
  codePanel: boolean;
  codeTheme: string;
}
const DEFAULT_SETTINGS: Settings = {
  splitRails: false,
  labels: false,
  night: false,
  sound: true,
  dots: true,
  music: 'off',
  musicVolume: 50,
  codeWidth: 0,
  codeFullScreen: false,
  codeSidebar: true,
  codePanel: true,
  codeTheme: 'vscode-dark',
};

const INDEX = 'bbl:index';
const CURRENT = 'bbl:current';
const QUANTITIES = 'bbl:quantities';
const SETTINGS = 'bbl:settings';
const OWN_PARTS = 'bbl:own-parts';
const circuitKey = (id: string) => `bbl:circuit:${id}`;
const pictureKey = (id: string) => `bbl:picture:${id}`;

export class Library {
  constructor(
    private store: KeyValue,
    private find: FindPart,
  ) {}

  private read<T>(key: string, fallback: T): T {
    try {
      return (JSON.parse(this.store.getItem(key) ?? 'null') as T | null) ?? fallback;
    } catch {
      return fallback;
    }
  }
  private write(key: string, value: unknown) {
    this.store.setItem(key, JSON.stringify(value));
  }

  /** Saved circuits, newest first. */
  list(): Entry[] {
    return this.read<Entry[]>(INDEX, []).sort((a, b) => b.updated - a.updated);
  }

  save(circuit: Circuit) {
    const { id, name } = circuit;
    this.store.setItem(circuitKey(id), toJson(circuit, this.find));
    const others = this.list().filter(entry => entry.id !== id);
    this.write(INDEX, [{ id, name, updated: Date.now() }, ...others]);
    this.write(CURRENT, id);
  }

  load(id: string): LoadedCircuit | null {
    const text = this.store.getItem(circuitKey(id));
    if (!text) return null;
    try {
      const { circuit, ...rest } = fromJson(text, this.find);
      return { circuit: { ...circuit, id }, ...rest };
    } catch {
      return null;
    }
  }

  /** Changes only the name. The rest of the saved text stays as it is. */
  rename(id: string, name: string) {
    const text = this.store.getItem(circuitKey(id));
    if (!text || !this.load(id)) return;
    this.store.setItem(circuitKey(id), JSON.stringify({ ...JSON.parse(text), name }, null, 2));
    this.write(
      INDEX,
      this.list().map(entry => (entry.id === id ? { ...entry, name, updated: Date.now() } : entry)),
    );
  }

  /** The circuit from last time, or a new empty one. */
  loadLast(): LoadedCircuit {
    return (
      this.load(this.read(CURRENT, '')) ?? {
        circuit: emptyCircuit(this.freeName('My circuit')),
        skipped: [],
        ownParts: [],
      }
    );
  }

  remove(id: string) {
    this.store.removeItem(pictureKey(id));
    this.store.removeItem(circuitKey(id));
    this.write(
      INDEX,
      this.list().filter(entry => entry.id !== id),
    );
  }

  duplicate(circuit: Circuit): Circuit {
    return { ...circuit, id: newId(), name: this.freeName(`${circuit.name} copy`) };
  }

  /** "My circuit", or "My circuit 2" when that name is taken. */
  freeName(base: string): string {
    const taken = new Set(this.list().map(entry => entry.name));
    let name = base;
    for (let number = 2; taken.has(name); number++) name = `${base} ${number}`;
    return name;
  }

  /** Small pictures for the circuits window. Losing one doesn't matter, so a full storage is ignored. */
  setPicture(id: string, dataUrl: string) {
    try {
      this.store.setItem(pictureKey(id), dataUrl);
    } catch {
      /* no room */
    }
  }
  picture(id: string) {
    return this.store.getItem(pictureKey(id));
  }

  quantity(partId: string, fallback: number) {
    return this.read<Record<string, number>>(QUANTITIES, {})[partId] ?? fallback;
  }
  setQuantity(partId: string, quantity: number) {
    this.write(QUANTITIES, { ...this.read(QUANTITIES, {}), [partId]: quantity });
  }

  /** The parts the person added with the form. */
  get ownParts(): OwnPart[] {
    const saved = this.read<unknown>(OWN_PARTS, []);
    return (Array.isArray(saved) ? saved : [])
      .map(checkOwnPart)
      .filter(own => typeof own !== 'string');
  }
  addOwnPart(own: OwnPart) {
    const { id } = ownPartDef(own);
    this.write(OWN_PARTS, [...this.ownParts.filter(other => ownPartDef(other).id !== id), own]);
  }
  removeOwnPart(id: string) {
    this.write(
      OWN_PARTS,
      this.ownParts.filter(own => ownPartDef(own).id !== id),
    );
    const { [id]: _, ...quantities } = this.read<Record<string, number>>(QUANTITIES, {});
    this.write(QUANTITIES, quantities);
  }

  get settings(): Settings {
    return { ...DEFAULT_SETTINGS, ...this.read<Partial<Settings>>(SETTINGS, {}) };
  }
  set settings(settings: Settings) {
    this.write(SETTINGS, settings);
  }
}
