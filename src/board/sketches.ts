// The code of the ready-made circuits. For most people it's the first code for a board that they read,
// so every new thing is explained. Short lines fit next to the bench.

export const BLINK = `// Blinks an LED on pin D0.

// Runs once, when the board gets power.
void setup() {
  // D0 gives power out, instead of listening.
  pinMode(D0, OUTPUT);
}

// Runs again and again, forever.
void loop() {
  digitalWrite(D0, HIGH);  // 3.3V: the LED is on
  delay(1000);             // wait 1000 ms (1 second)
  digitalWrite(D0, LOW);   // 0V: the LED is off
  delay(1000);
}
`;

export const BUTTON = `// Each press switches the LED on or off.

bool isOn = false;      // is the LED on?
int lastButton = HIGH;  // the button a moment ago

void setup() {
  pinMode(D0, OUTPUT);  // the LED

  // The button joins D1 to GND. INPUT_PULLUP
  // holds D1 at HIGH while nobody presses.
  pinMode(D1, INPUT_PULLUP);
}

void loop() {
  // LOW while the button is pressed.
  int button = digitalRead(D1);

  // Only the start of a press counts,
  // not how long it is held.
  if (button == LOW && lastButton == HIGH) {
    isOn = !isOn;
    digitalWrite(D0, isOn);
  }
  lastButton = button;

  // The metal in a real button bounces for a few
  // milliseconds. Waiting skips that.
  delay(20);
}
`;

export const KNOB = `// The knob sets how bright the LED is.
// The Serial Monitor shows the numbers.

void setup() {
  // Start sending text to the computer.
  Serial.begin(115200);
}

void loop() {
  // From 0 (0V) to 4095 (about 3.1V).
  int knob = analogRead(A0);

  // analogWrite wants 0 to 255.
  int brightness = knob / 16;
  analogWrite(D1, brightness);

  Serial.print("Knob: ");
  Serial.print(knob);
  Serial.print("  Brightness: ");
  Serial.println(brightness);  // and a new line

  delay(100);
}
`;

export const BREATHE = `// The LED slowly gets brighter and dimmer,
// as if it was breathing.

void setup() {
  // analogWrite needs no pinMode.
}

void loop() {
  // From off (0) to fully on (255), step by step.
  for (int level = 0; level <= 255; level++) {
    analogWrite(D0, level);
    delay(6);
  }
  // And back.
  for (int level = 255; level >= 0; level--) {
    analogWrite(D0, level);
    delay(6);
  }
}
`;

export const RAINBOW = `// Fades from red to green to blue, and back.

void showColor(int red, int green, int blue) {
  analogWrite(D0, red);
  analogWrite(D1, green);
  analogWrite(D2, blue);
}

void setup() {
}

void loop() {
  for (int i = 0; i <= 255; i++) {
    showColor(255 - i, i, 0);  // red to green
    delay(8);
  }
  for (int i = 0; i <= 255; i++) {
    showColor(0, 255 - i, i);  // green to blue
    delay(8);
  }
  for (int i = 0; i <= 255; i++) {
    showColor(i, 0, 255 - i);  // blue to red
    delay(8);
  }
}
`;

export const NIGHT_LIGHT = `// Switches the LED on when it gets dark.

// Below this number it counts as dark.
// Try another one.
const int DARK = 1500;

void setup() {
  Serial.begin(115200);
  pinMode(D1, OUTPUT);
}

void loop() {
  // More light gives a higher number.
  int light = analogRead(A0);
  Serial.println(light);

  if (light < DARK) {
    digitalWrite(D1, HIGH);
  } else {
    digitalWrite(D1, LOW);
  }
  delay(200);
}
`;

export const TALK = `// Type on or off in the Serial Monitor.
// The LED does what you say.

void setup() {
  Serial.begin(115200);
  pinMode(D0, OUTPUT);
  Serial.println("Hello! Type on or off.");
}

void loop() {
  // Did you send something?
  if (Serial.available() > 0) {
    // Read it, up to where you pressed Enter.
    String line = Serial.readStringUntil('\\n');
    line.trim();  // drop the spaces around it

    if (line == "on") {
      digitalWrite(D0, HIGH);
      Serial.println("The LED is on.");
    } else if (line == "off") {
      digitalWrite(D0, LOW);
      Serial.println("The LED is off.");
    } else {
      Serial.println("I don't know: " + line);
    }
  }
}
`;

