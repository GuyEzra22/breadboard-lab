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
  id: 'mpu6050',
  name: 'MPU6050 motion sensor',
  category: 'Sensors',
  quantity: 1,
  order: 1,
  keywords: 'gy-521 gyroscope gyro accelerometer tilt motion i2c imu hw-123',
  legs: 'rigid',
  pins: [
    pin(0, 'VCC', 'Power for the sensor: 3.3V or 5V.', '+'),
    pin(1, 'GND', 'The − side.', '-'),
    pin(2, 'SCL', 'The clock. It tells both sides when to look at SDA. Goes to D5 on the XIAO.'),
    pin(3, 'SDA', 'The data: all numbers go over this one wire. Goes to D4 on the XIAO.'),
    pin(4, 'XDA', 'For a second sensor behind this one. Leave it empty.'),
    pin(5, 'XCL', 'For a second sensor behind this one. Leave it empty.'),
    pin(6, 'AD0', 'Picks the address. Empty is 0x68. Joined to 3.3V it is 0x69.'),
    pin(7, 'INT', 'Can tell your board that new numbers are ready. Leave it empty.'),
  ],
  body: { w: 8.3, d: 6.5, cx: 3.5, cz: -2.55 },
  props: { celsius: 25 },
  options: [
    {
      prop: 'celsius',
      label: 'Temperature',
      slider: { min: -20, max: 60, step: 1 },
      text: value => `${value}°C (${Math.round(value * 1.8 + 32)}°F)`,
    },
  ],
  info: {
    what: 'Feels how it is tilted and how fast it turns, like the sensor in a phone. Your code reads the numbers over two wires. This way of talking is called I2C, and many sensors use it.',
    direction:
      'Yes. With the legs at the front, VCC is on the left. Swapping VCC and GND can break it.',
    howTo:
      'Connect VCC to 3V3, GND to GND, SDA to D4 and SCL to D5. Your code needs the library Adafruit_MPU6050. Open the example “Tilt sensor” to see it work. Then click “Pick up the board” and turn the whole board, as you would on your desk.',
    check:
      'If its legs came loose in the bag, they must be soldered on first. A real one is never exact: lying still, it can be off by 0.08 g and 20° a second. Good sketches measure that at the start and subtract it. The legs INT, XDA and XCL do nothing in the app, and sudden shaking isn’t simulated.',
  },
  shape: { kind: 'mpu6050' },
  sim: { model: 'mpu6050' },
  // As printed on it: X points to the back and Y to the left.
  axes: [-0.5, 0.5, 0.5, 0.5],
} satisfies PartDef;
