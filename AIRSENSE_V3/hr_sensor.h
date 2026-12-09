#pragma once
#include <Arduino.h>

extern int  heartRate;       // bpm, 0 = belum ada nilai valid
extern int  spo2;            // %,   0 = belum ada nilai valid
extern bool fingerPresent;

bool hrBegin();
void pollHR();
int  hrState();              // 0 = sensor error, 1 = tidak ada jari/standby/tidur, 2 = mengukur
void hrSleep();
void hrWake();

void hrPause();
void hrResume();