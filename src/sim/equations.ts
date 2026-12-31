/** Below this, a pivot is rounding noise and the equations have no single answer. */
const SMALLEST_PIVOT = 1e-15;

/** The point all voltages are measured from. It has no equation of its own. */
export const GROUND = -1;

/**
 * One equation per point: the current flowing in equals the current flowing out.
 * Points are numbered from 0.
 */
export class Equations {
  private matrix: Float64Array[];
  private currents: Float64Array;
  /**
   * True when the answer is a balance that can't last, like a pencil on its tip: the smallest nudge
   * would grow. The determinant is negative then. Only known after solving.
   */
  isTipping = false;

  constructor(private size: number) {
    this.matrix = Array.from({ length: size }, () => new Float64Array(size));
    this.currents = new Float64Array(size);
  }

  /** Joins two points with something that lets current through. Conductance is 1 / ohms. */
  conduct(from: number, to: number, conductance: number) {
    this.control(from, to, from, to, conductance);
  }

  /** A current between two points that grows with the voltage from `plus` to `minus`. */
  control(from: number, to: number, plus: number, minus: number, conductance: number) {
    this.addTo(from, plus, conductance);
    this.addTo(from, minus, -conductance);
    this.addTo(to, plus, -conductance);
    this.addTo(to, minus, conductance);
  }
  private addTo(row: number, column: number, conductance: number) {
    if (row !== GROUND && column !== GROUND) this.matrix[row]![column]! += conductance;
  }

  /** A fixed current that leaves one point and enters another. */
  push(from: number, to: number, amps: number) {
    if (from !== GROUND) this.currents[from]! -= amps;
    if (to !== GROUND) this.currents[to]! += amps;
  }

  /** Gaussian elimination. Returns the voltage of every point, or null when there is no single answer. */
  solve(): Float64Array | null {
    const { matrix, currents, size } = this;
    for (let column = 0; column < size; column++) {
      this.moveLargestToTop(column);
      const pivotRow = matrix[column]!;
      if (Math.abs(pivotRow[column]!) < SMALLEST_PIVOT) return null;
      if (pivotRow[column]! < 0) this.isTipping = !this.isTipping;
      for (let row = column + 1; row < size; row++) {
        const factor = matrix[row]![column]! / pivotRow[column]!;
        if (!factor) continue;
        for (let k = column; k < size; k++) matrix[row]![k]! -= factor * pivotRow[k]!;
        currents[row]! -= factor * currents[column]!;
      }
    }

    const volts = new Float64Array(size);
    for (let row = size - 1; row >= 0; row--) {
      let rest = currents[row]!;
      for (let k = row + 1; k < size; k++) rest -= matrix[row]![k]! * volts[k]!;
      volts[row] = rest / matrix[row]![row]!;
    }
    return volts.every(Number.isFinite) ? volts : null;
  }

  private moveLargestToTop(column: number) {
    const { matrix, currents, size } = this;
    let largest = column;
    for (let row = column + 1; row < size; row++)
      if (Math.abs(matrix[row]![column]!) > Math.abs(matrix[largest]![column]!)) largest = row;
    if (largest !== column) this.isTipping = !this.isTipping;
    [matrix[column], matrix[largest]] = [matrix[largest]!, matrix[column]!];
    [currents[column], currents[largest]] = [currents[largest]!, currents[column]!];
  }
}
