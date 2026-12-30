// The open circuit with undo and redo. Circuits are never changed in place, so a step is just the old value.
import { without, type Circuit, type Item } from './circuit';

export class Editor {
  private past: Item[][] = [];
  private future: Item[][] = [];
  private listeners: (() => void)[] = [];
  constructor(public circuit: Circuit) {}

  onChange(f: () => void) {
    this.listeners.push(f);
  }
  private emit() {
    for (const f of this.listeners) f();
  }

  get canUndo() {
    return this.past.length > 0;
  }
  get canRedo() {
    return this.future.length > 0;
  }

  setItems(items: Item[]) {
    this.past.push(this.circuit.items);
    if (this.past.length > 200) this.past.shift();
    this.future = [];
    this.circuit = { ...this.circuit, items };
    this.emit();
  }
  add(item: Item) {
    this.setItems([...this.circuit.items, item]);
  }
  replace(item: Item) {
    this.setItems(this.circuit.items.map(i => (i.id === item.id ? item : i)));
  }
  remove(id: string) {
    this.setItems(without(this.circuit.items, id));
  }
  item(id: string | null) {
    return this.circuit.items.find(i => i.id === id);
  }

  private step(from: Item[][], to: Item[][]) {
    const items = from.pop();
    if (!items) return;
    to.push(this.circuit.items);
    this.circuit = { ...this.circuit, items };
    this.emit();
  }
  undo() {
    this.step(this.past, this.future);
  }
  redo() {
    this.step(this.future, this.past);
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
