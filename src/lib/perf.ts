// Log uji performa: adb logcat -s ReactNativeJS | findstr PERF

export const perfNow = (): number => performance.now();

export const ms1 = (value: number): string => (Math.round(value * 10) / 10).toFixed(1);

export function perfLog(name: string, fields: Record<string, string | number | null | undefined>) {
  const parts = Object.entries(fields).map(([k, v]) => `${k}=${v ?? "-"}`);
  console.log(`[PERF] ${name} ${parts.join(" ")}`);
}
