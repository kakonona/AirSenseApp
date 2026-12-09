#pragma once
#include <Arduino.h>

// Protokol BLE v3
//  ESP -> app (NOTIFY, 20 byte):
//   live     : frame tiap detik selama jendela ukur
//   final    : snapshot hasil jendela (flag bit1), dikirim ulang tiap detik sampai di-ACK
//   backlog  : hasil jendela lama yang belum di-ACK (flag bit2, + umur detik)
// app -> ESP (WRITE, 3 byte): [0xA6, seq lo, seq hi] = record dengan seq tsb sudah diterima
// Final yang tidak di-ACK disimpan ke backlog RTC dan dikirim lagi siklus berikutnya.

void    bleTick();          // panggil tiap loop(): start BLE, advertising ulang, kirim backlog
bool    bleSend();          // panggil tiap 1 detik: kirim frame live / final
void    bleFreezeFinal();   // sekali saat jendela selesai
bool    bleFinalAcked();
void    bleStashFinal();
uint8_t bleBacklogCount();
void    bleStop();
bool    bleConnected();
bool    bleStarted();