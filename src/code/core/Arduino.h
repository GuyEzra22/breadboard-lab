// The part of Espressif's Arduino core (version 3) that this app simulates. Names, types and values are
// the same as there, so that a sketch works on the real board without changes.
#pragma once

#include <ctype.h>
#include <math.h>
#include <stdarg.h>
#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#include "pgmspace.h"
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
int digitalRead(uint8_t pin);
uint16_t analogRead(uint8_t pin);
uint32_t analogReadMilliVolts(uint8_t pin);
void analogReadResolution(uint8_t bits);
void analogWrite(uint8_t pin, int value);
void analogWriteResolution(uint8_t pin, uint8_t resolution);

void shiftOut(uint8_t dataPin, uint8_t clockPin, uint8_t bitOrder, uint8_t val);
uint8_t shiftIn(uint8_t dataPin, uint8_t clockPin, uint8_t bitOrder);

void delay(uint32_t ms);
void delayMicroseconds(uint32_t us);
unsigned long millis();
unsigned long micros();
void yield();
}

long map(long value, long fromLow, long fromHigh, long toLow, long toHigh);

#include <algorithm>
#include <cmath>
#include <string>
#include <type_traits>
using std::abs;
using std::isinf;
using std::isnan;
using std::max;
using std::min;
using std::round;

long random(long howbig);
long random(long howsmall, long howbig);
void randomSeed(unsigned long seed);

inline bool isAlpha(int c) { return isalpha(c); }
inline bool isAlphaNumeric(int c) { return isalnum(c); }
inline bool isDigit(int c) { return isdigit(c); }
inline bool isHexadecimalDigit(int c) { return isxdigit(c); }
inline bool isLowerCase(int c) { return islower(c); }
inline bool isPunct(int c) { return ispunct(c); }
inline bool isSpace(int c) { return isspace(c); }
inline bool isUpperCase(int c) { return isupper(c); }
inline bool isWhitespace(int c) { return c == ' ' || c == '\t'; }

#define DEC 10
#define HEX 16
#define OCT 8
#define BIN 2

// The real board keeps such texts in its flash memory. Here there is only one kind of memory.
#define F(text) (text)
// Libraries have functions for such texts.
class __FlashStringHelper;

// Text that can grow and change.
class String {
public:
  String(const char *text = "") : text(text ? text : "") {}
  String(const char *text, unsigned int length) : text(text, length) {}
  explicit String(char c) : text(1, c) {}
  explicit String(unsigned char number, unsigned char base = 10);
  explicit String(int number, unsigned char base = 10);
  explicit String(unsigned int number, unsigned char base = 10);
  explicit String(long number, unsigned char base = 10);
  explicit String(unsigned long number, unsigned char base = 10);
  explicit String(long long number, unsigned char base = 10);
  explicit String(unsigned long long number, unsigned char base = 10);
  explicit String(float number, unsigned int decimals = 2);
  explicit String(double number, unsigned int decimals = 2);

  unsigned int length() const { return text.size(); }
  bool isEmpty() const { return text.empty(); }
  void clear() { text.clear(); }
  bool reserve(unsigned int size) { return text.reserve(size), true; }
  const char *c_str() const { return text.c_str(); }
  char *begin() { return text.data(); }
  char *end() { return text.data() + text.size(); }
  const char *begin() const { return text.data(); }
  const char *end() const { return text.data() + text.size(); }

  bool concat(const String &other) { return text += other.text, true; }
  bool concat(const char *other) { return other && (text += other, true); }
  bool concat(const char *other, unsigned int length) { return text.append(other, length), true; }
  bool concat(char c) { return text += c, true; }
  template <class Number, class = std::enable_if_t<std::is_arithmetic_v<Number>>>
  bool concat(Number number) {
    return concat(String(number));
  }
  template <class Other> String &operator+=(const Other &other) {
    concat(other);
    return *this;
  }

