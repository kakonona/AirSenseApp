// Log waktu untuk pengujian performa, dibaca lewat:  adb logcat -s ReactNativeJS | findstr PERF
// Hanya mencatat; tidak mengubah perilaku apa pun.

/** Jam monoton untuk durasi di satu HP (ms, presisi sub-milidetik). */
export const perfNow = (): number => performance.now();

/** Bulatkan ms ke 1 desimal. */
export const ms1 = (value: number): string => (Math.round(value * 10) / 10).toFixed(1);

/** console.log(`[PERF] <nama> key=value ...`) */
export function perfLog(name: string, fields: Record<string, string | number | null | undefined>) {
  const parts = Object.entries(fields).map(([k, v]) => `${k}=${v ?? "-"}`);
  console.log(`[PERF] ${name} ${parts.join(" ")}`);
}
