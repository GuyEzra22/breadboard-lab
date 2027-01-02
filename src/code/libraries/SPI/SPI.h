// Sends bytes to other chips over a clock and a data wire (SPI), with the same functions as in
// Espressif's core.
#pragma once

#include <Arduino.h>

#define FSPI 0
#define HSPI 1

#define SPI_LSBFIRST 0
#define SPI_MSBFIRST 1
#define SPI_MODE0 0
#define SPI_MODE1 1
#define SPI_MODE2 2
#define SPI_MODE3 3
#define SPI_HAS_TRANSACTION

class SPISettings {
public:
  SPISettings() {}
  SPISettings(uint32_t clock, uint8_t bitOrder, uint8_t dataMode)
      : _clock(clock), _bitOrder(bitOrder), _dataMode(dataMode) {}
  uint32_t _clock = 1000000;
  uint8_t _bitOrder = SPI_MSBFIRST;
  uint8_t _dataMode = SPI_MODE0;
};

class SPIClass {
public:
  // Only FSPI knows which pins to take by itself.
  SPIClass(uint8_t bus = HSPI) : bus(bus) {}
  ~SPIClass() { end(); }
  bool begin(int8_t sck = -1, int8_t miso = -1, int8_t mosi = -1, int8_t ss = -1);
  void end();

  void setBitOrder(uint8_t bitOrder) { settings._bitOrder = bitOrder; }
  void setDataMode(uint8_t dataMode) { settings._dataMode = dataMode; }
  void setFrequency(uint32_t frequency) { settings._clock = frequency; }
  void beginTransaction(SPISettings newSettings) { settings = newSettings; }
  void endTransaction() {}
  NOT_YET("SPI.setHwCs") void setHwCs(bool use);

  void write(uint8_t data) { writeBytes(&data, 1); }
  void write16(uint16_t data);
  void write32(uint32_t data);
  void writeBytes(const uint8_t *data, uint32_t size);
  // Each pixel has two bytes, and the second one goes first.
  void writePixels(const void *data, uint32_t size);
  void writePattern(const uint8_t *data, uint8_t size, uint32_t repeat);

  // No part in the app sends anything back over SPI yet, so these always give 0.
  uint8_t transfer(uint8_t data) { return write(data), 0; }
  uint16_t transfer16(uint16_t data) { return write16(data), 0; }
  uint32_t transfer32(uint32_t data) { return write32(data), 0; }
  void transfer(void *data, uint32_t size) { transferBytes((uint8_t *)data, (uint8_t *)data, size); }
  void transferBytes(const uint8_t *data, uint8_t *out, uint32_t size);

private:
  uint8_t bus;
  int8_t sck = -1, miso = -1, mosi = -1;
  bool isStarted = false;
  SPISettings settings;
};
extern SPIClass SPI;
