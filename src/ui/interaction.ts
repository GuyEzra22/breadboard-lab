// Mouse and keyboard on the 3D board: placing, moving, drawing wires, selecting.
import { isLoose, newId, type Item } from '../board/circuit';
import { center, turned, type Point } from '../board/geometry';
import {
  defaultOffsets,
  findPlacement,
  findSocket,
  offsetsOf,
  placementProblem,
  rotateItem,
  type Placement,
} from '../board/placement';
import { metalOf, stripName } from '../board/connect';
import { hole, holeAt, nearestHole } from '../board/holes';
import { locate, locName, parsePost, postOf, type Spot } from '../board/locate';
import { ampsText, voltsText } from '../sim/model';
import { partDef } from '../parts';
import type { PartDef } from '../parts/types';
import type { App } from './app';
import { $, el } from './dom';

const WIRE = 'jumper-wires';
const SOCKET_WIRE = 'dupont-wires';
/** Something you can point at to plug into: a hole or a metal pin. */
interface Target extends Spot {
  id: string;
}
type Mode =
  | { type: 'idle' }
  /** A new part follows the mouse. held = the mouse button is down since the parts tray. */
  | { type: 'carry'; def: PartDef; offsets: Point[]; rot: number; held: boolean; spot?: Placement }
  | { type: 'wire'; from?: string }
  | {
      type: 'move';
      item: Item;
      leg: number | null;
      start: Point;
      downAt: [number, number];
      active: boolean;
      spot?: Placement;
    };

export class Interaction {
  private mode: Mode = { type: 'idle' };
  private down: [number, number] | null = null;
  private last: PointerEvent | null = null;
  private lit = '';
  private pressedAt = 0;
  private canvas: HTMLCanvasElement;

  constructor(private app: App) {
    const stage = $('stage');
    const canvas = (this.canvas = app.scene.renderer.domElement);
    // Capture phase: this must run before the camera controls see the click.
    stage.addEventListener(
      'pointerdown',
      event => {
        if (event.target === canvas) this.onDown(event);
      },
      { capture: true },
    );
    addEventListener('pointermove', event => this.onMove(event));
    addEventListener('pointerup', event => this.onUp(event, event.target === canvas));
    addEventListener('pointercancel', () => this.cancel());
    canvas.addEventListener('pointerleave', () => {
      this.tip(null);
      app.scene.setHover(null);
      if (this.mode.type === 'idle') this.rest();
    });
    // The view is about to move away from under the mouse.
    canvas.addEventListener('wheel', () => this.tip(null), { passive: true });
    addEventListener('keydown', () => this.tip(null));
    app.onChange(() => this.redraw());
    app.editor.onChange(() => {
      this.lit = '';
    });
  }

  get drawingWire() {
    return this.mode.type === 'wire';
  }
  /** True while something is in the hand. */
  get busy() {
    return (
      this.mode.type === 'carry' ||
      this.mode.type === 'wire' ||
      (this.mode.type === 'move' && this.mode.active)
    );
  }

  carry(def: PartDef, held: boolean, picture?: HTMLCanvasElement) {
    if (def.comingIn || !this.app.hasLeft(def)) return;
    if (def.legs === 'wire') {
      this.startWire();
      return;
    }
    if (def.legs === 'plug') {
      const s = findSocket(this.app.editor.circuit.items, partDef, def);
      if (!s.holes) {
        this.app.no(s.problem!, 6000);
        return;
      }
    }
    if (picture) {
      // One part, in the hand, until the mouse is over the bench.
      const canvas = el('canvas');
      this.app.studio.pile(def, 1, canvas, 300, 220);
      $<HTMLImageElement>('held').src = canvas.toDataURL();
    }
    this.app.sound.play('pick');
    this.setMode({ type: 'carry', def, offsets: defaultOffsets(def), rot: 0, held });
    if (this.last) this.onMove(this.last);
  }
  startWire() {
    if (this.app.left(partDef(SOCKET_WIRE)!) > 0 || this.app.hasLeft(partDef(WIRE)!)) {
      this.app.sound.play('tap');
      this.setMode({ type: 'wire' });
    }
  }
  toggleWire() {
    if (this.mode.type === 'wire') this.cancel();
    else this.startWire();
  }
  cancel() {
    this.setMode({ type: 'idle' });
  }

