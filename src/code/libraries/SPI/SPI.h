// SPI isn't simulated yet. This is only here because some I2C libraries can also use it.
#pragma once

#include <Arduino.h>

#define SPI_LSBFIRST 0
#define SPI_MSBFIRST 1
#define SPI_MODE0 0
#define SPI_MODE1 1
#define SPI_MODE2 2
#define SPI_MODE3 3
#define SPI_HAS_TRANSACTION

class SPISettings {
public:
  SPISettings(uint32_t clock = 1000000, uint8_t bitOrder = SPI_MSBFIRST, uint8_t mode = SPI_MODE0) {}
};

class SPIClass {
public:
  bool begin(int8_t sck = -1, int8_t miso = -1, int8_t mosi = -1, int8_t ss = -1);
  void end() {}
  void beginTransaction(SPISettings) {}
  void endTransaction() {}
  uint8_t transfer(uint8_t) { return 0; }
  void transfer(void *, uint32_t) {}
  void transferBytes(const uint8_t *, uint8_t *, uint32_t) {}
};
extern SPIClass SPI;
