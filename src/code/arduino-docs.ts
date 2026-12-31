// Short explanations of the Arduino functions, for when the person points at one.
const DOCS: Record<string, string> = {
  setup: 'Runs once, when the board gets power or is reset. Get your pins ready here.',
  loop: 'Runs again and again after `setup()`, for as long as the board has power.',
  pinMode:
    'Says what a pin is for. Call it once in `setup()`, before you use the pin.\n\n- `OUTPUT`: your code switches it\n- `INPUT`: your code reads it\n- `INPUT_PULLUP`: reads it, and it’s HIGH until something joins it to GND',
  digitalWrite:
    'Switches a pin to `HIGH` (3.3V) or `LOW` (0V). The pin has to be an `OUTPUT` first.\n\n```cpp\ndigitalWrite(D0, HIGH);\n```',
  digitalRead:
    'Tells whether a pin is `HIGH` or `LOW` right now.\n\n*Not simulated in this app yet.*',
  analogRead:
    'Measures the voltage on a pin, as a number from 0 (0V) to 4095 (about 3.3V).\n\n*Not simulated in this app yet.*',
  analogWrite:
    'Switches a pin on and off very fast, so an LED looks dimmer. 0 is off and 255 is fully on.\n\n*Not simulated in this app yet.*',
  delay:
    'Waits this many milliseconds. 1000 is one second. Nothing else in your code runs meanwhile.',
  delayMicroseconds: 'Waits this many microseconds. 1000 of them are one millisecond.',
  millis:
    'How many milliseconds the program has been running. Use it to do several things at once, without `delay()`.',
  micros:
    'How many microseconds the program has been running. It starts again at 0 after about 71 minutes.',
  shiftOut: 'Sends one byte to a chip like the 74HC595, one bit at a time.',
  random: 'Gives a random number. `random(6)` is 0 to 5, and `random(1, 7)` is 1 to 6.',
  randomSeed:
    'Starts the random numbers from a fixed point, so that they come out the same every time.',
  map: 'Moves a number from one range to another. `map(5, 0, 10, 0, 100)` is 50.',
  constrain: 'Keeps a number between a smallest and a largest value.',
  bitRead: 'Reads one bit of a number. Bit 0 is the one on the right.',
  bitWrite: 'Changes one bit of a number.',
  Serial: 'Sends text to the computer over USB.\n\n*Not simulated in this app yet.*',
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
