#pragma once
#include <Arduino.h>

extern float R0;
extern int   count;               // jumlah sampel CO (per ~2,5 mnt) dalam jendela 8 jam
extern float curPpm, curRatio;

void  coInit(bool coldBoot);
void  coSetR0(float r0);          // disimpan di NVS
float readRs();
void  coSecondTick();
void  coCommit(uint64_t nowMs, bool force);
void  coReset();
float avg8h();
bool  coAlert();
