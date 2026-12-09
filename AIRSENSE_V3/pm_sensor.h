#pragma once
#include <Arduino.h>

extern float pm2_5, pm10;
extern bool  pmObstructed;
extern int   hFilled;

bool  pmBegin();
bool  pmOpen();
void  pmConfigure();
void  pollPM();
void  pmCollectSecond();
void  pmHourTick(uint64_t nowMs);
void  pmReset();
void  pmShutdown();
float pmNowcast25();
float pmNowcast10();

bool  pmSettled();
