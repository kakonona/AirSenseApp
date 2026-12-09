# AirSense

<p align="center">
  <img src="assets/images/ENTRY%20APP.png" alt="AirSense illustration: a motorcycle rider in the city" width="260" />
</p>

A wearable air quality and vital-sign monitor for motorcycle riders, with a companion Android app.

The wearable measures CO, PM2.5/PM10, heart rate and SpO2, then sends each measurement to the phone over Bluetooth Low Energy. The app shows the latest readings, keeps a history, and alerts the rider and their emergency contacts when a value crosses a safety threshold.

> Capstone team project. My part was the **mobile app** and the **3D-printed casing design**. The firmware in `AIRSENSE_V3/` is included for reference.

## Screenshots

| Welcome | Home | History |
| :---: | :---: | :---: |
| <img src="assets/images/homepage.jpg" alt="Welcome screen" width="240" /> | <img src="assets/images/monitoring.jpg" alt="Home screen with AQI gauge, heart rate and SpO2" width="240" /> | <img src="assets/images/history.jpg" alt="History screen with AQI, heart rate and SpO2 charts" width="240" /> |

The Home screenshot shows readings from the BLE test emulator (`AirSense-Dummy`), not the wearable.

## App features

- **AQI gauge**: animated arc with category, color scale and per-pollutant breakdown (PM2.5, PM10, CO).
- **Heart rate and SpO2 cards**: animated SpO2 wave fill and heart-rate trend from recent readings.
- **History and trends**: day, week (7 days, one point per day), month, year and all-time views. History can be exported as CSV from Settings.
- **Notifications**: local and push alerts when SpO2, heart rate or AQI cross a threshold, forwarded to emergency contacts.
- **Shared monitoring**: invite emergency contacts by link. They see the rider's live readings and receive alerts without owning a wearable.
- **Emergency alert screen**: the rider's location at the time of the alert on an OpenStreetMap map.
- **Offline first**: readings are stored on the phone and synced to Firestore when the connection returns.
- **Sensor validation**: impossible values (e.g. SpO2 above 100 %) are flagged as a sensor anomaly instead of being shown as normal.

### Simulated or illustrative parts

- The EKG-style line on the heart-rate card is drawn from the BPM value. The wearable has no ECG sensor.
- `MetricCard` falls back to random demo values when it receives no SpO2/BPM props.
- The **Playground** build variant (`AIRSENSE_VARIANT=playground`) uses manually entered values, with no login, Firebase or BLE.

## Tech stack

| Area | Tools |
| --- | --- |
| App | Expo (SDK 58), React Native, TypeScript, Expo Router, NativeWind, Reanimated, react-native-svg |
| Device link | react-native-ble-plx, Android foreground service |
| Backend | Firebase Auth, Cloud Firestore, Realtime Database |
| Alerts API | Cloudflare Worker (`wearable-alert-api/`), Vercel proxy (`vercel-proxy/`), Expo push notifications |

## Getting started

BLE and native Google Sign-In do not work in Expo Go, so a development build is needed.

```bash
npm install
cp .env.example .env.local   # fill in the values
npx expo run:android
```

| Variable | Purpose |
| --- | --- |
| `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` | Web OAuth client ID for Google Sign-In |
| `EXPO_PUBLIC_ALERT_API_URL` | Base URL of the alerts API |

To use your own Firebase project, replace the web config in `src/lib/firebase.ts` and place your `google-services.json` in the project root. The Firestore and Realtime Database rules are in `firestore.rules` and `database.rules.json`.

## Hardware

- **MCU**: ESP32-S3
- **Display**: 1.69" ST7789 TFT (240 × 280)
- **Sensors**: Bosch BMV080 (PM2.5/PM10), MAX30102 (heart rate, SpO2), analog CO gas sensor
- **Other**: vibration motor, Li-ion battery

The device wakes for a measurement window of up to 30 s, sends the final reading over BLE (20-byte frame with CRC-8, acknowledged by the app), then deep-sleeps for 120 s. Readings that are not acknowledged are kept on the device and resent on the next connection. AQI is computed on the device using the US EPA breakpoints with NowCast for PM.

## Project structure

```
src/app/              screens (Expo Router)
src/components/       UI components
src/lib/              BLE decoding, Firebase, offline queue, alerts, thresholds
wearable-alert-api/   Cloudflare Worker for push alerts and invitations
AIRSENSE_V3/          ESP32-S3 firmware (Arduino)
```