  private setMode(m: Mode) {
    this.mode = m;
    this.app.scene.setGhost(null);
    this.app.scene.setHover(null);
    this.app.scene.orbit.enabled = m.type !== 'move';
    if (m.type !== 'idle' && m.type !== 'move') this.app.selection = null;
    if (m.type !== 'carry') $('held').hidden = true;
    this.tip(null);
    this.light(null);
    this.app.changed();
  }

  private hint() {
    const m = this.mode;
    $('hint').textContent =
      m.type === 'carry'
        ? m.def.legs === 'plug'
          ? `${m.held ? 'Let go' : 'Click'} to plug it into the power module. Esc puts it back.`
          : `${m.held ? 'Let go' : 'Click'} on the board to place it. R turns it, Esc puts it back.`
        : m.type === 'wire'
          ? m.from
            ? 'Click the hole or metal pin where the wire ends. Esc starts over.'
            : 'Click the hole or metal pin where the wire starts. Esc stops.'
          : m.type === 'move' && m.active
            ? 'Let go to drop it here. Esc cancels.'
            : this.app.xray
              ? 'Same color means the same piece of metal.'
              : 'Drag the bench to turn it, right-drag to slide, scroll to zoom.';
  }

  private redraw() {
    const m = this.mode;
    const moving = m.type === 'move' && m.active ? m.item.id : null;
    this.app.scene.sync(this.app.editor.circuit.items, this.app.selectedItem?.id ?? null, moving);
    if (m.type === 'idle') this.rest();
    this.hint();
    this.canvas.style.cursor =
      m.type === 'wire'
        ? 'crosshair'
        : m.type === 'carry' || (m.type === 'move' && m.active)
          ? 'grabbing'
          : '';
  }

  /** Lights up everything joined to a hole. */
  private light(id: string | null) {
    const strip = id
      ? `${metalOf(id, this.app.editor.circuit.items, partDef, this.app.settings.splitRails)}|${id}`
      : '';
    if (strip === this.lit) return;
    const sameMetal = id && this.lit.split('|')[0] === strip.split('|')[0];
    this.lit = strip;
    const trace = id ? this.app.trace(id) : null;
    // Moving along the same strip only moves the marker. The light doesn't start again.
    if (trace && sameMetal) for (const k of trace.holes.keys()) trace.holes.set(k, -40);
    this.app.scene.board.highlight(trace?.holes ?? [], 'joined', id ?? undefined);
    this.app.scene.wake();
  }
  private targets(holes: string[], ok: boolean) {
    const k = `target ${ok} ${holes.join()}`;
    if (k === this.lit) return;
    this.lit = k;
    this.app.scene.board.highlight(holes, ok ? 'target' : 'blocked');
    this.app.scene.wake();
  }
  /** With nothing under the mouse: the light stays on the selected hole. */
  private rest() {
    this.light(this.app.selection?.type === 'hole' ? this.app.selection.id : null);
  }
  pointAt(id: string | null) {
    if (this.mode.type === 'idle') {
      if (id) this.light(id);
      else this.rest();
    }
  }

