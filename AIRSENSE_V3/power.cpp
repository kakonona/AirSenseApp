#include "power.h"
#include <Arduino.h>
#include "config.h"
#include "cycle.h"
#include "display.h"
#include "hr_sensor.h"
#include "aqi.h"
#include "co_sensor.h"

enum ScreenState { SCR_ON, SCR_DIM, SCR_OFF };
static ScreenState screenState = SCR_ON;
static uint32_t lastActivity = 0;
static bool prevAlert = false;

void powerInit(bool screenOn) {
  lastActivity = millis();
  screenState = screenOn ? SCR_ON : SCR_OFF;
}
void powerTouch()  { lastActivity = millis(); }
bool screenIsOff() { return screenState == SCR_OFF; }

// HR/SpO2 sengaja tidak ikut: perangkat dipakai menempel di tangan.
static bool isAlert() {
  return aqiMax > 150 || coAlert();
}
bool powerAlert() { return isAlert(); }

void wakeScreen() {
  lastActivity = millis();
  if (screenState == SCR_ON) return;

  if (screenState == SCR_OFF) {
    if (!displayReady()) {
      displayBegin();               // boot timer: TFT belum pernah diinisialisasi (BL ikut menyala)
    } else {
      gfx->displayOn();
      delay(120);
    }
    hrWake();
    updateDisplay(true);
  }
  setBacklight(BRIGHT_FULL);
  screenState = SCR_ON;
}

// Layar mati seketika, tanpa menunggu timer. Aman dipanggil berulang.
void screenOffNow() {
  if (screenState == SCR_OFF) return;
  setBacklight(0);
  gfx->displayOff();
  hrSleep();
  screenState = SCR_OFF;
}

void handlePower() {
  uint32_t now = millis();

  static bool lastBtn = HIGH;
  bool btn = digitalRead(WAKE_BTN);
  if (lastBtn == HIGH && btn == LOW) wakeScreen();
  lastBtn = btn;

  // Perangkat dipakai menempel di tangan: jari tidak menyalakan layar dan tidak menahannya.
  // Layar hanya dibangunkan tombol atau alarm.

  bool alert = isAlert();
  if (alert && !prevAlert) wakeScreen();
  prevAlert = alert;
  if (alert) lastActivity = now;

  // Mode siklus: layar menyala penuh selama jendela ukur, dimatikan oleh screenOffNow()
  // begitu data final terkirim. Timer redup/mati hanya dipakai di mode kontinu.
  if (!SCREEN_SAVER || !ALWAYS_AWAKE) return;

  uint32_t idle = now - lastActivity;
  if (screenState == SCR_ON && idle >= DIM_AFTER_MS) {
    setBacklight(BRIGHT_DIM);
    screenState = SCR_DIM;
  }
  if (screenState == SCR_DIM && idle >= OFF_AFTER_MS) {
    screenOffNow();
  }
}