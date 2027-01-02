#include "SPI.h"

bool SPIClass::begin(int8_t, int8_t, int8_t, int8_t) {
  notSimulated("SPI");
  return false;
}
SPIClass SPI;
