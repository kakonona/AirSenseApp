// ── VALIDASI NILAI SENSOR ────────────────────────────────────────────────────
// Satu-satunya tempat batas wajar tiap sensor. Nilai yang bukan angka (mis. "9a10", NaN)
// atau di luar batas = ANOMALI: tidak boleh diklasifikasikan, apalagi menjadi "Normal".
//   missing = memang belum ada nilai (null, atau 0 untuk SpO2/BPM = jari tidak terbaca)
//   anomaly = ada nilai, tetapi mustahil / rusak
//   valid   = boleh dinilai terhadap ambang peringatan
export type SensorKey = "SpO2" | "BPM" | "AQI" | "PM2.5" | "PM10" | "CO";

export const SENSOR_LIMITS: Record<SensorKey, { min: number; max: number }> = {
  SpO2: { min: 70, max: 100 },
  BPM: { min: 30, max: 220 },
  AQI: { min: 0, max: 500 }, // skala AQI berhenti di 500; udara lebih buruk dari itu tetap dilaporkan 500
  "PM2.5": { min: 0, max: 1000 },
  PM10: { min: 0, max: 1000 },
  CO: { min: 0, max: 1000 },
};

export type SensorCheck =
  | { state: "valid"; value: number }
  | { state: "missing" | "anomaly"; value: null };

const ZERO_IS_MISSING: SensorKey[] = ["SpO2", "BPM"];
export const ANOMALY_LABEL = "Anomali sensor";
export const MISSING_LABEL = "Belum terbaca";

export function checkSensor(key: SensorKey, raw: unknown): SensorCheck {
  if (raw === null || raw === undefined) return { state: "missing", value: null };
  if (typeof raw !== "number" || !Number.isFinite(raw)) return { state: "anomaly", value: null };
  if (raw === 0 && ZERO_IS_MISSING.includes(key)) return { state: "missing", value: null };
  const { min, max } = SENSOR_LIMITS[key];
  if (raw < min || raw > max) return { state: "anomaly", value: null };
  return { state: "valid", value: raw };
}

export const validOrNull = (key: SensorKey, raw: unknown) => checkSensor(key, raw).value;

// Daftar anomali disimpan sebagai teks "SpO2,AQI" (RTDB menghapus array kosong)
export const packAnomaly = (keys: SensorKey[]) => keys.join(",");
export function unpackAnomaly(text: unknown): SensorKey[] {
  if (typeof text !== "string") return [];
  return text.split(",").filter((k): k is SensorKey => k in SENSOR_LIMITS);
}
