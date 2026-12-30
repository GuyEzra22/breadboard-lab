// The pictures on the breadboard: its printing, its holes, and the ring of light around a hole.
import * as THREE from 'three';
import { COLUMNS, columnX, RAIL_Z, ROW_Z } from '../board/holes';
import { canvasTexture, decal, FONT, H } from './build';

const PLUS_COLOR = '#d8322d';
const MINUS_COLOR = '#2a5fd0';
const INK = '#5b676d';

/** The red and blue lines, the + and − signs, and the row and column names. */
export function boardPrint(parent: THREE.Object3D, splitRails: boolean): THREE.Mesh {
  return decal(parent, 65, 21.5, 0, H + 0.024, 0, 62, ctx => {
    const lines = splitRails
      ? [
          { x: -30, length: 29.2 },
          { x: 0.8, length: 29.2 },
        ]
      : [{ x: -30, length: 60 }];
    for (const [z, color] of [
      [-10.25, PLUS_COLOR],
      [-7.8, MINUS_COLOR],
      [7.8, PLUS_COLOR],
      [10.25, MINUS_COLOR],
    ] as const) {
      ctx.fillStyle = color;
      for (const { x, length } of lines) ctx.fillRect(x, z - 0.065, length, 0.13);
    }

    for (const x of [-31, 31])
      for (const [rail, z] of Object.entries(RAIL_Z)) {
        const isPlus = rail.endsWith('+');
        ctx.fillStyle = isPlus ? PLUS_COLOR : MINUS_COLOR;
        ctx.fillRect(x - 0.3, z - 0.06, 0.6, 0.12);
        if (isPlus) ctx.fillRect(x - 0.06, z - 0.3, 0.12, 0.6);
      }

    ctx.fillStyle = INK;
    ctx.font = `500 .74px ${FONT}`;
    for (let column = 1; column <= COLUMNS; column++) {
      if (column !== 1 && column % 5) continue;
      for (const z of [6.5, -6.5]) ctx.fillText(String(column), columnX(column), z);
    }
    for (const [row, z] of Object.entries(ROW_Z))
      for (const x of [-31.9, 31.9]) ctx.fillText(row, x, z);
  });
}

/** A square hole with a molded edge: dark inside, a light lip on the side facing the lamp. */
export const holeTexture = () =>
  canvasTexture(96, 96, ctx => {
    const square = (inset: number, corner: number, fill: CanvasGradient) => {
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.roundRect(inset, inset, 96 - 2 * inset, 96 - 2 * inset, corner);
      ctx.fill();
    };
    const lip = ctx.createLinearGradient(0, 0, 96, 96);
    lip.addColorStop(0, '#aab0ae');
    lip.addColorStop(0.5, '#cfd3cf');
    lip.addColorStop(1, '#ffffff');
    square(8, 14, lip);
    const inside = ctx.createLinearGradient(20, 16, 70, 84);
    inside.addColorStop(0, '#06090b');
    inside.addColorStop(0.65, '#1b2226');
    inside.addColorStop(1, '#48535a');
    square(19, 7, inside);
  });

export const ringTexture = () =>
  canvasTexture(64, 64, ctx => {
    ctx.fillStyle = '#ffffff77';
    ctx.beginPath();
    ctx.roundRect(6, 6, 52, 52, 12);
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.roundRect(8, 8, 48, 48, 11);
    ctx.stroke();
  });