  int compareTo(const String &other) const { return text.compare(other.text); }
  bool equals(const String &other) const { return text == other.text; }
  bool equalsIgnoreCase(const String &other) const;
  bool operator==(const String &other) const { return equals(other); }
  bool operator==(const char *other) const { return text == (other ? other : ""); }
  bool operator<(const String &other) const { return text < other.text; }
  bool operator>(const String &other) const { return text > other.text; }
  bool operator<=(const String &other) const { return text <= other.text; }
  bool operator>=(const String &other) const { return text >= other.text; }
  bool startsWith(const String &start) const { return text.starts_with(start.text); }
  bool startsWith(const String &start, unsigned int offset) const;
  bool endsWith(const String &end) const { return text.ends_with(end.text); }

  char charAt(unsigned int index) const { return index < length() ? text[index] : 0; }
  void setCharAt(unsigned int index, char c);
  char operator[](unsigned int index) const { return charAt(index); }
  char &operator[](unsigned int index);
  void toCharArray(char *buffer, unsigned int size, unsigned int index = 0) const;
  void getBytes(unsigned char *buffer, unsigned int size, unsigned int index = 0) const {
    toCharArray((char *)buffer, size, index);
  }

  // These give -1 when it isn't there.
  int indexOf(char c, unsigned int from = 0) const { return (int)text.find(c, from); }
  int indexOf(const String &part, unsigned int from = 0) const {
    return (int)text.find(part.text, from);
  }
  int lastIndexOf(char c, unsigned int from = -1) const { return (int)text.rfind(c, from); }
  int lastIndexOf(const String &part, unsigned int from = -1) const {
    return (int)text.rfind(part.text, from);
  }
  String substring(unsigned int from, unsigned int to = -1) const;

  void replace(char find, char replacement);
  void replace(const String &find, const String &replacement);
  void remove(unsigned int index, unsigned int count = -1);
  void toLowerCase();
  void toUpperCase();
  void trim();

  long toInt() const { return atol(c_str()); }
  float toFloat() const { return (float)toDouble(); }
  double toDouble() const { return atof(c_str()); }

private:
  std::string text;
};
template <class Other> String operator+(const String &a, const Other &b) {
  String sum(a);
  sum += b;
  return sum;
}
inline String operator+(const char *a, const String &b) { return String(a) += b; }
template <class Number, class = std::enable_if_t<std::is_arithmetic_v<Number>>>
String operator+(Number a, const String &b) {
  return String(a) += b;
}

class Print;
class Printable {
public:
  virtual ~Printable() {}
  virtual size_t printTo(Print &printer) const = 0;
};

// Everything that can be written to, like Serial.
class Print {
public:
  virtual ~Print() {}
  virtual size_t write(uint8_t byte) = 0;
  virtual size_t write(const uint8_t *bytes, size_t length);
  size_t write(const char *text) { return text ? write((const uint8_t *)text, strlen(text)) : 0; }
  size_t write(const char *text, size_t length) { return write((const uint8_t *)text, length); }
  virtual int availableForWrite() { return 0; }
  virtual void flush() {}

  size_t printf(const char *format, ...) __attribute__((format(printf, 2, 3)));
  size_t print(const String &text) { return write(text.c_str(), text.length()); }
  size_t print(const char *text) { return write(text); }
  size_t print(char c) { return write((uint8_t)c); }
  size_t print(unsigned char number, int base = DEC) { return printNumber(String(number, base)); }
  size_t print(int number, int base = DEC) { return printNumber(String(number, base)); }
  size_t print(unsigned int number, int base = DEC) { return printNumber(String(number, base)); }
  size_t print(long number, int base = DEC) { return printNumber(String(number, base)); }
  size_t print(unsigned long number, int base = DEC) { return printNumber(String(number, base)); }
  size_t print(long long number, int base = DEC) { return printNumber(String(number, base)); }
  size_t print(unsigned long long number, int base = DEC) { return printNumber(String(number, base)); }
  size_t print(double number, int decimals = 2) { return print(String(number, decimals)); }
  size_t print(const Printable &thing) { return thing.printTo(*this); }

