#pragma once
#include <Arduino.h>

// true: tidak pernah deep sleep otomatis. false: ukur maks 30 s, tidur 120 s.
const bool ALWAYS_AWAKE = false;

const unsigned long CYCLE_MEASURE_MS = 30UL * 1000UL;
const unsigned long CYCLE_SLEEP_MS   = 120UL * 1000UL;
// true: jendela selesai lebih awal hanya bila HR dan SpO2 juga valid.
const bool CYCLE_NEED_VITALS = true;
// true: tanpa jari di detik CYCLE_NOFINGER_CHECK_MS, langsung tidur.
const bool          CYCLE_SLEEP_IF_NO_FINGER = true;
const unsigned long CYCLE_NOFINGER_CHECK_MS  = 3000UL;
const unsigned long CYCLE_NOFINGER_AWAKE_MS  = 5000UL;   // total bangun tanpa jari, termasuk tunggu BLE

// Batas tunggu frame final terkirim setelah jendela selesai.
const unsigned long CYCLE_BLE_WAIT_MS  = 10000UL;
const unsigned long CYCLE_BLE_FLUSH_MS = 300UL;

enum CycleState { CY_WARMUP, CY_MEASURE };

void          cycleBegin();
void          cycleSecond();          // tiap 1 s, setelah data detik itu diproses
CycleState    cycleState();
bool          cycleWantsSleep();
bool          cycleWaitExpired();
const char*   cycleName();
uint32_t      cycleSleepMs();
unsigned long cycleRemainingS();
