// The open circuit with undo and redo.
// Circuits are never changed in place, so a step back is just the old value.
import type { Sketch } from '../code/sketch';
import { without, type Circuit, type Item } from './circuit';

const MAX_STEPS = 200;

export class Editor {
  private past: Item[][] = [];
  private future: Item[][] = [];
  private listeners: (() => void)[] = [];
  private codeListeners: (() => void)[] = [];
  constructor(public circuit: Circuit) {}

  onChange(listener: () => void) {
    this.listeners.push(listener);
  }
  onCodeChange(listener: () => void) {
    this.codeListeners.push(listener);
  }
  private emit() {
    for (const listener of this.listeners) listener();
  }

  get items() {
    return this.circuit.items;
  }
  get canUndo() {
    return this.past.length > 0;
  }
  get canRedo() {
    return this.future.length > 0;
  }

  setItems(items: Item[]) {
    this.past.push(this.items);
    if (this.past.length > MAX_STEPS) this.past.shift();
    this.future = [];
    this.circuit = { ...this.circuit, items };
    this.emit();
  }
  add(item: Item) {
    this.setItems([...this.items, item]);
  }
  replace(item: Item) {
    this.setItems(this.items.map(other => (other.id === item.id ? item : other)));
  }
  /** Changes an item as part of the last step, so a whole slider drag is undone at once. */
  adjust(item: Item) {
    const items = this.items.map(other => (other.id === item.id ? item : other));
    this.circuit = { ...this.circuit, items };
    this.emit();
  }
  remove(id: string) {
    this.setItems(without(this.items, id));
  }
  item(id: string | null) {
    return this.items.find(item => item.id === id);
  }

  undo() {
    this.step(this.past, this.future);
  }
  redo() {
    this.step(this.future, this.past);
  }
  private step(from: Item[][], to: Item[][]) {
    const items = from.pop();
    if (!items) return;
    to.push(this.items);
    this.circuit = { ...this.circuit, items };
    this.emit();
  }

  /** Not a step to undo: the text box has its own undo. */
  setCode(id: string, sketch: Sketch) {
    this.circuit = { ...this.circuit, code: { ...this.circuit.code, [id]: sketch } };
    for (const listener of this.codeListeners) listener();
  }
  rename(name: string) {
    this.circuit = { ...this.circuit, name };
    this.emit();
  }
  open(circuit: Circuit) {
    this.circuit = circuit;
    this.past = [];
    this.future = [];
    this.emit();
  }
}
