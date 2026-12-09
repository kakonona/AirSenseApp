#pragma once
#include <Arduino.h>

#ifndef MOTOR_PIN
#define MOTOR_PIN 7        // aktif HIGH
#endif

const unsigned long MOTOR_RUN_MS = 1000;
const uint8_t       MOTOR_PWM    = 125;    // 0-255

void motorInit();
void motorBuzz();
void motorTick();
bool motorBusy();
void motorPrepareSleep();