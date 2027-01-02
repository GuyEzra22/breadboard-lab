// Mouse and keyboard on the 3D board. With no tool in hand, the mouse points at things and selects them.
import { isLoose, newId } from '../board/circuit';
import { hole, nearestHole } from '../board/holes';
import { locate, parsePost } from '../board/locate';
import { findPlacement, findSocket, offsetsOf, rotateItem } from '../board/placement';
import { partDef } from '../parts';
import type { PartDef } from '../parts/types';
import type { App } from './app';
import { $, el, hideToast, toast } from './dom';
import { Highlight } from './highlight';
import { Tip } from './tip';
import { CarryTool } from './tools/carry';
import { HoldTool } from './tools/hold';
import { MoveTool } from './tools/move';
import { CLICK_DISTANCE, type Target, type Tool, type ToolContext } from './tools/tool';
import { wireParts, WireTool } from './tools/wire';

/** How far from the original a copy may land, in hole pitches. */
const COPY_DISTANCE = 14;

export class Interaction {
  private tool: Tool | null = null;
  private down: PointerEvent | null = null;
  private lastMove: PointerEvent | null = null;
  private canvas: HTMLCanvasElement;
  private highlight: Highlight;
  private tip: Tip;
  private context: ToolContext;

  constructor(private app: App) {
    this.canvas = app.scene.renderer.domElement;
    this.highlight = new Highlight(app);
    this.tip = new Tip(app);
    this.context = {
      app,
      canvas: this.canvas,
      highlight: this.highlight,
      tip: this.tip,
      targetUnder: event => this.targetUnder(event),
      finish: next => this.setTool(next ?? null),
    };
    this.listen();
    app.onChange(() => this.redraw());
  }

  private listen() {
    const { app, canvas } = this;
    // Capture phase: this must run before the camera controls see the click.
    $('stage').addEventListener(
      'pointerdown',
      event => {
        if (event.target === canvas) this.onDown(event);
      },
      { capture: true },
    );
    addEventListener('pointermove', event => this.onMove(event));
    addEventListener('pointerup', event => this.onUp(event));
    addEventListener('pointercancel', () => this.cancel());
    canvas.addEventListener('pointerleave', () => {
      this.tip.hide();
      app.scene.setHover(null);
      if (!this.tool) this.highlight.rest();
    });
    // The view is about to move away from under the mouse.
    canvas.addEventListener('wheel', () => this.tip.hide(), { passive: true });
    addEventListener('keydown', () => this.tip.hide());
  }

  get drawingWire() {
    return this.tool instanceof WireTool;
  }
  /** True while something is in the hand. */
  get busy() {
    return !!this.tool?.started;
  }

  /** Picks up a new part. `picture` shows it in the hand until the mouse is over the bench. */
  carry(def: PartDef, dragged: boolean, showInHand = false) {
    const { app } = this;
    if (def.comingIn || !app.checkLeft(def)) return;
    if (def.legs === 'wire') {
      this.startWire();
      return;
    }
    if (def.legs === 'plug') {
      const { problem } = findSocket(app.items, partDef, def);
      if (problem) {
        app.refuse(problem, 6000);
        return;
      }
    }
    if (showInHand) {
      const canvas = el('canvas');
      app.studio.pile(def, 1, canvas, { width: 300, height: 220 });
      $<HTMLImageElement>('held').src = canvas.toDataURL();
    }
    app.sound.play('pick');
    this.setTool(new CarryTool(this.context, def, dragged));
    if (this.lastMove) this.onMove(this.lastMove);
  }

  startWire() {
    const [socketWire, pinWire] = wireParts();
    if (this.app.countLeft(socketWire) <= 0 && !this.app.checkLeft(pinWire)) return;
    this.app.sound.play('tap');
    this.setTool(new WireTool(this.context));
  }
  toggleWire() {
    if (this.drawingWire) this.cancel();
    else this.startWire();
  }

  /** Picks up the whole board, to turn it. */
  holdBoard() {
    this.app.sound.play('pick');
    this.setTool(new HoldTool(this.context));
  }

  cancel() {
    this.setTool(null);
  }
  escape() {
    if (this.tool?.stepBack?.()) return;
    if (this.tool) this.cancel();
    else this.app.select(null);
  }

  private setTool(tool: Tool | null) {
    const { app } = this;
    const wasHeld = this.tool instanceof HoldTool;
    const isHeld = tool instanceof HoldTool;
    this.tool = tool;
    if (wasHeld && !isHeld) app.hold(null);
    app.scene.setGhost(null);
    app.scene.setHover(null);
    app.scene.orbit.enabled = true;
    app.press(null);
    if (tool) app.selection = null;
    if (!(tool instanceof CarryTool)) $('held').hidden = true;
    this.tip.hide();
    this.highlight.joined(null);
    app.changed();
    if (wasHeld !== isHeld) app.scene.view('home');
  }

  private redraw() {
    const { app, tool } = this;
    const movingId = tool instanceof MoveTool && tool.started ? tool.item.id : null;
    app.scene.sync(app.items, app.selectedItem?.id ?? null, movingId);
    if (!tool) this.highlight.rest();
    $('hint').textContent = tool?.started ? tool.hint : this.idleHint;
    this.canvas.style.cursor = tool?.started ? tool.cursor : '';
  }
  private get idleHint() {
    return this.app.xray
      ? 'Same color means the same piece of metal.'
      : 'Drag the bench to turn it, right-drag to slide, scroll to zoom.';
  }

