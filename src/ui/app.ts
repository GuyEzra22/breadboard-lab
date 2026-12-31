// Shared state for the panels and the mouse handling.
import { countLeft } from '../board/circuit';
import { nets, trace } from '../board/connect';
import type { Editor } from '../board/history';
import type { Library, Settings } from '../board/library';
import { addToTray, partDef, PARTS, takeFromTray } from '../parts';
import type { OwnPart } from '../parts/own';
import type { PartDef } from '../parts/types';
import { RED_WIRE } from '../parts/wire-colors';
import type { Simulation } from '../sim/simulate';
import { Timeline } from '../sim/timeline';
import type { SceneView } from '../view/scene';
import type { Studio } from '../view/studio';
import { hideToast, toast } from './dom';
import type { Sound } from './sound';

/** item: a part on the board. part: a bin in the tray. */
export type Selection = { type: 'item' | 'hole' | 'part'; id: string } | null;

export class App {
  selection: Selection = null;
  wireColor = RED_WIRE;
  /** True while the step-by-step guide runs, so other panels stay quiet. */
  guiding = false;
  xray = false;
  sim: Simulation;
  /** Buttons set to stay down. Not saved: nobody holds a button forever. */
  readonly heldDown = new Set<string>();
  /** The button held down with the mouse or keyboard. */
  private pressing: string | null = null;
  private refused = false;
  private listeners: (() => void)[] = [];
  private readingListeners: (() => void)[] = [];
  private timeline = new Timeline(partDef);
  private circuitId: string;

  constructor(
    readonly editor: Editor,
    readonly library: Library,
    readonly scene: SceneView,
    readonly studio: Studio,
    readonly sound: Sound,
  ) {
    this.circuitId = editor.circuit.id;
    this.sim = this.solve();
    editor.onChange(() => this.circuitChanged());
  }

  private circuitChanged() {
    // The person moved on, so an old "that doesn't fit" message is no longer true.
    if (this.refused) hideToast();
    this.refused = false;
    if (this.selection?.type === 'item' && !this.selectedItem) this.selection = null;
    for (const id of this.heldDown) if (!this.editor.item(id)) this.heldDown.delete(id);
    if (this.editor.circuit.id !== this.circuitId) this.timeline.reset();
    this.circuitId = this.editor.circuit.id;
    this.sim = this.solve();
    this.showNets();
    this.changed();
  }

  onChange(listener: () => void) {
    this.listeners.push(listener);
  }
  /** For what shows the simulation's numbers. They also change by themselves, as time passes. */
  onReadings(listener: () => void) {
    this.listeners.push(listener);
    this.readingListeners.push(listener);
  }
  changed() {
    for (const listener of this.listeners) listener();
  }
  passTime(seconds: number) {
    this.sim = this.solve(seconds);
    for (const listener of this.readingListeners) listener();
  }

  get items() {
    return this.editor.items;
  }
  get selectedItem() {
    return this.selection?.type === 'item' ? this.editor.item(this.selection.id) : undefined;
  }
  select(selection: Selection) {
    this.selection = selection;
    this.changed();
  }

  get pressed(): ReadonlySet<string> {
    return new Set(this.pressing ? [...this.heldDown, this.pressing] : this.heldDown);
  }
  get conditions() {
    return { split: this.settings.splitRails, pressed: this.pressed };
  }
  private solve(seconds?: number) {
    return this.timeline.next(this.items, this.conditions, seconds);
  }
  private solveAgain() {
    this.sim = this.solve();
    this.changed();
  }

  /** Presses a button with the mouse or keyboard. null lets go. */
  press(id: string | null) {
    if (id === this.pressing) return;
    this.pressing = id;
    this.sound.play(id ? 'press' : 'release');
    this.solveAgain();
  }
  toggleHeld(id: string) {
    if (!this.heldDown.delete(id)) this.heldDown.add(id);
    this.sound.play('press');
    this.solveAgain();
  }
  /** Changes a setting of a placed part, like a switch or a jumper. */
  setProp(id: string, prop: string, value: string | number | boolean) {
    const item = this.editor.item(id);
    if (!item) return;
    this.sound.play('press');
    this.editor.replace({ ...item, props: { ...item.props, [prop]: value } });
  }
  /** Follows a slider. Only the first change of a drag is a new step to undo. */
  slideProp(id: string, prop: string, value: number, isNewStep: boolean) {
    const item = this.editor.item(id);
    if (!item) return;
    const changed = { ...item, props: { ...item.props, [prop]: value } };
    if (isNewStep) this.editor.replace(changed);
    else this.editor.adjust(changed);
  }

  get settings() {
    return this.library.settings;
  }
  changeSettings(changes: Partial<Settings>) {
    this.library.settings = { ...this.settings, ...changes };
    this.changed();
  }
  setXray(on: boolean) {
    this.xray = on;
    this.scene.setXray(on);
    this.changed();
  }
  setSplitRails(on: boolean) {
    this.library.settings = { ...this.settings, splitRails: on };
    this.solveAgain();
    this.scene.board.setSplit(on);
    this.showNets();
  }
  showNets() {
    this.scene.board.setNets(nets(this.items, partDef, this.settings.splitRails));
    this.scene.wake();
  }
  trace(loc: string) {
    return trace(this.items, partDef, loc, this.settings.splitRails);
  }

  /** Says why something can't be done. */
  refuse(reason: string, ms?: number) {
    this.refused = true;
    this.sound.play('no');
    toast(reason, ms);
  }

  /** An added part that is in the tray. */
  ownPart(id: string) {
    return PARTS.find(def => def.own && def.id === id);
  }
  /** Parts from the form, or from a circuit that uses them. Returns false when they can't be saved. */
  addOwnParts(parts: OwnPart[]): boolean {
    let isSaved = true;
    for (const own of parts) {
      addToTray(own);
      try {
        this.library.addOwnPart(own);
      } catch {
        isSaved = false;
        toast(
          'The browser’s storage is full or blocked, so this part won’t be in your tray next time.',
          9000,
        );
      }
    }
    if (parts.length) this.changed();
    return isSaved;
  }
  removeOwnPart(def: PartDef) {
    if (this.items.some(item => item.part === def.id)) {
      this.refuse('This part is on the board. Take it off first.');
      return;
    }
    takeFromTray(def.id);
    this.library.removeOwnPart(def.id);
    this.select(null);
  }

  quantity(def: PartDef) {
    return this.library.quantity(def.cutFrom?.part ?? def.id, def.quantity);
  }
  setQuantity(def: PartDef, quantity: number) {
    this.library.setQuantity(def.cutFrom?.part ?? def.id, quantity);
    this.changed();
  }
  countLeft(def: PartDef) {
    return countLeft(this.items, partDef, def, this.quantity(def));
  }
  /** Like countLeft, but tells the person when there are none left. */
  checkLeft(def: PartDef): boolean {
    if (this.countLeft(def) > 0) return true;
    this.refuse(
      `You have no more of these left (${def.name}). If you own more, click its bin and change the number.`,
      6500,
    );
    return false;
  }
}
