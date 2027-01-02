#include "Wire.h"

// Sends bytes to a chip, reads some back, and gives one of the numbers of endTransmission.
extern "C" __attribute__((import_module("app"), import_name("i2c"))) int
appI2c(int sda, int scl, uint32_t clock, int address, const void *bytes, size_t length,
       void *answer, size_t answerLength);
extern "C" __attribute__((import_module("app"), import_name("i2cPins"))) void
appI2cPins(int sda, int scl, bool isStarted);

bool TwoWire::setPins(int newSda, int newScl) {
  if (isStarted) return false;
  sda = newSda;
  scl = newScl;
  return true;
}
bool TwoWire::begin(int newSda, int newScl, uint32_t frequency) {
  if (isStarted) return true;
  if (newSda >= 0) sda = newSda;
  if (newScl >= 0) scl = newScl;
  if (sda < 0) sda = SDA;
  if (scl < 0) scl = SCL;
  clock = frequency ? frequency : 100000;
  appI2cPins(sda, scl, true);
  return isStarted = true;
}
bool TwoWire::end() {
  if (isStarted) appI2cPins(sda, scl, false);
  isStarted = false;
  flush();
  return true;
}

bool TwoWire::setClock(uint32_t frequency) {
  if (!isStarted) return false;
  clock = constrain(frequency ? frequency : 100000, 1u, 1000000u);
  return true;
}
size_t TwoWire::setBufferSize(size_t size) {
  if (size < 32 || size > 4096) return 0;
  return bufferSize = size;
}

void TwoWire::beginTransmission(uint8_t newAddress) {
  address = newAddress;
  toSend.clear();
  isHeldBack = false;
}
uint8_t TwoWire::endTransmission(bool sendStop) {
  if (!isStarted) return 4;
  if (!sendStop) {
    isHeldBack = true;
    return 0;
  }
  return appI2c(sda, scl, clock, address, toSend.data(), toSend.size(), nullptr, 0);
}
size_t TwoWire::requestFrom(uint8_t from, size_t size, bool) {
  if (!isStarted || (isHeldBack && from != address)) return 0;
  if (!isHeldBack) toSend.clear();
  isHeldBack = false;
  readSoFar = 0;
  received.resize(min(size, bufferSize));
  if (appI2c(sda, scl, clock, from, toSend.data(), toSend.size(), received.data(), received.size()))
    received.clear();
  return received.size();
}

size_t TwoWire::write(uint8_t byte) { return write(&byte, 1); }
size_t TwoWire::write(const uint8_t *bytes, size_t length) {
  if (!isStarted) return 0;
  const size_t fitting = min(length, bufferSize - toSend.size());
  toSend.append((const char *)bytes, fitting);
  return fitting;
}

int TwoWire::read() {
  const int byte = peek();
  if (byte >= 0) readSoFar++;
  return byte;
}
int TwoWire::peek() { return available() ? (uint8_t)received[readSoFar] : -1; }
void TwoWire::flush() {
  toSend.clear();
  received.clear();
  readSoFar = 0;
}

TwoWire Wire;
