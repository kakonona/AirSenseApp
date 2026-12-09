#pragma once
#include <Arduino.h>

enum BootKind { BOOT_COLD, BOOT_TIMER, BOOT_BUTTON };

bool        rtcInit();                 // panggil paling awal; true bila state RTC valid
BootKind    bootKind();
const char* bootName(BootKind k);
uint64_t    uptimeMs();                // waktu sejak boot dingin, termasuk lama tidur
bool        rtcManualOff();
void        rtcSetManualOff(bool on);
// sleepMs = 0 -> tanpa timer, hanya tombol yang bisa membangunkan
[[noreturn]] void rtcDeepSleep(uint32_t sleepMs);