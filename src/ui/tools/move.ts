import { isLoose, type Item } from '../../board/circuit';
import { distance, shifted, type Point } from '../../board/geometry';
import { hole, nearestHole } from '../../board/holes';
import { locate, parsePost } from '../../board/locate';
import { findPlacement, offsetsOf, placementProblem, type Placement } from '../../board/placement';
import { partDef } from '../../parts';
import type { PartDef } from '../../parts/types';
import { CLICK_DISTANCE, previewPlacement, type Tool, type ToolContext } from './tool';

/** Holding a button longer than this only presses it. A quick click also selects it. */
const QUICK_CLICK_MS = 260;
const SHORTEST_PART = 0.5;
const NEXT_VOLTAGE: Record<string, string> = { '5': '3.3', '3.3': 'off', off: '5' };

interface Grab {
  item: Item;
  /** Which leg is held, or null for the whole part. */
  leg: number | null;
  /** The bit of the part under the mouse, like a switch. */
  action?: string;
  /** Where on the board the mouse went down. */
  start: Point;
}

/** Starts when the mouse goes down on a placed part. Becomes a move when the mouse is dragged. */
export class MoveTool implements Tool {
  readonly hint = 'Let go to drop it here. Esc cancels.';
  readonly cursor = 'grabbing';
  started = false;
  private pressedAt: number | null = null;
  private placement: Placement | null = null;
  private def: PartDef;

  constructor(
    private context: ToolContext,
    private grab: Grab,
    private down: PointerEvent,
  ) {
    this.def = partDef(grab.item.part)!;
    if (grab.action === 'press') {
      this.pressedAt = performance.now();
      context.app.press(grab.item.id);
    }
  }

  get item() {
    return this.grab.item;
  }

  move(event: PointerEvent) {
    if (!this.started && !this.tryStart(event)) return;
    const mouse = this.context.app.scene.picker.surface(event);
    if (!mouse) return;
    if (this.grab.leg === null) this.moveWhole(mouse);
    else this.moveLeg(this.grab.leg, mouse, event);
  }

  private tryStart(event: PointerEvent): boolean {
    const { app, tip } = this.context;
    const moved = Math.hypot(event.clientX - this.down.clientX, event.clientY - this.down.clientY);
    if (moved < CLICK_DISTANCE) return false;
    // Plugs, and wires on pins, stay put as a whole. Their free ends can still be dragged.
    if (this.grab.leg === null && !isLoose(this.item)) return false;

    this.started = true;
    app.press(null);
    app.sound.play('pick');
    tip.hide();
    app.scene.setHover(null);
    app.select({ type: 'item', id: this.item.id });
    return true;
  }

  private moveLeg(leg: number, mouse: Point, event: PointerEvent) {
    const { app, highlight } = this.context;
    const { item, def } = this;
    const target = this.targetForLeg(leg, mouse, event);
    const points: Point[] = item.holes.map(loc => locate(loc, app.items, partDef)!);
    const holes: (string | undefined)[] = [...item.holes];
    points[leg] = target ?? mouse;
    holes[leg] = target?.id;

    const problem = placementProblem(app.items, partDef, def, holes, item.rot, item.id);
    this.placement = { points, holes: problem ? null : (holes as string[]), problem };
    if (distance(points[0]!, points[1]!) < SHORTEST_PART) {
      app.scene.setGhost(null);
      return;
    }
    highlight.targets(this.placement.holes ?? [], true);
    app.scene.setGhost(def, points, item.rot, item.props, problem ? 'bad' : 'ok');
  }

  private targetForLeg(leg: number, mouse: Point, event: PointerEvent) {
    if (this.def.pins[leg]!.fits !== 'post') return nearestHole(mouse);
    const target = this.context.targetUnder(event);
    return target && parsePost(target.id) ? target : undefined;
  }

  private moveWhole(mouse: Point) {
    const { item, def, grab } = this;
    const oldLeg = hole(item.holes[0]!)!;
    const firstLeg = {
      x: oldLeg.x + mouse.x - grab.start.x,
      z: oldLeg.z + mouse.z - grab.start.z,
    };
    const offsets = offsetsOf(item);
    const { items } = this.context.app;
    this.placement = findPlacement(items, partDef, def, offsets, item.rot, firstLeg, item.id);
    previewPlacement(this.context, def, {
      ...this.placement,
      floating: shifted(offsets, firstLeg),
      rot: item.rot,
      props: item.props,
    });
  }

  release(event: PointerEvent) {
    this.context.finish();
    if (this.started) this.drop();
    else this.click(event);
  }

  private drop() {
    const { app } = this.context;
    if (!this.placement) return;
    const { holes, problem } = this.placement;
    if (!holes) {
      app.refuse(problem!);
      return;
    }
    app.sound.play('place');
    if (holes.join() !== this.item.holes.join()) app.editor.replace({ ...this.item, holes });
  }

  private click(event: PointerEvent) {
    const { app } = this.context;
    const { id, props } = this.item;
    const hit = app.scene.picker.part(event);
    const action = hit?.id === id ? hit.action : undefined;
    if (action === 'switch') {
      app.setProp(id, 'on', !props.on);
      return;
    }
    if (action === 'usb') {
      app.setProp(id, 'usb', !props.usb);
      return;
    }
    if (action === 'reset') {
      app.controllers.restart(id);
      return;
    }
    if (action === 'front' || action === 'back') {
      app.setProp(id, action, NEXT_VOLTAGE[String(props[action])] ?? '5');
      return;
    }
    if (this.pressedAt && performance.now() - this.pressedAt > QUICK_CLICK_MS) return;
    app.sound.play('tap');
    app.select({ type: 'item', id });
  }
}
