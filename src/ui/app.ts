// Shared state for the panels and the mouse handling.
import { countLeft } from '../board/circuit';
import { nets, trace } from '../board/connect';
import { Editor } from '../board/history';
import type { Library, Settings } from '../board/library';
import { partDef } from '../parts';
import type { PartDef } from '../parts/types';
import { simulate, type Simulation } from '../sim/simulate';
import type { SceneView } from '../view/scene';
import type { Studio } from '../view/studio';
import { hideToast, toast } from './dom';
import type { Sound } from './sound';

export type Selection =
  { type: 'item'; id: string } | { type: 'hole'; id: string } | { type: 'part'; id: string } | null;

export class App {
  selection: Selection = null;
  wireColor = '#d92b2b';
  /** True while the step-by-step guide runs, so other panels stay quiet. */
  guiding = false;
  xray = false;
  sim: Simulation;
  /** Buttons held down with the mouse, and ones set to stay down. Not saved: nobody holds a button forever. */
  private pressing: string | null = null;
  private scolded = false;
  readonly heldDown = new Set<string>();
  private listeners: (() => void)[] = [];
  constructor(
    readonly editor: Editor,
    readonly library: Library,
    readonly scene: SceneView,
    readonly studio: Studio,
    readonly sound: Sound,
  ) {
    this.sim = this.solve();
    editor.onChange(() => {
      // The user moved on, so an old "that doesn't fit" message is no longer true.
      if (this.scolded) {
        hideToast();
        this.scolded = false;
      }
      if (this.selection?.type === 'item' && !editor.item(this.selection.id)) this.selection = null;
      for (const id of this.heldDown) if (!editor.item(id)) this.heldDown.delete(id);
      this.sim = this.solve();
      this.showNets();
      this.changed();
    });
  }
  get pressed(): ReadonlySet<string> {
    return new Set(this.pressing ? [...this.heldDown, this.pressing] : this.heldDown);
  }
  get conditions() {
    return { split: this.settings.splitRails, pressed: this.pressed };
  }
  private solve() {
    return simulate(this.editor.circuit.items, partDef, this.conditions);
  }
  /** Presses a button with the mouse or keyboard. null lets go. */
  press(id: string | null) {
    if (id === this.pressing) return;
    this.pressing = id;
    this.sound.play(id ? 'press' : 'release');
    this.sim = this.solve();
    this.changed();
  }
  toggleHeld(id: string) {
    if (!this.heldDown.delete(id)) this.heldDown.add(id);
    this.sound.play('press');
    this.sim = this.solve();
    this.changed();
  }
  /** Changes a setting of a placed part, like a switch or a jumper. */
  setProp(id: string, prop: string, value: string | number | boolean) {
    const item = this.editor.item(id);
    if (item) {
      this.sound.play('press');
      this.editor.replace({ ...item, props: { ...item.props, [prop]: value } });
    }
  }

  onChange(f: () => void) {
    this.listeners.push(f);
  }
  changed() {
    for (const f of this.listeners) f();
  }
  select(s: Selection) {
    this.selection = s;
    this.changed();
  }
  get selectedItem() {
    return this.selection?.type === 'item' ? this.editor.item(this.selection.id) : undefined;
  }

  get settings() {
    return this.library.settings;
  }
  set(s: Partial<Settings>) {
    this.library.settings = { ...this.library.settings, ...s };
    this.changed();
  }
  setXray(on: boolean) {
    this.xray = on;
    this.scene.setXray(on);
    this.changed();
  }
  setSplit(on: boolean) {
    this.library.settings = { ...this.settings, splitRails: on };
    this.sim = this.solve();
    this.changed();
    this.scene.board.setSplit(on);
    this.showNets();
    this.scene.wake();
  }
  showNets() {
    this.scene.board.setNets(nets(this.editor.circuit.items, partDef, this.settings.splitRails));
    this.scene.wake();
  }
  trace(hole: string) {
    return trace(this.editor.circuit.items, partDef, hole, this.settings.splitRails);
  }

  no(text: string, ms?: number) {
    this.scolded = true;
    this.sound.play('no');
    toast(text, ms);
  }
  quantity(def: PartDef) {
    return this.library.quantity(def.cutFrom?.part ?? def.id, def.quantity);
  }
  setQuantity(def: PartDef, n: number) {
    this.library.setQuantity(def.cutFrom?.part ?? def.id, n);
    this.changed();
  }
  left(def: PartDef) {
    return countLeft(this.editor.circuit, partDef, def, this.quantity(def));
  }
  /** Says why when there are none left. */
  hasLeft(def: PartDef): boolean {
    if (this.left(def) > 0) return true;
    this.no(
      `You have no more of these left (${def.name}). If you own more, click its bin and change the number.`,
      6500,
    );
    return false;
  }
}
