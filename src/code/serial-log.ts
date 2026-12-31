// The text that a program printed, line by line.

const MAX_LINES = 1000;
/** A program that never ends its line must not make one that is endless. */
const LONGEST_LINE = 1000;

export class SerialLog {
  private lines = [''];
  private decoder = new TextDecoder();
  /** Grows with every change, so that a view knows when to draw again. */
  version = 0;

  add(bytes: Uint8Array) {
    const text = this.decoder.decode(bytes, { stream: true }).replaceAll('\r', '');
    const [first, ...others] = text.split('\n');
    this.lines[this.lines.length - 1] += first!;
    for (const line of others) this.lines.push(line);
    this.lines = this.lines.flatMap(cut).slice(-MAX_LINES);
    this.version++;
  }
  clear() {
    this.lines = [''];
    this.version++;
  }
  get isEmpty() {
    return this.lines.length === 1 && !this.lines[0];
  }
  get text() {
    return this.lines.join('\n');
  }
}

function cut(line: string): string[] {
  if (line.length <= LONGEST_LINE) return [line];
  const count = Math.ceil(line.length / LONGEST_LINE);
  return Array.from({ length: count }, (_, i) =>
    line.slice(i * LONGEST_LINE, (i + 1) * LONGEST_LINE),
  );
}
