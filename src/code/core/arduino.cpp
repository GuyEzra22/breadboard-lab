#include "Arduino.h"

// What the app does for a program. Times are in microseconds since the program started.
#define FROM_APP(name) __attribute__((import_module("app"), import_name(name)))
extern "C" {
FROM_APP("setMode") void appSetMode(int pin, int mode);
FROM_APP("write") void appWrite(int pin, int value);
FROM_APP("wait") void appWait(double micros);
FROM_APP("micros") double appMicros();
FROM_APP("random") uint32_t appRandom();
}

extern "C" {
void pinMode(uint8_t pin, uint8_t mode) { appSetMode(pin, mode); }
void digitalWrite(uint8_t pin, uint8_t val) { appWrite(pin, val); }

void shiftOut(uint8_t dataPin, uint8_t clockPin, uint8_t bitOrder, uint8_t val) {
  for (int i = 0; i < 8; i++) {
    digitalWrite(dataPin, bitOrder == LSBFIRST ? bitRead(val, i) : bitRead(val, 7 - i));
    digitalWrite(clockPin, HIGH);
    digitalWrite(clockPin, LOW);
  }
}

void delay(uint32_t ms) { appWait(ms * 1000.0); }
void delayMicroseconds(uint32_t us) { appWait(us); }
// Both start again from 0 when 32 bits are full, like on the real board.
unsigned long millis() { return (unsigned long)(uint64_t)(appMicros() / 1000.0); }
unsigned long micros() { return (unsigned long)(uint64_t)appMicros(); }
void yield() { appWait(0); }
}

long map(long value, long fromLow, long fromHigh, long toLow, long toHigh) {
  const long run = fromHigh - fromLow;
  if (run == 0) return -1;
  return (value - fromLow) * (toHigh - toLow) / run + toLow;
}

static bool isSeeded = false;
void randomSeed(unsigned long seed) {
  if (seed == 0) return;
  srand(seed);
  isSeeded = true;
}
long random(long howbig) {
  if (howbig == 0) return 0;
  const uint32_t value = isSeeded ? rand() : appRandom();
  return value % howbig;
}
long random(long howsmall, long howbig) {
  return howsmall >= howbig ? howsmall : random(howbig - howsmall) + howsmall;
}

__attribute__((export_name("setup"))) void runSetup() { setup(); }
__attribute__((export_name("loop"))) void runLoop() { loop(); }
