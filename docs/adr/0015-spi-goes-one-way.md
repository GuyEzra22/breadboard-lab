# SPI goes one way, in order with the pins

The color screen gets its picture over SPI: a clock and a data wire, with up to 80 million bits a second. Two more pins say who listens (CS) and if a byte is a command or a picture (DC). One full picture is 150,000 bytes.

A message that waits for its answer, as with I2C (ADR 0014), would be far too slow here. The screen has no wire to answer on either. So a program sends its bytes and goes on. They wait in the same line as its pin changes, because a byte means something else after DC has changed. The bench passes both on in that order, and the screen's model draws from them, as the real chip does.

Drawing text switches CS and DC thousands of times in a frame. Solving the circuit for each of them would stop the bench. When a pin only goes to legs that carry signals for such a chip, nothing else in the circuit can notice, so the circuit is solved once for all of them.

Libraries that switch the clock and data pins themselves work too, only slower. The bench reads those bits one by one.

The price:

- Reading over SPI gives zeros. A chip that answers needs more work first.
- The clock and data pins show no pulses while the chip's own SPI sends.
- Scrolling, and showing only a part of the screen, aren't simulated. The app says so when code uses them.
