// Talks to other chips over two wires (I2C), with the same functions as in Espressif's core.
#pragma once

#include <Arduino.h>

#define WIRE_HAS_BUFFER_SIZE 1
#define WIRE_HAS_END 1
#ifndef I2C_BUFFER_LENGTH
#define I2C_BUFFER_LENGTH 128
#endif

class TwoWire : public Stream {
public:
  // Both functions change nothing once the bus has started.
  bool setPins(int sda, int scl);
  bool begin() { return begin(-1, -1); }
  bool begin(int sda, int scl, uint32_t frequency = 0);
  NOT_YET("Wire.begin(address)") bool begin(int address);
  bool end();

  bool setClock(uint32_t frequency);
  uint32_t getClock() { return clock; }
  void setTimeOut(uint16_t ms) { timeOut = ms; }
  uint16_t getTimeOut() { return timeOut; }
  size_t setBufferSize(size_t size);

  void beginTransmission(uint8_t address);
  // 0: it worked. 2: no chip answered. 4: something else went wrong.
  uint8_t endTransmission(bool sendStop = true);
  // Gives the number of bytes that came back.
  size_t requestFrom(uint8_t address, size_t size, bool sendStop = true);

  using Print::write;
  size_t write(uint8_t byte) override;
  size_t write(const uint8_t *bytes, size_t length) override;
  // Without these, write(0) could also mean an empty text.
  size_t write(int number) { return write((uint8_t)number); }
  size_t write(unsigned int number) { return write((uint8_t)number); }
  size_t write(long number) { return write((uint8_t)number); }
  size_t write(unsigned long number) { return write((uint8_t)number); }

  int available() override { return received.size() - readSoFar; }
  int read() override;
  int peek() override;
  void flush() override;

  NOT_YET("Wire.onReceive") void onReceive(void (*function)(int));
  NOT_YET("Wire.onRequest") void onRequest(void (*function)());

private:
  int sda = -1, scl = -1;
  uint32_t clock = 100000;
  uint16_t timeOut = 50;
  size_t bufferSize = I2C_BUFFER_LENGTH;
  bool isStarted = false;

  uint8_t address = 0;
  std::string toSend, received;
  size_t readSoFar = 0;
  // endTransmission(false) sends nothing yet. The next requestFrom does.
  bool isHeldBack = false;
};
extern TwoWire Wire;