  private tip(
    id: string | null,
    event?: PointerEvent,
    part?: { id: string; action?: string } | null,
  ) {
    const tip = $('tip');
    const item = part && this.app.editor.item(part.id);
    tip.hidden = !(id || item) || !event;
    if (!event) return;
    if (item) {
      const reading = this.app.sim.readings.get(item.id);
      const does = {
        switch: item.props.on ? 'Click to switch off' : 'Click to switch on',
        press: 'Click and hold to press',
        front: 'Click to change the front rails’ voltage',
        back: 'Click to change the back rails’ voltage',
      }[part.action ?? ''];
      tip.replaceChildren(
        el('b', { textContent: partDef(item.part)!.name }),
        ...[
          reading && Math.abs(reading.amps) > 1e-6
            ? `${ampsText(Math.abs(reading.amps))} flows through it`
            : '',
          does ?? '',
        ]
          .filter(Boolean)
          .map(t => el('div', { textContent: t })),
      );
      this.moveTip(tip, event);
      return;
    }
    if (!id) return;
    const items = this.app.editor.circuit.items;
    const own = metalOf(id, items, partDef, this.app.settings.splitRails);
    const rest = this.app.trace(id).strips.filter(s => s !== own);
    const name = locName(id, items, partDef);
    const v = this.app.sim.volts(id);
    const lines = rest.length
      ? [
          'Your wires and parts join it to:',
          ...rest.slice(0, 3).map(s => stripName(s, items, partDef)),
          ...(rest.length > 3 ? [`and ${rest.length - 3} more`] : []),
        ]
      : [
          own[0] === '@'
            ? 'A metal pin'
            : /^[FB]/.test(id)
              ? 'Joined along the whole rail'
              : `Joined to ${stripName(own)}`,
        ];
    tip.replaceChildren(
      el('b', {
        textContent:
          (name.includes('rail') ? name[0]!.toUpperCase() + name.slice(1) : name) +
          (v === null ? '' : `: ${voltsText(v)}`),
      }),
      ...lines.map(t => el('div', { textContent: t })),
    );
    this.moveTip(tip, event);
  }
  private moveTip(tip: HTMLElement, event: PointerEvent) {
    const flip = event.clientX > innerWidth - 320;
    tip.style.transform = `translate(${event.clientX + (flip ? -18 : 18)}px,${event.clientY + 20}px) translate(${flip ? '-100%' : '0'},0)`;
  }

  /** The metal pin or hole under the mouse. Pins stand above the holes, so they win. */
  private targetUnder(event: PointerEvent): Target | undefined {
    const post = this.app.scene.pickPost(event);
    if (post) return { id: post, ...locate(post, this.app.editor.circuit.items, partDef)! };
    const p = this.app.scene.pickSurface(event);
    const found = p && nearestHole(p);
    return found ? { ...found, y: 0 } : undefined;
  }
  /** Picks the wire that fits both ends, and puts its ends in the right order. */
  private wireFor(a: string, b: string): { def: PartDef; ends: string[] } {
    const pin = [a, b].find(x => !!parsePost(x));
    return pin
      ? { def: partDef(SOCKET_WIRE)!, ends: [a === pin ? b : a, pin] }
      : { def: partDef(WIRE)!, ends: [a, b] };
  }

  private onDown(event: PointerEvent) {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    if (event.button !== 0) return;
    this.down = [event.clientX, event.clientY];
    if (this.mode.type !== 'idle') return;
    const { scene, editor } = this.app;
    const start = scene.pickSurface(event);
    const leg = scene.pickLeg(event);
    const sel = this.app.selectedItem;
    const hit = leg !== null && sel ? { id: sel.id } : scene.pick(event);
    const item = editor.item(hit?.id ?? null);
    if (!item || !start) return;
    if (hit && 'action' in hit && hit.action === 'press') {
      this.pressedAt = performance.now();
      this.app.press(item.id);
    }
    // Not setMode: nothing should change on screen until the mouse really moves.
    this.mode = { type: 'move', item, leg, start, downAt: this.down, active: false };
    scene.orbit.enabled = false;
  }

