// The part of Espressif's Arduino core (version 3) that this app simulates. Names, types and values are
// the same as there, so that a sketch works on the real board without changes.
#pragma once

#include <math.h>
#include <stdarg.h>
#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#include "pins_arduino.h"

#define LOW 0x0
#define HIGH 0x1

#define INPUT 0x01
#define OUTPUT 0x03
#define INPUT_PULLUP 0x05
#define INPUT_PULLDOWN 0x09

#define PI 3.1415926535897932384626433832795
#define HALF_PI 1.5707963267948966192313216916398
#define TWO_PI 6.283185307179586476925286766559
#define DEG_TO_RAD 0.017453292519943295769236907684886
#define RAD_TO_DEG 57.295779513082320876798154814105
#define EULER 2.718281828459045235360287471352

#define LSBFIRST 0
#define MSBFIRST 1

#define constrain(amt, low, high) ((amt) < (low) ? (low) : ((amt) > (high) ? (high) : (amt)))
#define radians(deg) ((deg) * DEG_TO_RAD)
#define degrees(rad) ((rad) * RAD_TO_DEG)
#define sq(x) ((x) * (x))

#define lowByte(w) ((uint8_t)((w) & 0xff))
#define highByte(w) ((uint8_t)((w) >> 8))
#define bitRead(value, bit) (((value) >> (bit)) & 0x01)
#define bitSet(value, bit) ((value) |= (1UL << (bit)))
#define bitClear(value, bit) ((value) &= ~(1UL << (bit)))
#define bitToggle(value, bit) ((value) ^= (1UL << (bit)))
#define bitWrite(value, bit, bitvalue) ((bitvalue) ? bitSet(value, bit) : bitClear(value, bit))
#define bit(b) (1UL << (b))

typedef bool boolean;
typedef uint8_t byte;
typedef unsigned int word;

extern "C" {
void pinMode(uint8_t pin, uint8_t mode);
void digitalWrite(uint8_t pin, uint8_t val);
void shiftOut(uint8_t dataPin, uint8_t clockPin, uint8_t bitOrder, uint8_t val);

void delay(uint32_t ms);
void delayMicroseconds(uint32_t us);
unsigned long millis();
unsigned long micros();
void yield();
}

long map(long value, long fromLow, long fromHigh, long toLow, long toHigh);

#include <algorithm>
#include <cmath>
using std::abs;
using std::isinf;
using std::isnan;
using std::max;
using std::min;
using std::round;

long random(long howbig);
long random(long howsmall, long howbig);
void randomSeed(unsigned long seed);

void setup();
void loop();

// These work on the real board. The app says so, instead of acting as if they did something here.
#define NOT_YET(name) \
  __attribute__((unavailable(name " works on the real board, but this app can't simulate it yet")))

NOT_YET("digitalRead") int digitalRead(uint8_t pin);
NOT_YET("analogRead") uint16_t analogRead(uint8_t pin);
NOT_YET("analogReadMilliVolts") uint32_t analogReadMilliVolts(uint8_t pin);
NOT_YET("analogWrite") void analogWrite(uint8_t pin, int value);
NOT_YET("tone") void tone(uint8_t pin, unsigned int frequency, unsigned long duration = 0);
NOT_YET("noTone") void noTone(uint8_t pin);
NOT_YET("pulseIn")
unsigned long pulseIn(uint8_t pin, uint8_t state, unsigned long timeout = 1000000L);
NOT_YET("attachInterrupt") void attachInterrupt(uint8_t pin, void (*function)(void), int mode);
NOT_YET("touchRead") uint32_t touchRead(uint8_t pin);

struct SerialNotYet {
  template <class... T> NOT_YET("Serial") void begin(T...);
  template <class... T> NOT_YET("Serial") void print(T...);
  template <class... T> NOT_YET("Serial") void println(T...);
  template <class... T> NOT_YET("Serial") void printf(T...);
  NOT_YET("Serial") int available();
  NOT_YET("Serial") int read();
};
extern SerialNotYet Serial;
