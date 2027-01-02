import { newId } from '../../board/circuit';
import { center, shifted, turned, type Point } from '../../board/geometry';
import { locate, postOf } from '../../board/locate';
import { defaultOffsets, findPlacement, findSocket, type Placement } from '../../board/placement';
import { partDef } from '../../parts';
import type { PartDef } from '../../parts/types';
import { $ } from '../dom';
import { previewPlacement, type Tool, type ToolContext } from './tool';

/** A new part follows the mouse until it is placed. */
export class CarryTool implements Tool {
  readonly cursor = 'grabbing';
  readonly started = true;
  private offsets: Point[];
  private rot = 0;
  private placement: Placement | null = null;

  /** `dragged`: the mouse button has been down since the parts tray, so letting go places the part. */
  constructor(
    private context: ToolContext,
    private def: PartDef,
    private dragged: boolean,
  ) {
    this.offsets = defaultOffsets(def);
  }

  get hint() {
    const action = this.dragged ? 'Let go' : 'Click';
    return this.def.legs === 'plug'
      ? `${action} to plug it into the power module. Esc puts it back.`
      : `${action} on the board to place it. R turns it, Esc puts it back.`;
  }

  move(event: PointerEvent) {
    const { app, highlight } = this.context;
    const point = this.isOverBench(event) ? app.scene.picker.surface(event) : null;
    const picture = $('held');
    picture.hidden = !!point || !this.dragged;
    if (!point) {
      picture.style.transform = `translate(${event.clientX}px,${event.clientY}px) translate(-50%,-55%)`;
      this.placement = null;
      app.scene.setGhost(null);
      highlight.joined(null);
    } else if (this.def.legs === 'plug') this.aimAtSocket();
    else this.aimAtHoles(point);
  }

  private isOverBench(event: PointerEvent) {
    if (event.target === this.context.canvas) return true;
    const below = document.elementFromPoint(event.clientX, event.clientY);
    return this.dragged && !$('tray').contains(below);
  }

  private aimAtSocket() {
    const { items, scene } = this.context.app;
    const { holes, problem } = findSocket(items, partDef, this.def);
    const points = holes?.map(loc => locate(loc, items, partDef)!) ?? [];
    this.placement = { points, holes, problem };
    if (!holes) scene.setGhost(null);
    else {
      const socketOwner = postOf(holes[0]!, items, partDef)!.item;
      scene.setGhost(this.def, points, socketOwner.rot, this.def.props);
    }
  }

  private aimAtHoles(mouse: Point) {
    const { def, offsets, rot } = this;
    const middle = center(offsets);
    const firstLeg = { x: mouse.x - middle.x, z: mouse.z - middle.z };
    this.placement = findPlacement(this.context.app.items, partDef, def, offsets, rot, firstLeg);
    previewPlacement(this.context, def, {
      ...this.placement,
      floating: shifted(offsets, firstLeg),
      rot,
      props: def.props,
    });
  }

  release(event: PointerEvent, clicked: boolean) {
    const { app, finish } = this.context;
    if (this.dragged) {
      this.move(event);
      if ($('tray').contains(event.target as Node)) {
        finish();
        return;
      }
    } else if (!clicked) return;

    if (!this.placement?.holes) {
      app.refuse(this.placement?.problem ?? 'Drop it on the breadboard.');
      if (this.dragged) finish();
      return;
    }
    const { def, rot } = this;
    const item = {
      id: newId(),
      part: def.id,
      holes: this.placement.holes,
      rot,
      props: { ...def.props },
    };
    finish();
    app.sound.play('place');
    app.selection = app.guiding ? null : { type: 'item', id: item.id };
    app.editor.add(item);
    if (def.category === 'Power') app.scene.reveal(item.id);
  }

  rotate() {
    this.offsets = this.offsets.map(offset => turned(offset, 1));
    this.rot = (this.rot + 1) % 4;
    this.context.app.sound.play('tap');
  }
}
