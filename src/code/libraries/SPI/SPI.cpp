#include "SPI.h"

extern "C" __attribute__((import_module("app"), import_name("spiPins"))) void
appSpiPins(int sck, int miso, int mosi, bool isStarted);
extern "C" __attribute__((import_module("app"), import_name("spi"))) void
appSpi(int sck, int mosi, uint32_t clock, const uint8_t *bytes, size_t length);

bool SPIClass::begin(int8_t newSck, int8_t newMiso, int8_t newMosi, int8_t ss) {
  if (isStarted) return true;
  if (newSck == -1 && newMiso == -1 && newMosi == -1 && ss == -1 && bus == FSPI) {
    newSck = SCK;
    newMiso = MISO;
    newMosi = MOSI;
  }
  if (newSck < 0) return false;
  sck = newSck;
  miso = newMiso;
  mosi = newMosi;
  appSpiPins(sck, miso, mosi, true);
  return isStarted = true;
}
void SPIClass::end() {
  if (isStarted) appSpiPins(sck, miso, mosi, false);
  isStarted = false;
}

static uint8_t turnedAround(uint8_t byte) {
  uint8_t result = 0;
  for (int i = 0; i < 8; i++) bitWrite(result, 7 - i, bitRead(byte, i));
  return result;
}
void SPIClass::writeBytes(const uint8_t *data, uint32_t size) {
  if (!isStarted || !size) return;
  if (settings._bitOrder == SPI_MSBFIRST) return appSpi(sck, mosi, settings._clock, data, size);
  std::string turned((const char *)data, size);
  for (char &byte : turned) byte = turnedAround(byte);
  appSpi(sck, mosi, settings._clock, (const uint8_t *)turned.data(), size);
}
void SPIClass::write16(uint16_t data) {
  const uint8_t bytes[] = {highByte(data), lowByte(data)};
  writeBytes(bytes, sizeof bytes);
}
void SPIClass::write32(uint32_t data) {
  const uint8_t bytes[] = {highByte(data >> 16), lowByte(data >> 16), highByte(data), lowByte(data)};
  writeBytes(bytes, sizeof bytes);
}
void SPIClass::writePixels(const void *data, uint32_t size) {
  std::string swapped((const char *)data, size);
  for (uint32_t i = 0; i + 1 < size; i += 2) std::swap(swapped[i], swapped[i + 1]);
  writeBytes((const uint8_t *)swapped.data(), size);
}
void SPIClass::writePattern(const uint8_t *data, uint8_t size, uint32_t repeat) {
  std::string all;
  all.reserve(size * repeat);
  while (repeat--) all.append((const char *)data, size);
  writeBytes((const uint8_t *)all.data(), all.size());
}
void SPIClass::transferBytes(const uint8_t *data, uint8_t *out, uint32_t size) {
  // Without data, it only makes the clock run.
  const std::string nothing(data ? 0 : size, 0);
  writeBytes(data ? data : (const uint8_t *)nothing.data(), size);
  if (out) memset(out, 0, size);
}

SPIClass SPI(FSPI);
