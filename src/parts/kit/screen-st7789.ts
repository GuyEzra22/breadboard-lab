import type { PartDef, PinDef } from '../types';

const pin = (position: number, id: string, info: string, polarity?: '+' | '-'): PinDef => ({
  id,
  name: id,
  short: id,
  info,
  at: [position, 0],
  ...(polarity && { polarity }),
});

export default {
  id: 'screen-st7789',
  name: 'ST7789 color screen',
  category: 'Lights',
  quantity: 1,
  order: 10,
  keywords: 'tft lcd display spi 2.0 inch 240x320 gmt020-02 picture',
  legs: 'rigid',
  pins: [
    pin(0, 'CS', 'The screen only listens while this is LOW. Goes to a free pin, like D1.'),
    pin(1, 'DC', 'Says if the bytes are a command or a picture. Goes to a free pin, like D2.'),
    pin(2, 'RST', 'Starts the screen again. Goes to a free pin, like D3.'),
    pin(3, 'SDA', 'The data: the whole picture goes over this one wire. Goes to D10 on the XIAO.'),
    pin(4, 'SCL', 'The clock. It tells the screen when to look at SDA. Goes to D8 on the XIAO.'),
    pin(5, 'VCC', 'Power for the screen. Goes to 3.3V.', '+'),
    pin(6, 'GND', 'The − side.', '-'),
  ],
  body: { w: 14.4, d: 23.6, cx: 3, cz: -10.85 },
  props: {},
  info: {
    what: 'A small color screen with 240 by 320 dots. Your code draws text, lines and shapes on it. It gets them over a clock and a data wire. This way of talking is called SPI, and it’s much faster than I2C.',
    direction:
      'Yes. With the legs at the front, CS is on the left and GND on the right. Swapping VCC and GND can break it.',
    howTo:
      'Connect VCC to 3V3, GND to GND, SCL to D8 and SDA to D10. CS, DC and RST can go to other pins, as long as your code uses the same ones. Leave D9 empty, because SPI takes it too. SDA and SCL are also names of I2C pins, but here they belong to SPI. Your code needs the library Adafruit_ST7789. Open the example “Hello screen” to see it work.',
    check:
      'The same screen is sold with other glass. If the colors look like a photo negative, add screen.invertDisplay(false) after screen.init. If the picture is upside down, use screen.setRotation(2). The maker says VCC can be 3V to 5V, but 3.3V is the safe choice. Its light is always on and takes about 60 mA.',
  },
  shape: { kind: 'screen-st7789' },
  sim: { model: 'st7789' },
} satisfies PartDef;
