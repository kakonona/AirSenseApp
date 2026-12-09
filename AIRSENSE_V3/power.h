#pragma once

void powerInit(bool screenOn = true);   // false = boot timer, TFT belum diinisialisasi
void powerTouch();
void wakeScreen();
void screenOffNow();
void handlePower();
bool screenIsOff();
bool powerAlert();      // alarm aktif: jangan deep sleep