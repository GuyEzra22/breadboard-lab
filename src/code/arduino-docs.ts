// Short explanations of the Arduino functions, for when the person points at one.
const DOCS: Record<string, string> = {
  setup: 'Runs once, when the board gets power or is reset. Get your pins ready here.',
  loop: 'Runs again and again after `setup()`, for as long as the board has power.',
  pinMode:
    'Says what a pin is for. Call it once in `setup()`, before you use the pin.\n\n- `OUTPUT`: your code switches it\n- `INPUT`: your code reads it\n- `INPUT_PULLUP`: reads it, and it’s HIGH until something joins it to GND',
  digitalWrite:
    'Switches a pin to `HIGH` (3.3V) or `LOW` (0V). The pin has to be an `OUTPUT` first.\n\n```cpp\ndigitalWrite(D0, HIGH);\n```',
  digitalRead:
    'Tells whether a pin is `HIGH` or `LOW` right now. For a button between the pin and GND, use `INPUT_PULLUP`. It’s `LOW` while pressed.\n\n```cpp\nif (digitalRead(D1) == LOW) {\n  // pressed\n}\n```',
  analogRead:
    'Measures the voltage on a pin, as a number from 0 (0V) to 4095 (about 3.1V and up). On the real board, the number jumps around a little.\n\n```cpp\nint value = analogRead(A0);\n```',
  analogReadMilliVolts:
    'Measures the voltage on a pin, in millivolts. 1000 is 1V. It goes up to about 3100.',
  analogReadResolution:
    'Says how many bits the numbers of `analogRead()` have. 12 bits is 0 to 4095, and 10 bits is 0 to 1023.',
  analogWrite:
    'Switches a pin on and off very fast, so an LED looks dimmer. 0 is off and 255 is fully on. It needs no `pinMode()`.\n\n```cpp\nanalogWrite(D0, 128);\n```',
  analogWriteResolution:
    'Says how many bits the numbers for `analogWrite()` have. 8 bits is 0 to 255.',
  delay:
    'Waits this many milliseconds. 1000 is one second. Nothing else in your code runs meanwhile.',
  delayMicroseconds: 'Waits this many microseconds. 1000 of them are one millisecond.',
  millis:
    'How many milliseconds the program has been running. Use it to do several things at once, without `delay()`.',
  micros:
    'How many microseconds the program has been running. It starts again at 0 after about 71 minutes.',
  shiftIn: 'Reads one byte from a chip, one bit at a time.',
  shiftOut: 'Sends one byte to a chip like the 74HC595, one bit at a time.',
  random: 'Gives a random number. `random(6)` is 0 to 5, and `random(1, 7)` is 1 to 6.',
  randomSeed:
    'Starts the random numbers from a fixed point, so that they come out the same every time.',
  map: 'Moves a number from one range to another. `map(5, 0, 10, 0, 100)` is 50.',
  constrain: 'Keeps a number between a smallest and a largest value.',
  bitRead: 'Reads one bit of a number. Bit 0 is the one on the right.',
  bitWrite: 'Changes one bit of a number.',
  Serial:
    'Sends text to the computer over USB, and reads what you type in the Serial Monitor. Start it with `Serial.begin(115200);` in `setup()`.',
  print: 'Writes a text or a number, and stays on the same line.',
  println: 'Writes a text or a number, and then starts a new line.',
  printf:
    'Writes a text with values in it. `%d` is a whole number, `%.2f` one with 2 decimals, `%s` a text.\n\n```cpp\nSerial.printf("Light: %d\\n", value);\n```',
  available: 'How many letters are waiting to be read.',
  readStringUntil:
    "Reads text up to this letter. The Serial Monitor ends each line with `\\n`.\n\n```cpp\nString line = Serial.readStringUntil('\\n');\n```",
  parseInt: 'Reads the next whole number from the text that was sent.',
  Wire: 'Talks to other chips over two wires: SDA carries the data, and SCL says when to look. This is called I2C. Most sensor libraries use it for you.\n\nOn the XIAO, SDA is D4 and SCL is D5.',
  beginTransmission:
    'Starts a message to the chip with this address. Nothing is sent before `endTransmission()`.',
  endTransmission:
    'Sends the message. It gives 0 when the chip got it, and 2 when no chip answered.\n\n```cpp\nif (Wire.endTransmission() != 0) {\n  // check the wires\n}\n```',
  requestFrom:
    'Asks a chip for a number of bytes. Get them with `Wire.read()`.\n\n```cpp\nWire.requestFrom(0x68, 2);\n```',
  setClock: 'Sets how fast the chips talk. 100000 is normal, and 400000 is fast.',
  String: 'Text that can grow and change. `"Light: " + String(5)` puts two together.',
  F: 'Saves memory on the real board. It changes nothing in what is printed.',
  HIGH: 'The pin is at 3.3V.',
  LOW: 'The pin is at 0V, the same as GND.',
  OUTPUT: 'For `pinMode()`: your code switches this pin.',
  INPUT: 'For `pinMode()`: your code reads this pin.',
  INPUT_PULLUP:
    'For `pinMode()`: your code reads this pin. It’s HIGH until something joins it to GND.',
  INPUT_PULLDOWN:
    'For `pinMode()`: your code reads this pin. It’s LOW until something joins it to +.',
  LED_BUILTIN:
    'The small yellow light on the board. On the XIAO it works the other way round: `LOW` switches it on.',
};

/** The person can use any name, also one that every JavaScript object knows, like `toString`. */
export const arduinoDoc = (name: string) => (Object.hasOwn(DOCS, name) ? DOCS[name] : undefined);
