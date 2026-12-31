import type { ControllerDef, PartDef, PinDef } from '../types';

/** Pins on both long sides are 6 holes apart. With USB on the left, D0 is at the front left. */
const front = (position: number, id: string, info: string): PinDef => ({
  id,
  name: id,
  short: id,
  info,
  at: [position, 0],
});
const back = (position: number, id: string, info: string): PinDef => ({
  ...front(position, id, info),
  at: [position, -6],
});

const CODE_PIN = 'Your code can switch it or read it.';
const analog = (name: string) => `${CODE_PIN} It can also measure a voltage, as ${name}.`;

// Pin numbers: pins_arduino.h for the XIAO_ESP32S3 in Espressif's Arduino core.
const controller: ControllerDef = {
  name: 'XIAO',
  gpio: { D0: 1, D1: 2, D2: 3, D3: 4, D4: 5, D5: 6, D6: 43, D7: 44, D8: 7, D9: 8, D10: 9 },
  led: { gpio: 21, litWhen: 'low' },
  // The datasheet promises LOW up to 0.8V and HIGH from 2.5V. In between it can be either, so this is
  // the middle.
  highFrom: 1.65,
  // ESP-IDF's page about the ADC: with the setting that Arduino uses, the ESP32-S3 measures up to 3.1V.
  analog: { legs: ['D0', 'D1', 'D2', 'D3', 'D4', 'D5', 'D8', 'D9', 'D10'], fullVolts: 3.1 },
  pinNames: {
    A0: 1,
    A1: 2,
    A2: 3,
    A3: 4,
    A4: 5,
    A5: 6,
    A8: 7,
    A9: 8,
    A10: 9,
    TX: 43,
    RX: 44,
    SDA: 5,
    SCL: 6,
    SS: 44,
    MOSI: 9,
    MISO: 8,
    SCK: 7,
  },
  defines: ['ESP32', 'ARDUINO_ARCH_ESP32', 'ARDUINO_XIAO_ESP32S3', 'CONFIG_IDF_TARGET_ESP32S3=1'],
};

export default {
  id: 'xiao-esp32s3',
  name: 'XIAO ESP32S3',
  category: 'Boards and connectors',
  quantity: 1,
  order: -1,
  keywords: 'seeed microcontroller arduino code program c++ esp32 usb wifi',
  legs: 'rigid',
  pins: [
    front(0, 'D0', analog('A0')),
    front(1, 'D1', analog('A1')),
    front(2, 'D2', analog('A2')),
    front(3, 'D3', analog('A3')),
    front(4, 'D4', analog('A4')),
    front(5, 'D5', analog('A5')),
    front(6, 'D6', CODE_PIN),
    { ...back(0, '5V', 'The 5V from the USB cable.'), polarity: '+' },
    { ...back(1, 'GND', 'The − side. Every circuit needs a way back to here.'), polarity: '-' },
    { ...back(2, '3V3', 'Gives 3.3V to your circuit, up to 700 mA.'), polarity: '+' },
    back(3, 'D10', analog('A10')),
    back(4, 'D9', analog('A9')),
    back(5, 'D8', analog('A8')),
    back(6, 'D7', CODE_PIN),
  ],
  body: { w: 8.27, d: 7, cx: 3, cz: -3 },
  props: { usb: false },
  info: {
    what: 'A tiny computer that runs code you write. Your code can switch its pins on and off, so it can control the parts on the board. This kind of thing is called a microcontroller.',
    direction:
      'Yes. Its pins have different jobs. With the USB socket on the left, D0 is at the front left.',
    howTo:
      'Place it across the groove. Plug in its USB cable, click “Code”, write a sketch (that’s what a program is called here) and press Upload. A pin gives 3.3V when your code sets it to HIGH. Always put a resistor in line with an LED.',
    check:
      'It’s sold without its metal pins attached. They must be soldered on before it fits in a real breadboard. The pin names on top are there to help you in the app, and the real one may not have them there. Its pins are made for 3.3V, and 5V on one of them can break it. Wi-Fi, Bluetooth and the antenna aren’t simulated.',
  },
  controller,
  shape: { kind: 'xiao' },
  sim: { model: 'microcontroller', legs: Object.keys(controller.gpio) },
} satisfies PartDef;