  private onMove(event: PointerEvent) {
    this.last = event;
    const m = this.mode;
    const { scene, editor } = this.app;
    const items = editor.circuit.items;
    const over = event.target === this.canvas;
    if (m.type === 'idle') {
      if (!over || event.buttons) {
        if (event.buttons) this.tip(null);
        return;
      }
      const hit = scene.pick(event);
      const h = hit && !scene.pickPost(event) ? undefined : this.targetUnder(event);
      scene.setHover(h ? null : (hit?.id ?? null));
      if (h) this.light(h.id);
      else this.rest();
      this.tip(h?.id ?? null, event, h ? null : hit);
      this.canvas.style.cursor = hit?.action ? 'pointer' : hit ? 'grab' : '';
      return;
    }
    if (m.type === 'wire') {
      const h = over ? this.targetUnder(event) : undefined;
      this.light(h?.id ?? m.from ?? null);
      this.tip(h?.id ?? null, event);
      if (!m.from) return;
      const a = locate(m.from, items, partDef)!;
      const b = h ?? scene.pickSurface(event);
      if (!over || !b || Math.hypot(b.x - a.x, b.z - a.z) < 0.5) {
        scene.setGhost(null);
        return;
      }
      const { def, ends } = this.wireFor(m.from, h?.id ?? 'a1');
      const ok = !h || !placementProblem(items, partDef, def, ends, 0);
      // The socket wire is drawn from its pin end, so it may need turning around.
      const spots = [a, b];
      if (parsePost(m.from)) spots.reverse();
      scene.setGhost(def, spots, 0, { color: this.app.wireColor }, ok ? 'ok' : 'bad');
      return;
    }
    if (m.type === 'carry') {
      const p =
        over ||
        (m.held && !$('tray').contains(document.elementFromPoint(event.clientX, event.clientY)))
          ? scene.pickSurface(event)
          : null;
      const held = $('held');
      held.hidden = !!p || !m.held;
      if (!p) {
        held.style.transform = `translate(${event.clientX}px,${event.clientY}px) translate(-50%,-55%)`;
        m.spot = undefined;
        scene.setGhost(null);
        this.light(null);
        return;
      }
      if (m.def.legs === 'plug') {
        const s = findSocket(items, partDef, m.def);
        const spots = s.holes?.map(h => locate(h, items, partDef)!) ?? [];
        m.spot = { points: spots, holes: s.holes, problem: s.problem };
        scene.setGhost(
          s.holes ? m.def : null,
          spots,
          s.holes ? postOf(s.holes[0]!, items, partDef)!.item.rot : 0,
          m.def.props,
        );
        return;
      }
      const point = center(m.offsets);
      const first = { x: p.x - point.x, z: p.z - point.z };
      m.spot = findPlacement(items, partDef, m.def, m.offsets, m.rot, first);
      this.preview(
        m.def,
        m.spot,
        m.offsets.map(start => ({ x: first.x + start.x, z: first.z + start.z })),
        m.rot,
        m.def.props,
      );
      return;
    }
    // Moving a placed part, or one of its legs.
    if (!m.active) {
      if (Math.hypot(event.clientX - m.downAt[0], event.clientY - m.downAt[1]) < 5) return;
      // Plugs and wires on pins stay put as a whole. Their free ends can still be dragged.
      if (m.leg === null && !isLoose(m.item)) return;
      m.active = true;
      this.app.press(null);
      this.app.sound.play('pick');
      this.tip(null);
      scene.setHover(null);
      this.app.selection = { type: 'item', id: m.item.id };
      this.app.changed();
    }
    const p = scene.pickSurface(event);
    const def = partDef(m.item.part)!;
    if (!p) return;
    if (m.leg !== null) {
      const found =
        def.pins[m.leg]!.fits === 'post'
          ? (t => (t && parsePost(t.id) ? t : undefined))(this.targetUnder(event))
          : nearestHole(p);
      const pts: (Point & { y?: number })[] = m.item.holes.map(x => locate(x, items, partDef)!);
      const ids: (string | undefined)[] = [...m.item.holes];
      pts[m.leg] = found ?? p;
      ids[m.leg] = found?.id;
      const problem = placementProblem(items, partDef, def, ids, m.item.rot, m.item.id);
      m.spot = { points: pts, holes: problem ? null : (ids as string[]), problem };
      if (Math.hypot(pts[1]!.x - pts[0]!.x, pts[1]!.z - pts[0]!.z) < 0.5) {
        scene.setGhost(null);
        return;
      }
      this.targets(m.spot.holes ?? [], true);
      scene.setGhost(def, pts, m.item.rot, m.item.props, m.spot.holes ? 'ok' : 'bad');
    } else {
      const found = hole(m.item.holes[0]!)!;
      const first = { x: found.x + p.x - m.start.x, z: found.z + p.z - m.start.z };
      const offs = offsetsOf(m.item);
      m.spot = findPlacement(items, partDef, def, offs, m.item.rot, first, m.item.id);
      this.preview(
        def,
        m.spot,
        offs.map(point => ({ x: first.x + point.x, z: first.z + point.z })),
        m.item.rot,
        m.item.props,
      );
    }
  }

