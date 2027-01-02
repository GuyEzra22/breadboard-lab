// The ST7789, the chip behind many small color screens. It gets commands and pixels, and keeps a picture
// of 240 by 320 pixels. From the ST7789VW datasheet, version 1.0.
import type { Picture } from './model';

export const WIDTH = 240;
export const HEIGHT = 320;

const RESET = 0x01;
const SLEEP = 0x10;
const WAKE = 0x11;
const PLAIN = 0x20;
const INVERTED = 0x21;
const OFF = 0x28;
const ON = 0x29;
const COLUMNS = 0x2a;
const ROWS = 0x2b;
const WRITE = 0x2c;
const DIRECTION = 0x36;
const COLOR_FORMAT = 0x3a;
const WRITE_ON = 0x3c;
const NOT_SIMULATED: Record<number, string> = {
  0x12: 'Partial mode',
  0x33: 'Scrolling',
  0x37: 'Scrolling',
  0x39: 'The mode with only 8 colors',
};

// The bits of DIRECTION.
const ROWS_BACKWARDS = 0x80;
const COLUMNS_BACKWARDS = 0x40;
const SWAPPED = 0x20;
const BLUE_FIRST = 0x08;

const afterReset = () => ({
  isAsleep: true,
  isOn: false,
  isInverted: false,
  direction: 0,
  /** 2 for 65 thousand colors, and 3 for 262 thousand. */
  bytesPerPixel: 3,
  columns: [0, WIDTH - 1] as [number, number],
  rows: [0, HEIGHT - 1] as [number, number],
});

export class Screen implements Picture {
  version = 0;
  private settings = afterReset();
  /** Each has 5 bits of red, 6 of green and 5 of blue. Without power for a while, they are random. */
  private pixels = Uint16Array.from({ length: WIDTH * HEIGHT }, () => Math.random() * 65536);
  private command = 0;
  private parameters: number[] = [];
  /** How often RST has reset it. */
  private resets = 0;
  /** Where the next pixel goes. */
  private column = 0;
  private row = 0;

  get isShowing() {
    return this.settings.isOn && !this.settings.isAsleep;
  }
  /** The circuit compares what its chips know. The whole picture would be much too long for that. */
  toJSON() {
    return this.version;
  }

  /** True when it was reset more often than it knows. */
  missed(resets: number) {
    return resets > this.resets;
  }
  /** Takes over a reset from outside, unless it already has. */
  resetOnce(resets: number) {
    if (this.missed(resets)) this.reset();
    this.resets = resets;
  }
  /** The picture stays in its memory. */
  private reset() {
    this.settings = afterReset();
    this.command = 0;
    this.version++;
  }

  /** Gives the name of something that isn't simulated, if the code uses it. */
  receive(bytes: Uint8Array, isData: boolean): string | undefined {
    this.version++;
    if (!isData) return Array.from(bytes, byte => this.start(byte)).find(Boolean);
    if (this.command === WRITE || this.command === WRITE_ON) this.write(bytes);
    else for (const byte of bytes) this.configure(byte);
  }

  private start(command: number): string | undefined {
    if (command === RESET) this.reset();
    const { settings } = this;
    this.command = command;
    this.parameters = [];
    if (command === SLEEP || command === WAKE) settings.isAsleep = command === SLEEP;
    if (command === PLAIN || command === INVERTED) settings.isInverted = command === INVERTED;
    if (command === OFF || command === ON) settings.isOn = command === ON;
    if (command === WRITE) {
      this.column = settings.columns[0];
      this.row = settings.rows[0];
    }
    return NOT_SIMULATED[command];
  }

  private configure(byte: number) {
    const { settings, parameters, command } = this;
    parameters.push(byte);
    if (command === DIRECTION) settings.direction = byte;
    if (command === COLOR_FORMAT) settings.bytesPerPixel = (byte & 7) === 5 ? 2 : 3;
    if ((command === COLUMNS || command === ROWS) && parameters.length === 4) {
      const [a, b, c, d] = parameters as [number, number, number, number];
      settings[command === COLUMNS ? 'columns' : 'rows'] = [(a << 8) | b, (c << 8) | d];
    }
  }

  /** Fills the chosen columns and rows, one line after the other. */
  private write(bytes: Uint8Array) {
    const { columns, rows, bytesPerPixel } = this.settings;
    // A pixel can start in one sending and end in the next.
    const all = this.parameters.length ? Uint8Array.of(...this.parameters, ...bytes) : bytes;
    const end = all.length - (all.length % bytesPerPixel);
    for (let i = 0; i < end; i += bytesPerPixel) {
      const [a, b, c] = [all[i]!, all[i + 1]!, all[i + 2]!];
      const color =
        bytesPerPixel === 2 ? (a << 8) | b : ((a >> 3) << 11) | ((b >> 2) << 5) | (c >> 3);
      this.put(this.column, this.row, color);
      if (this.column++ < columns[1]) continue;
      this.column = columns[0];
      if (this.row++ >= rows[1]) this.row = rows[0];
    }
    this.parameters = [...all.subarray(end)];
  }

  private put(column: number, row: number, color: number) {
    const { direction } = this.settings;
    let [x, y] = direction & SWAPPED ? [row, column] : [column, row];
    if (x >= WIDTH || y >= HEIGHT) return;
    if (direction & COLUMNS_BACKWARDS) x = WIDTH - 1 - x;
    if (direction & ROWS_BACKWARDS) y = HEIGHT - 1 - y;
    this.pixels[y * WIDTH + x] = color;
  }

  draw(into: Uint8Array) {
    const { isInverted, direction } = this.settings;
    // On this kind of glass, the colors are only right when they are inverted.
    const flip = isInverted ? 0 : 0xffff;
    const [red, blue] = direction & BLUE_FIRST ? [2, 0] : [0, 2];
    this.pixels.forEach((pixel, i) => {
      const color = pixel ^ flip;
      const at = i * 4;
      into[at + red] = ((color >> 11) * 255) / 31;
      into[at + 1] = (((color >> 5) & 63) * 255) / 63;
      into[at + blue] = ((color & 31) * 255) / 31;
      into[at + 3] = 255;
    });
  }
}