  size_t println() { return write("\r\n"); }
  template <class Thing> size_t println(const Thing &thing) {
    size_t length = print(thing);
    return length + println();
  }
  template <class Number> size_t println(Number number, int format) {
    size_t length = print(number, format);
    return length + println();
  }

private:
  // As on the real board: capital letters here, small ones in a String.
  size_t printNumber(String digits) { return digits.toUpperCase(), print(digits); }
};

// Everything that can also be read from.
class Stream : public Print {
public:
  virtual int available() = 0;
  virtual int read() = 0;
  virtual int peek() = 0;

  // How long the functions below wait for more, in milliseconds.
  void setTimeout(unsigned long ms) { timeout = ms; }
  unsigned long getTimeout() { return timeout; }
  String readString();
  String readStringUntil(char end);
  size_t readBytes(char *buffer, size_t length);
  size_t readBytes(uint8_t *buffer, size_t length) { return readBytes((char *)buffer, length); }
  size_t readBytesUntil(char end, char *buffer, size_t length);
  long parseInt();
  float parseFloat();
  bool find(const char *text);
  bool find(char c);

private:
  unsigned long timeout = 1000;
  int waitFor(bool isTaken);
  String readNumber(bool hasPoint);
};

// The text that goes over the USB cable, to the Serial Monitor and back.
class HWCDC : public Stream {
public:
  // USB has a speed of its own, so this number changes nothing.
  void begin(unsigned long baud = 0) { isStarted = true; }
  void end() { isStarted = false; }
  operator bool() const { return true; }
  int available() override;
  int read() override;
  int peek() override;
  using Print::write;
  size_t write(uint8_t byte) override;
  size_t write(const uint8_t *bytes, size_t length) override;
  // Without these, write(0) could also mean an empty text.
  size_t write(int number) { return write((uint8_t)number); }
  size_t write(unsigned int number) { return write((uint8_t)number); }
  size_t write(long number) { return write((uint8_t)number); }
  size_t write(unsigned long number) { return write((uint8_t)number); }
  int availableForWrite() override { return isStarted ? 256 : 0; }

private:
  bool isStarted = false;
};
extern HWCDC Serial;

void setup();
void loop();

// Some libraries switch pins through the chip's own registers. That isn't simulated, and the app says so.
extern "C" volatile uint32_t *pinRegister(uint8_t pin);
#define digitalPinToPort(pin) (pin)
#define digitalPinToBitMask(pin) (1UL << ((pin) & 31))
#define portOutputRegister(pin) pinRegister(pin)
#define portInputRegister(pin) pinRegister(pin)
// Says once that the program uses something that does nothing here.
extern "C" void notSimulated(const char *name);

// These work on the real board. The app says so, instead of acting as if they did something here.
#define NOT_YET(name) \
  __attribute__((unavailable(name " works on the real board, but this app can't simulate it yet")))

NOT_YET("analogWriteFrequency") void analogWriteFrequency(uint8_t pin, uint32_t frequency);
NOT_YET("tone") void tone(uint8_t pin, unsigned int frequency, unsigned long duration = 0);
NOT_YET("noTone") void noTone(uint8_t pin);
NOT_YET("pulseIn")
unsigned long pulseIn(uint8_t pin, uint8_t state, unsigned long timeout = 1000000L);
NOT_YET("attachInterrupt") void attachInterrupt(uint8_t pin, void (*function)(void), int mode);
NOT_YET("touchRead") uint32_t touchRead(uint8_t pin);

// The legs D6 and D7 can talk to other devices.
struct SerialNotYet {
  template <class... T> NOT_YET("Serial1") void begin(T...);
  template <class... T> NOT_YET("Serial1") void print(T...);
  template <class... T> NOT_YET("Serial1") void println(T...);
  template <class... T> NOT_YET("Serial1") void printf(T...);
  template <class... T> NOT_YET("Serial1") void write(T...);
  NOT_YET("Serial1") int available();
  NOT_YET("Serial1") int read();
};
extern SerialNotYet Serial1;