  private preview(
    def: PartDef,
    spot: Placement,
    free: Point[],
    rot: number,
    props: Item['props'] = {},
  ) {
    const over = spot.points
      .map(point => holeAt(point.x, point.z)?.id)
      .filter(h => !!h) as string[];
    const state = spot.holes ? 'ok' : over.length ? 'bad' : 'float';
    this.targets(state === 'float' ? [] : over, state === 'ok');
    this.app.scene.setGhost(def, state === 'float' ? free : spot.points, rot, props, state);
  }

  private onUp(event: PointerEvent, onCanvas: boolean) {
    if (event.button !== 0) return;
    const m = this.mode;
    const { app } = this;
    const still =
      !!this.down && Math.hypot(event.clientX - this.down[0], event.clientY - this.down[1]) < 5;
    this.down = null;

    if (m.type === 'move') {
      this.setMode({ type: 'idle' });
      const wasPressed = app.pressed.has(m.item.id) && this.pressedAt > 0;
      const long = performance.now() - this.pressedAt > 260;
      this.pressedAt = 0;
      app.press(null);
      if (!m.active) {
        const hit = app.scene.pick(event);
        const action = hit?.id === m.item.id ? hit.action : undefined;
        if (action === 'switch') {
          app.setProp(m.item.id, 'on', !m.item.props.on);
          return;
        }
        if (action === 'front' || action === 'back') {
          app.setProp(
            m.item.id,
            action,
            { '5': '3.3', '3.3': 'off', off: '5' }[m.item.props[action] as string] ?? '5',
          );
          return;
        }
        // Holding a button only presses it. A quick click also selects it.
        if (wasPressed && long) return;
        app.sound.play('tap');
        app.select({ type: 'item', id: m.item.id });
        return;
      }
      if (m.spot?.holes) {
        app.sound.play('place');
        if (m.spot.holes.join() !== m.item.holes.join())
          app.editor.replace({ ...m.item, holes: m.spot.holes });
      } else if (m.spot?.problem) app.no(m.spot.problem);
      return;
    }
    if (m.type === 'carry') {
      if (m.held) {
        this.onMove(event);
        if ($('tray').contains(event.target as Node)) {
          this.cancel();
          return;
        }
      } else if (!onCanvas || !still) return;
      if (!m.spot?.holes) {
        app.no(m.spot?.problem ?? 'Drop it on the breadboard.');
        if (m.held) this.cancel();
        return;
      }
      const item: Item = {
        id: newId(),
        part: m.def.id,
        holes: m.spot.holes,
        rot: m.rot,
        props: { ...m.def.props },
      };
      this.mode = { type: 'idle' };
      this.setMode(this.mode);
      app.sound.play('place');
      app.selection = app.guiding ? null : { type: 'item', id: item.id };
      app.editor.add(item);
      if (m.def.category === 'Power') app.scene.reveal(item.id);
      return;
    }
    if (!onCanvas || !still) return;
    const h = this.targetUnder(event);
    if (m.type === 'wire') {
      if (!h) {
        app.no('Click right on a hole.');
        return;
      }
      if (!m.from) {
        if (app.editor.circuit.items.some(i => i.holes.includes(h.id))) {
          app.no(
            parsePost(h.id)
              ? 'There is already a wire on that pin.'
              : 'There is already a leg in that hole. Use another hole in the same lit-up group. They’re joined.',
            6000,
          );
          return;
        }
        app.sound.play('wire');
        m.from = h.id;
        this.hint();
        return;
      }
      if (parsePost(m.from) && parsePost(h.id) && m.from !== h.id) {
        app.no('Your wires have a socket on one end only, so one end must go in a hole.', 6000);
        return;
      }
      const { def, ends } = this.wireFor(m.from, h.id);
      const problem = placementProblem(app.editor.circuit.items, partDef, def, ends, 0);
      if (problem) {
        app.no(m.from === h.id ? 'Pick a different hole for the other end.' : problem);
        return;
      }
      if (!app.hasLeft(def)) return;
      const item: Item = {
        id: newId(),
        part: def.id,
        holes: ends,
        rot: 0,
        props: { color: app.wireColor },
      };
      app.sound.play('place');
      this.setMode(app.left(def) > 1 ? { type: 'wire' } : { type: 'idle' });
      app.editor.add(item);
      return;
    }
    if (h) app.sound.play('tap');
    app.select(h && !parsePost(h.id) ? { type: 'hole', id: h.id } : null);
  }

