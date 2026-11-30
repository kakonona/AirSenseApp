#pragma once
#include <Arduino.h>

#ifndef MOTOR_PIN
#define MOTOR_PIN 7        // pin driver motor (transistor), aktif HIGH
#endif

const unsigned long MOTOR_RUN_MS = 1000;   // motor hidup SATU kali selama 1 detik, lalu mati
const uint8_t       MOTOR_PWM    = 125;    // kekuatan motor 0-255 (125 = ±49% duty), tidak langsung HIGH

void motorInit();          // di setup(): pin output LOW, lepas kunci hold dari deep sleep
void motorBuzz();          // nyalakan motor 1 detik dengan PWM (tidak memblok)
void motorTick();          // panggil tiap loop()
bool motorBusy();          // true selama motor masih hidup
void motorPrepareSleep();  // sebelum deep sleep: pin LOW + dikunci