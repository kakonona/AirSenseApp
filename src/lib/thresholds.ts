import { checkSensor } from "@/lib/sensor-validity";

// unknown = belum ada nilai; anomaly = nilai mustahil/rusak. Keduanya BUKAN "normal".
export type ThresholdStatus =
  | "normal"
  | "warning"
  | "danger"
  | "unknown"
  | "anomaly";
export type AlertParameter = "SpO2" | "BPM" | "AQI";

export function parameterThreshold(
  parameter: AlertParameter,
  raw: unknown,
): ThresholdStatus {
  const check = checkSensor(parameter, raw);
  if (check.state !== "valid")
    return check.state === "missing" ? "unknown" : "anomaly";
  const value = check.value;

  if (parameter === "SpO2") {
    return value < 90 ? "danger" : value < 95 ? "warning" : "normal";
  }
  if (parameter === "BPM") {
    return value < 60 || value > 100 ? "warning" : "normal";
  }
  return value > 100 ? "warning" : "normal";
}

// Urutan prioritas: bahaya nyata > peringatan > anomali > normal > belum ada nilai
export function thresholdStatusForReading(reading: {
  aqi: number | null;
  spo2: number | null;
  bpm: number | null;
  anomaly?: string[];
}): ThresholdStatus {
  const statuses = [
    parameterThreshold("SpO2", reading.spo2),
    parameterThreshold("BPM", reading.bpm),
    parameterThreshold("AQI", reading.aqi),
  ];
  if (reading.anomaly?.length) statuses.push("anomaly");
  for (const s of ["danger", "warning", "anomaly", "normal"] as const) {
    if (statuses.includes(s)) return s;
  }
  return "unknown";
}
