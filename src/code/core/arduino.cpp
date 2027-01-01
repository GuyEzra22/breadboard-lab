#include "Arduino.h"

// What the app does for a program. Times are in microseconds since the program started.
#define FROM_APP(name) __attribute__((import_module("app"), import_name(name)))
extern "C" {
FROM_APP("setMode") void appSetMode(int pin, int mode);
FROM_APP("write") void appWrite(int pin, int value);
FROM_APP("read") int appRead(int pin);
FROM_APP("readNumber") int appReadNumber(int pin);
FROM_APP("readMillivolts") int appReadMillivolts(int pin);
FROM_APP("dim") void appDim(int pin, double share);
FROM_APP("printTooEarly") void appPrintTooEarly();
FROM_APP("print") void appPrint(const uint8_t *bytes, size_t length);
FROM_APP("typed") int appTyped();
FROM_APP("hear") int appHear(bool isTaken);
FROM_APP("wait") void appWait(double micros);
FROM_APP("micros") double appMicros();
FROM_APP("random") uint32_t appRandom();
FROM_APP("notSimulated") void appNotSimulated(const char *name, size_t length);
}

extern "C" {
// How many bits analogWrite uses: for each pin that it has taken over, and for the next ones.
static uint8_t pinBits[256];
static uint8_t writeBits = 8;

void pinMode(uint8_t pin, uint8_t mode) {
  pinBits[pin] = 0;
  appSetMode(pin, mode);
}
void digitalWrite(uint8_t pin, uint8_t val) { appWrite(pin, val); }
int digitalRead(uint8_t pin) { return appRead(pin); }

static uint8_t readBits = 12;
void analogReadResolution(uint8_t bits) { readBits = constrain(bits, 1, 16); }
uint16_t analogRead(uint8_t pin) {
  pinBits[pin] = 0;
  const int value = appReadNumber(pin);
  return readBits < 12 ? value >> (12 - readBits) : value << (readBits - 12);
}
uint32_t analogReadMilliVolts(uint8_t pin) {
  pinBits[pin] = 0;
  return appReadMillivolts(pin);
}

void analogWriteResolution(uint8_t pin, uint8_t resolution) {
  writeBits = constrain(resolution, 1, 14);
  if (pinBits[pin]) pinBits[pin] = writeBits;
}
void analogWrite(uint8_t pin, int value) {
  if (value < 0) return;
  // The highest number is always on, not almost always.
  if (!pinBits[pin]) pinBits[pin] = writeBits;
  const int steps = 1 << pinBits[pin];
  appDim(pin, value >= steps - 1 ? 1.0 : (double)value / steps);
}

void shiftOut(uint8_t dataPin, uint8_t clockPin, uint8_t bitOrder, uint8_t val) {
  for (int i = 0; i < 8; i++) {
    digitalWrite(dataPin, bitOrder == LSBFIRST ? bitRead(val, i) : bitRead(val, 7 - i));
    digitalWrite(clockPin, HIGH);
    digitalWrite(clockPin, LOW);
  }
}

uint8_t shiftIn(uint8_t dataPin, uint8_t clockPin, uint8_t bitOrder) {
  uint8_t value = 0;
  for (int i = 0; i < 8; i++) {
    digitalWrite(clockPin, HIGH);
    value |= digitalRead(dataPin) << (bitOrder == LSBFIRST ? i : 7 - i);
    digitalWrite(clockPin, LOW);
  }
  return value;
}

void delay(uint32_t ms) { appWait(ms * 1000.0); }
void delayMicroseconds(uint32_t us) { appWait(us); }
// Both start again from 0 when 32 bits are full, like on the real board.
unsigned long millis() { return (unsigned long)(uint64_t)(appMicros() / 1000.0); }
unsigned long micros() { return (unsigned long)(uint64_t)appMicros(); }
void yield() { appWait(0); }

void notSimulated(const char *name) { appNotSimulated(name, strlen(name)); }
volatile uint32_t *pinRegister(uint8_t) {
  static volatile uint32_t nothing;
  notSimulated("Switching pins through the chip’s registers");
  return &nothing;
}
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

// ---------- text
static std::string digitsOf(unsigned long long number, unsigned char base) {
  if (base < 2 || base > 36) base = 10;
  std::string digits;
  do digits.insert(digits.begin(), "0123456789abcdefghijklmnopqrstuvwxyz"[number % base]);
  while (number /= base);
  return digits;
}
// Only a decimal number has a minus. In other bases, the bits themselves are shown.
template <class Number> static std::string digitsOfSigned(Number number, unsigned char base) {
  if (base == 10 && number < 0) return "-" + digitsOf(0ULL - (unsigned long long)number, base);
  return digitsOf((std::make_unsigned_t<Number>)number, base);
}
String::String(unsigned char number, unsigned char base) : text(digitsOf(number, base)) {}
String::String(int number, unsigned char base) : text(digitsOfSigned(number, base)) {}
String::String(unsigned int number, unsigned char base) : text(digitsOf(number, base)) {}
String::String(long number, unsigned char base) : text(digitsOfSigned(number, base)) {}
String::String(unsigned long number, unsigned char base) : text(digitsOf(number, base)) {}
String::String(long long number, unsigned char base) : text(digitsOfSigned(number, base)) {}
String::String(unsigned long long number, unsigned char base) : text(digitsOf(number, base)) {}
String::String(float number, unsigned int decimals) : String((double)number, decimals) {}
String::String(double number, unsigned int decimals) {
  char buffer[400];
  snprintf(buffer, sizeof buffer, "%.*f", (int)min(decimals, 40u), number);
  text = buffer;
}

bool String::equalsIgnoreCase(const String &other) const {
  String a(*this), b(other);
  a.toLowerCase();
  b.toLowerCase();
  return a == b;
}
bool String::startsWith(const String &start, unsigned int offset) const {
  return offset <= length() && text.compare(offset, start.length(), start.text) == 0;
}
void String::setCharAt(unsigned int index, char c) {
  if (index < length()) text[index] = c;
}
char &String::operator[](unsigned int index) {
  static char nothing;
  nothing = 0;
  return index < length() ? text[index] : nothing;
}
void String::toCharArray(char *buffer, unsigned int size, unsigned int index) const {
  if (!buffer || !size) return;
  const std::string part = index < length() ? text.substr(index, size - 1) : "";
  memcpy(buffer, part.c_str(), part.size() + 1);
}
String String::substring(unsigned int from, unsigned int to) const {
  if (from > to) std::swap(from, to);
  if (from >= length()) return String();
  return String(text.substr(from, to - from).c_str());
}
void String::replace(char find, char replacement) {
  std::replace(text.begin(), text.end(), find, replacement);
}
void String::replace(const String &find, const String &replacement) {
  if (find.isEmpty()) return;
  for (size_t at = 0; (at = text.find(find.text, at)) != std::string::npos;) {
    text.replace(at, find.length(), replacement.text);
    at += replacement.length();
  }
}
void String::remove(unsigned int index, unsigned int count) {
  if (index < length()) text.erase(index, count);
}
void String::toLowerCase() {
  for (char &c : text) c = tolower(c);
}
void String::toUpperCase() {
  for (char &c : text) c = toupper(c);
}
void String::trim() {
  while (!text.empty() && isspace(text.back())) text.pop_back();
  while (!text.empty() && isspace(text.front())) text.erase(0, 1);
}

// ---------- reading and writing
size_t Print::write(const uint8_t *bytes, size_t length) {
  size_t written = 0;
  while (written < length && write(bytes[written])) written++;
  return written;
}
size_t Print::printf(const char *format, ...) {
  va_list values, again;
  va_start(values, format);
  va_copy(again, values);
  const int length = vsnprintf(nullptr, 0, format, values);
  va_end(values);
  std::string text(max(length, 0) + 1, 0);
  vsnprintf(text.data(), text.size(), format, again);
  va_end(again);
  return length > 0 ? write(text.data(), length) : 0;
}

// The next byte, or -1 when none comes in time.
int Stream::waitFor(bool isTaken) {
  const unsigned long start = millis();
  for (;;) {
    const int byte = isTaken ? read() : peek();
    if (byte >= 0) return byte;
    if (millis() - start >= timeout) return -1;
    delay(1);
  }
}
String Stream::readString() {
  String text;
  for (int c; (c = waitFor(true)) >= 0;) text += (char)c;
  return text;
}
String Stream::readStringUntil(char end) {
  String text;
  for (int c; (c = waitFor(true)) >= 0 && c != end;) text += (char)c;
  return text;
}
size_t Stream::readBytes(char *buffer, size_t length) {
  size_t count = 0;
  for (int c; count < length && (c = waitFor(true)) >= 0;) buffer[count++] = c;
  return count;
}
size_t Stream::readBytesUntil(char end, char *buffer, size_t length) {
  size_t count = 0;
  for (int c; count < length && (c = waitFor(true)) >= 0 && c != end;) buffer[count++] = c;
  return count;
}
String Stream::readNumber(bool hasPoint) {
  // First past everything that can't start a number.
  int c = waitFor(false);
  while (c >= 0 && c != '-' && !isDigit(c) && !(hasPoint && c == '.')) {
    read();
    c = waitFor(false);
  }
  String digits;
  while (isDigit(c) || (c == '-' && digits.isEmpty()) || (hasPoint && c == '.')) {
    if (c == '.') hasPoint = false;
    digits += (char)read();
    c = waitFor(false);
  }
  return digits;
}
long Stream::parseInt() { return readNumber(false).toInt(); }
float Stream::parseFloat() { return readNumber(true).toFloat(); }
bool Stream::find(const char *text) {
  String last;
  const unsigned int length = strlen(text);
  for (int c; !last.endsWith(text);) {
    if ((c = waitFor(true)) < 0) return false;
    last += (char)c;
    if (last.length() > length) last.remove(0, 1);
  }
  return true;
}
bool Stream::find(char c) {
  const char text[] = {c, 0};
  return find(text);
}

HWCDC Serial;
int HWCDC::available() { return isStarted ? appTyped() : -1; }
int HWCDC::read() { return isStarted ? appHear(true) : -1; }
int HWCDC::peek() { return isStarted ? appHear(false) : -1; }
size_t HWCDC::write(uint8_t byte) { return write(&byte, 1); }
size_t HWCDC::write(const uint8_t *bytes, size_t length) {
  if (!isStarted) {
    appPrintTooEarly();
    return 0;
  }
  appPrint(bytes, length);
  return length;
}

__attribute__((export_name("setup"))) void runSetup() { setup(); }
__attribute__((export_name("loop"))) void runLoop() { loop(); }
