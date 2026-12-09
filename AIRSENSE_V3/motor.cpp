#include "motor.h"
#include <driver/gpio.h>

static bool          motorOn = false;
static unsigned long tStart  = 0;

static void motorPinLow() {
  analogWrite(MOTOR_PIN, 0);
  pinMode(MOTOR_PIN, OUTPUT);
  digitalWrite(MOTOR_PIN, LOW);
}

void motorInit() {
  gpio_hold_dis((gpio_num_t)MOTOR_PIN);
  pinMode(MOTOR_PIN, OUTPUT);
  digitalWrite(MOTOR_PIN, LOW);
  motorOn = false;
}

void motorBuzz() {
  if (motorOn) return;                     // sedang hidup: jangan perpanjang
  motorOn = true;
  tStart = millis();
  analogWrite(MOTOR_PIN, MOTOR_PWM);
}

void motorTick() {
  if (!motorOn) return;
  if (millis() - tStart >= MOTOR_RUN_MS) {
    motorPinLow();
    motorOn = false;
  }
}

bool motorBusy() { return motorOn; }

void motorPrepareSleep() {
  motorPinLow();
  gpio_hold_en((gpio_num_t)MOTOR_PIN);
  motorOn = false;
}