  rotate() {
    const m = this.mode;
    if (m.type === 'carry') {
      m.offsets = m.offsets.map(point => turned(point, 1));
      m.rot = (m.rot + 1) % 4;
      this.app.sound.play('tap');
      if (this.last) this.onMove(this.last);
      return;
    }
    const item = this.app.selectedItem;
    if (!item || m.type !== 'idle') return;
    if (!isLoose(item)) {
      this.app.no('This one can’t turn. It follows the part it’s plugged into.');
      return;
    }
    const other = rotateItem(this.app.editor.circuit.items, partDef, item);
    if (other) {
      this.app.sound.play('place');
      this.app.editor.replace(other);
    } else this.app.no('There is no room to turn it here. Move it first.');
  }
  removeSelected() {
    const i = this.app.selectedItem;
    if (i && this.mode.type === 'idle') {
      this.app.sound.play('remove');
      this.app.editor.remove(i.id);
    }
  }
  /** Places another one like it in the nearest free spot. */
  copySelected() {
    const i = this.app.selectedItem;
    const def = i && partDef(i.part)!;
    if (!i || !def || this.mode.type !== 'idle' || !isLoose(i) || !this.app.hasLeft(def)) return;
    const found = hole(i.holes[0]!)!;
    const placement = findPlacement(
      this.app.editor.circuit.items,
      partDef,
      def,
      offsetsOf(i),
      i.rot,
      { x: found.x + 4, z: found.z },
      undefined,
      14,
    );
    if (!placement.holes) {
      this.app.no('There is no free spot nearby for a copy.');
      return;
    }
    const copy: Item = { ...i, id: newId(), holes: placement.holes, props: { ...i.props } };
    this.app.sound.play('place');
    this.app.selection = { type: 'item', id: copy.id };
    this.app.editor.add(copy);
  }
  undo() {
    this.cancel();
    if (this.app.editor.canUndo) this.app.sound.play('tap');
    this.app.editor.undo();
  }
  redo() {
    this.cancel();
    if (this.app.editor.canRedo) this.app.sound.play('tap');
    this.app.editor.redo();
  }
  escape() {
    if (this.mode.type === 'wire' && this.mode.from) this.setMode({ type: 'wire' });
    else if (this.mode.type !== 'idle') this.cancel();
    else this.app.select(null);
  }
}