  /** Lights up a hole from outside the 3D view, for example from the list of legs. */
  pointAt(loc: string | null) {
    if (this.tool) return;
    if (loc) this.highlight.joined(loc);
    else this.highlight.rest();
  }

  /** The metal pin or hole under the mouse. Pins stand above the holes, so they win. */
  private targetUnder(event: PointerEvent): Target | undefined {
    const { app } = this;
    const post = app.scene.picker.post(event);
    if (post) return { id: post, ...locate(post, app.items, partDef)! };
    const point = app.scene.picker.surface(event);
    const nearest = point && nearestHole(point);
    return nearest ? { ...nearest, y: 0 } : undefined;
  }

  private onDown(event: PointerEvent) {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    if (event.button !== 0) return;
    this.down = event;
    if (this.tool) {
      this.tool.press?.(event);
      return;
    }

    const { app } = this;
    const start = app.scene.picker.surface(event);
    const leg = app.selectedItem ? app.scene.picker.leg(event) : null;
    const hit = leg === null ? app.scene.picker.part(event) : null;
    const item = leg === null ? app.editor.item(hit?.id ?? null) : app.selectedItem;
    if (!item || !start) return;
    // Not setTool: nothing should change on screen until the mouse really moves.
    this.tool = new MoveTool(this.context, { item, leg, action: hit?.action, start }, event);
    app.scene.orbit.enabled = false;
  }

  private onMove(event: PointerEvent) {
    this.lastMove = event;
    if (this.tool) this.tool.move(event);
    else if (event.buttons) this.tip.hide();
    else if (event.target === this.canvas) this.hover(event);
  }

  private hover(event: PointerEvent) {
    const { app } = this;
    const hit = app.scene.picker.part(event);
    const target = hit && !app.scene.picker.post(event) ? undefined : this.targetUnder(event);
    if (target) {
      app.scene.setHover(null);
      this.highlight.joined(target.id);
      this.tip.place(event, target.id);
    } else {
      app.scene.setHover(hit?.id ?? null);
      this.highlight.rest();
      const item = hit && app.editor.item(hit.id);
      if (item) this.tip.part(event, item, hit.action);
      else this.tip.hide();
    }
    if (hit) this.canvas.style.cursor = hit.action ? 'pointer' : 'grab';
    else this.canvas.style.cursor = '';
  }

  private onUp(event: PointerEvent) {
    if (event.button !== 0) return;
    const { down } = this;
    this.down = null;
    const still =
      !!down &&
      Math.hypot(event.clientX - down.clientX, event.clientY - down.clientY) < CLICK_DISTANCE;
    const clicked = still && event.target === this.canvas;
    if (this.tool) {
      this.tool.release(event, clicked);
      return;
    }
    if (!clicked) return;
    const target = this.targetUnder(event);
    if (target) this.app.sound.play('tap');
    this.app.select(target && !parsePost(target.id) ? { type: 'hole', id: target.id } : null);
  }

  rotate() {
    if (this.tool) {
      this.tool.rotate?.();
      if (this.lastMove && this.tool.started) this.onMove(this.lastMove);
      return;
    }
    const { app } = this;
    const item = app.selectedItem;
    if (!item) return;
    if (!isLoose(item)) {
      app.refuse('This one can’t turn. It follows the part it’s plugged into.');
      return;
    }
    const rotated = rotateItem(app.items, partDef, item);
    if (!rotated) {
      app.refuse('There is no room to turn it here. Move it first.');
      return;
    }
    app.sound.play('place');
    app.editor.replace(rotated);
  }

  removeSelected() {
    const item = this.app.selectedItem;
    if (!item || this.tool) return;
    this.app.sound.play('remove');
    this.app.editor.remove(item.id);
  }

  /** Takes everything off the board, as one step to undo. */
  clearBoard() {
    const { app } = this;
    this.cancel();
    if (!app.items.length) return;
    app.sound.play('remove');
    app.editor.setItems([]);
    app.scene.view('home');
    toast(
      'The board is empty. Undo brings everything back. To keep a circuit and start another one, use “New circuit” in My circuits.',
      8000,
    );
  }

  /** Places another one like it in the nearest free spot. */
  copySelected() {
    const { app } = this;
    const item = app.selectedItem;
    if (!item || this.tool || !isLoose(item)) return;
    const def = partDef(item.part)!;
    if (!app.checkLeft(def)) return;

    const firstLeg = hole(item.holes[0]!)!;
    const { holes } = findPlacement(
      app.items,
      partDef,
      def,
      offsetsOf(item),
      item.rot,
      { x: firstLeg.x + 4, z: firstLeg.z },
      undefined,
      COPY_DISTANCE,
    );
    if (!holes) {
      app.refuse('There is no free spot nearby for a copy.');
      return;
    }
    const copy = { ...item, id: newId(), holes, props: { ...item.props } };
    app.sound.play('place');
    app.selection = { type: 'item', id: copy.id };
    app.editor.add(copy);
  }

  undo() {
    this.cancel();
    hideToast();
    if (this.app.editor.canUndo) this.app.sound.play('tap');
    this.app.editor.undo();
  }
  redo() {
    this.cancel();
    if (this.app.editor.canRedo) this.app.sound.play('tap');
    this.app.editor.redo();
  }
}
