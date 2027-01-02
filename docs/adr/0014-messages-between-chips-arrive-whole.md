# Messages between chips arrive whole

Code talks to a sensor over two wires (I2C): SDA carries the bits, and SCL says when to look. The app could switch these two pins for every bit and work out the circuit each time. That would be closest to the real thing, but one reading of the motion sensor is about 150 bits, so a sketch that reads it often would bring the bench to a stop.

So a message arrives as a whole. `Wire` hands its bytes to the bench, and the program waits there for as long as the real wires would need. The bench then looks at the circuit: which chips are joined to the same two pins, whether they have power, and whether both wires rest at 3.3V. The chip's model gets the bytes and answers. When no chip can answer, the app says why, which the real board can't do.

Libraries stay as their authors wrote them. Adafruit's are copied into `src/code/libraries/` with their licenses, because they aren't on npm. They only see Arduino's functions, so a sketch that works here also works on the real board. `Wire` and `SPI` are the app's own, because Espressif's talk to the chip itself.

The price:

- The pins show no pulses during a message, and a logic analyzer would see nothing.
- Code that makes I2C itself, by switching two pins, gets no answer.
- Each chip needs a model of its registers.