export const TILT = `// Feels how far the sensor is tilted. The LED
// lights up when it's more than 30 degrees.
// Open the Serial Monitor to see the numbers.

// A library: code from others that knows
// how to talk to this sensor.
#include <Adafruit_MPU6050.h>

Adafruit_MPU6050 sensor;

void setup() {
  Serial.begin(115200);
  pinMode(D0, OUTPUT);  // the LED

  // Looks for the sensor on SDA and SCL.
  if (!sensor.begin()) {
    Serial.println("Check the wires.");
    while (true) delay(100);  // stop here
  }
}

void loop() {
  // The sensor fills in these three.
  sensors_event_t pull, turn, temp;
  sensor.getEvent(&pull, &turn, &temp);

  // Lying flat, only Z feels the Earth: 9.8.
  float x = pull.acceleration.x;
  float y = pull.acceleration.y;
  float z = pull.acceleration.z;

  // The more X and Y feel, the bigger the angle.
  float tilt = degrees(atan2(sqrt(x * x + y * y), z));
  digitalWrite(D0, tilt > 30 ? HIGH : LOW);

  Serial.printf("X %5.1f  Y %5.1f  Z %5.1f", x, y, z);
  Serial.printf("  tilt %3.0f degrees\\n", tilt);
  delay(200);
}
`;

export const HELLO_SCREEN = `// Draws text and shapes on the color screen.

// A library: code from others that knows
// how to talk to this screen.
#include <Adafruit_ST7789.h>

// The pins for CS, DC and RST.
Adafruit_ST7789 screen(D1, D2, D3);

void setup() {
  // The screen is 240 dots wide and 320 high.
  screen.init(240, 320);
  screen.fillScreen(ST77XX_BLACK);

  // The place is always: from the left, from the top.
  screen.setCursor(30, 40);
  screen.setTextSize(3);
  screen.setTextColor(ST77XX_YELLOW);
  screen.print("Hello you!");

  // Corner, width, height, color.
  screen.fillRect(30, 100, 60, 60, ST77XX_RED);
  // Middle, size, color.
  screen.fillCircle(180, 130, 30, ST77XX_BLUE);
  screen.drawLine(30, 190, 210, 190, ST77XX_GREEN);
}

void loop() {
  // Count the seconds since the start.
  screen.setCursor(30, 220);
  screen.setTextSize(6);
  // The second color wipes out the old number.
  screen.setTextColor(ST77XX_WHITE, ST77XX_BLACK);
  screen.print(millis() / 1000);
  delay(100);
}
`;

export const BUBBLE = `// A bubble level, like the one on a builder's tool.
// Pick up the board and try to keep it green.

#include <Adafruit_MPU6050.h>
#include <Adafruit_ST7789.h>

Adafruit_MPU6050 sensor;
// The pins for CS, DC and RST.
Adafruit_ST7789 screen(D1, D2, D3);

const int SIZE = 16;  // of the bubble

// Where the bubble is now.
int x = 120;
int y = 160;

void setup() {
  screen.init(240, 320);
  screen.fillScreen(ST77XX_BLACK);

  if (!sensor.begin()) {
    screen.setTextSize(2);
    screen.print("Check the wires of the sensor.");
    while (true) delay(100);  // stop here
  }
}

void loop() {
  sensors_event_t pull, turn, temp;
  sensor.getEvent(&pull, &turn, &temp);

  // A bubble goes to the side that is up.
  // constrain keeps it on the screen.
  int newX = 120 - pull.acceleration.y * 20;
  int newY = 160 - pull.acceleration.x * 20;
  newX = constrain(newX, SIZE, 239 - SIZE);
  newY = constrain(newY, SIZE, 319 - SIZE);

  // Wipe out the old bubble, then draw the new one.
  if (newX != x || newY != y) {
    screen.fillCircle(x, y, SIZE, ST77XX_BLACK);
    x = newX;
    y = newY;
  }
  bool isLevel = abs(x - 120) < 6 && abs(y - 160) < 6;
  screen.fillCircle(x, y, SIZE, isLevel ? ST77XX_GREEN : ST77XX_ORANGE);
  screen.drawCircle(120, 160, SIZE + 8, ST77XX_WHITE);
  delay(20);
}
`;
