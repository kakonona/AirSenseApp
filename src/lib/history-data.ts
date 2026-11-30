import { db } from "@/lib/firebase";
import { pendingDocs } from "@/lib/offline-queue";
import {
  Timestamp,
  collection,
  getDocs,
  orderBy,
  query,
  where,
} from "firebase/firestore";

export type Period = "Hari" | "Minggu" | "Bulan" | "Tahun" | "Semua";
export type Option = {
  key: string;
  label: string;
  start?: number;
  end?: number;
}; // ms, end eksklusif
export type Series = { labels: string[]; values: number[]; details?: BarDetail[] };
// Isi popup bar AQI. count = jumlah data di bar itu; record = data aslinya bila hanya satu.
export type BarDetail = {
  count: number;
  from: number; // ms, data pertama di bar
  to: number; // ms, data terakhir di bar
  pm25: number | null; // rata-rata bila count > 1
  pm10: number | null;
  co: number | null;
  record: HistoryRecord | null;
};
export type Data = {
  aqi: Series;
  hr: Series;
  spo2: Series;
  resolution?: string; // keterangan granularitas yang dipakai (mis. "per bulan")
  recordCount?: number; // jumlah data mentah yang dimuat (untuk log [PERF] history_load)
};

const DAY = 86400000;
const DAY_FULL = [
  "Minggu",
  "Senin",
  "Selasa",
  "Rabu",
  "Kamis",
  "Jumat",
  "Sabtu",
];
const DAY_SHORT = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];
const MONTHS = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];
const MONTHS_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des",
];
const pad = (n: number) => String(n).padStart(2, "0");

function emptyData(): Data {
  const emptySeries = { labels: [], values: [] };
  return { aqi: emptySeries, hr: emptySeries, spo2: emptySeries };
}

// ── Pilihan dropdown (murni kalender, tidak baca database) ───────────────────
export function buildOptions(period: Period): Option[] {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  const d = now.getDate();
  const out: Option[] = [];

  if (period === "Hari") {
    for (let i = 0; i < 14; i++) {
      const s = new Date(y, m, d - i);
      const e = new Date(y, m, d - i + 1);
      out.push({
        key: `d${i}`,
        label: `${DAY_FULL[s.getDay()]}, ${s.getDate()} ${MONTHS[s.getMonth()]} ${s.getFullYear()}`,
        start: s.getTime(),
        end: e.getTime(),
      });
    }
  } else if (period === "Minggu") {
    const dow = (now.getDay() + 6) % 7; // Senin = 0
    for (let i = 0; i < 8; i++) {
      const s = new Date(y, m, d - dow - i * 7);
      const e = new Date(s.getFullYear(), s.getMonth(), s.getDate() + 7);
      const last = new Date(e.getFullYear(), e.getMonth(), e.getDate() - 1);
      const label =
        s.getMonth() === last.getMonth()
          ? `${s.getDate()}–${last.getDate()} ${MONTHS[last.getMonth()]} ${last.getFullYear()}`
          : `${s.getDate()} ${MONTHS_SHORT[s.getMonth()]} – ${last.getDate()} ${MONTHS_SHORT[last.getMonth()]} ${last.getFullYear()}`;
      out.push({ key: `w${i}`, label, start: s.getTime(), end: e.getTime() });
    }
  } else if (period === "Bulan") {
    for (let i = 0; i < 12; i++) {
      const s = new Date(y, m - i, 1);
      const e = new Date(y, m - i + 1, 1);
      out.push({
        key: `m${i}`,
        label: `${MONTHS[s.getMonth()]} ${s.getFullYear()}`,
        start: s.getTime(),
        end: e.getTime(),
      });
    }
  } else if (period === "Tahun") {
    for (let i = 0; i < 3; i++) {
      out.push({
        key: `y${y - i}`,
        label: `${y - i}`,
        start: new Date(y - i, 0, 1).getTime(),
        end: new Date(y - i + 1, 0, 1).getTime(),
      });
    }
  } else {
    out.push({
      key: "all",
      label: "Semua data",
    });
  }
  return out;
}

// ── Baca + olah ──────────────────────────────────────────────────────────────
// Field null = tidak terukur pada siklus itu (mis. jari tidak terdeteksi). Tiap seri
// dirata-rata sendiri, jadi siklus tanpa SpO2/BPM tetap mengisi chart AQI.
type Key = "aqi" | "spo2" | "bpm";
const KEYS: Key[] = ["aqi", "spo2", "bpm"];
export type HistoryRecord = {
  historyId: string;
  timestamp: number;
  aqi: number | null;
  pm25: number | null;
  pm10: number | null;
  co: number | null;
  spo2: number | null;
  bpm: number | null;
  // Detail pengujian sinkronisasi (ms). null = tidak tercatat (data lama).
  receivedAtMs: number | null; // jam HP saat data diterima dari wearable
  syncedAtMs: number | null; // jam server Firestore saat data masuk (atau jam HP saat terkonfirmasi)
  syncedBy: "server" | "hp" | null;
  waiting: boolean; // masih tersimpan di HP, belum terkirim ke Firestore
  sequence: number | null;
  source: string | null;
};
type Rec = HistoryRecord & { t: number };

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);

function toRecord(id: string, x: Record<string, unknown>): HistoryRecord | null {
  if (!(x.timestamp instanceof Timestamp)) return null;
  const synced = x.synced_at instanceof Timestamp ? x.synced_at.toMillis() : null;
  const r: HistoryRecord = {
    historyId: typeof x.historyId === "string" ? x.historyId : id,
    timestamp: x.timestamp.toMillis(),
    aqi: num(x.aqi),
    pm25: num(x.pm25),
    pm10: num(x.pm10),
    co: num(x.co),
    spo2: num(x.spo2),
    bpm: num(x.bpm),
    receivedAtMs: num(x.received_at_ms),
    syncedAtMs: synced,
    syncedBy: synced === null ? null : "server",
    waiting: false,
    sequence: num(x.sequence),
    source: typeof x.source === "string" ? x.source : null,
  };
  return r.aqi === null && r.spo2 === null && r.bpm === null ? null : r;
}

// Hasil baca Firestore disimpan sementara: data baru dari wearable selalu lewat antrean
// lokal (pendingDocs), jadi Firestore tidak perlu dibaca ulang tiap layar di-refresh.
// Tanpa ini kuota baca harian paket gratis (50 ribu dokumen) cepat habis.
const SERVER_CACHE_MS = 10 * 60_000;
const serverCache = new Map<string, { at: number; records: Map<string, HistoryRecord> }>();

// Firestore + data lokal di HP (belum / baru tersinkron), digabung per id
async function readRecords(uid: string, start?: number, end?: number) {
  const base = collection(db, "profile", uid, "history");
  const ranged = start !== undefined && end !== undefined;
  const q = ranged
    ? query(
        base,
        where("timestamp", ">=", Timestamp.fromMillis(start)),
        where("timestamp", "<", Timestamp.fromMillis(end)),
        orderBy("timestamp"),
      )
    : query(base, orderBy("timestamp"));
  const pending = await pendingDocs(["profile", uid, "history"]).catch(() => []);
  const cacheKey = `${uid}|${start ?? ""}|${end ?? ""}`;
  const cached = serverCache.get(cacheKey);
  let byId = new Map<string, HistoryRecord>();
  if (cached && Date.now() - cached.at < SERVER_CACHE_MS) {
    byId = new Map(cached.records);
  } else {
    try {
      const snap = await getDocs(q);
      for (const d of snap.docs) {
        const r = toRecord(d.id, d.data());
        if (r) byId.set(d.id, r);
      }
      serverCache.set(cacheKey, { at: Date.now(), records: new Map(byId) });
    } catch (error) {
      // offline / kuota habis: pakai hasil baca terakhir + data lokal bila ada
      if (cached) byId = new Map(cached.records);
      else if (pending.length === 0) throw error;
      console.warn("[history] Firestore tidak terjangkau, memakai data lokal:", error);
    }
  }
  for (const p of pending) {
    const r = toRecord(p.id, p.data);
    if (!r) continue;
    if (ranged && (r.timestamp < start || r.timestamp >= end)) continue;
    const server = byId.get(p.id);
    if (server?.syncedAtMs != null) {
      // jam server lebih tepat daripada jam HP saat konfirmasi
      r.syncedAtMs = server.syncedAtMs;
      r.syncedBy = "server";
    } else if (p.syncedAt !== null) {
      r.syncedAtMs = p.syncedAt;
      r.syncedBy = "hp";
    } else {
      r.waiting = true;
    }
    byId.set(p.id, r);
  }
  return [...byId.values()].sort((a, b) => a.timestamp - b.timestamp);
}

export function fetchAllHistoryRecords(uid: string): Promise<HistoryRecord[]> {
  return readRecords(uid);
}

async function fetchRaw(uid: string, start?: number, end?: number): Promise<Rec[]> {
  const records = await readRecords(uid, start, end);
  return records.map((r) => ({ ...r, t: r.timestamp }));
}

type Acc = {
  label: string;
  sum: Record<Key, number>;
  n: Record<Key, number>;
  aqiRecs: Rec[]; // data yang membentuk bar AQI (untuk popup detail)
};
const newAcc = (label: string): Acc => ({
  label,
  sum: { aqi: 0, spo2: 0, bpm: 0 },
  n: { aqi: 0, spo2: 0, bpm: 0 },
  aqiRecs: [],
});
function addTo(a: Acc, r: Rec) {
  for (const k of KEYS) {
    const v = r[k];
    if (v === null) continue;
    a.sum[k] += v;
    a.n[k]++;
  }
  if (r.aqi !== null) a.aqiRecs.push(r);
}

function average(recs: Rec[], k: "pm25" | "pm10" | "co", digits: number) {
  const vals = recs.map((r) => r[k]).filter((v): v is number => v !== null);
  if (vals.length === 0) return null;
  const f = 10 ** digits;
  return Math.round((vals.reduce((s, v) => s + v, 0) / vals.length) * f) / f;
}

function detailOf(a: Acc): BarDetail {
  const recs = a.aqiRecs;
  const { t: _t, ...first } = recs[0];
  return {
    count: recs.length,
    from: recs[0].t,
    to: recs[recs.length - 1].t,
    pm25: average(recs, "pm25", 1),
    pm10: average(recs, "pm10", 1),
    co: average(recs, "co", 2),
    record: recs.length === 1 ? first : null,
  };
}

function toData(accs: Acc[], resolution?: string): Data {
  const series = (k: Key): Series => {
    const used = accs.filter((a) => a.n[k] > 0);
    return {
      labels: used.map((a) => a.label),
      values: used.map((a) => Math.round(a.sum[k] / a.n[k])),
    };
  };
  const aqiUsed = accs.filter((a) => a.n.aqi > 0);
  const d: Data = {
    aqi: { ...series("aqi"), details: aqiUsed.map(detailOf) },
    hr: series("bpm"),
    spo2: series("spo2"),
  };
  if (resolution !== undefined) d.resolution = resolution;
  return d;
}

// Rata-rata per kotak waktu. Kotak tanpa data dibuang → rentang chart mengikuti data.
export function bucket(
  recs: Rec[],
  start: number,
  size: number,
  n: number,
  labelOf: (i: number) => string,
): Data {
  const acc = Array.from({ length: n }, (_, i) => newAcc(labelOf(i)));
  for (const r of recs) {
    const i = Math.floor((r.t - start) / size);
    if (i < 0 || i >= n) continue;
    addTo(acc[i], r);
  }
  return toData(acc);
}

// ── Granularitas adaptif (Tahun & Semua) ─────────────────────────────────────
// Data yang belum genap setahun tetap ditampilkan: pilih satuan waktu terbesar yang
// masih menghasilkan >= 2 titik (tahun -> bulan -> hari -> jam -> per siklus).
type Level = { resolution: string; key: (d: Date) => string; label: (d: Date) => string };

function adaptiveLevels(withYear: boolean, includeYearLevel: boolean): Level[] {
  const levels: Level[] = [];
  if (includeYearLevel) {
    levels.push({
      resolution: "per tahun",
      key: (d) => `${d.getFullYear()}`,
      label: (d) => `${d.getFullYear()}`,
    });
  }
  levels.push(
    {
      resolution: "per bulan",
      key: (d) => `${d.getFullYear()}-${d.getMonth()}`,
      label: (d) =>
        withYear
          ? `${MONTHS_SHORT[d.getMonth()]} ${String(d.getFullYear()).slice(2)}`
          : MONTHS_SHORT[d.getMonth()],
    },
    {
      resolution: "per hari",
      key: (d) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`,
      label: (d) => `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]}`,
    },
    {
      resolution: "per jam",
      key: (d) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}-${d.getHours()}`,
      label: (d) => `${pad(d.getHours())}.00`,
    },
    {
      resolution: "",
      key: (d) => String(d.getTime()),
      label: (d) => `${pad(d.getHours())}.${pad(d.getMinutes())}`,
    },
  );
  return levels;
}

function groupBy(recs: Rec[], level: Level): Data {
  const groups: Acc[] = [];
  let lastKey: string | null = null;
  for (const r of recs) {
    const d = new Date(r.t);
    const k = level.key(d);
    if (k !== lastKey) {
      groups.push(newAcc(level.label(d)));
      lastKey = k;
    }
    addTo(groups[groups.length - 1], r);
  }
  return toData(groups, level.resolution);
}

// recs harus urut waktu naik
function adaptive(recs: Rec[], withYear: boolean, includeYearLevel: boolean): Data {
  if (recs.length === 0) return emptyData();
  const levels = adaptiveLevels(withYear, includeYearLevel);
  for (const level of levels) {
    const keys = new Set(recs.map((r) => level.key(new Date(r.t))));
    if (keys.size >= 2) return groupBy(recs, level);
  }
  return groupBy(recs, levels[levels.length - 1]);
}

export async function fetchHistory(
  uid: string,
  period: Period,
  o: Option,
): Promise<Data> {
  let count = 0;
  const raw = async (start?: number, end?: number) => {
    const recs = await fetchRaw(uid, start, end);
    count = recs.length;
    return recs;
  };
  const d = await buildHistory(raw, period, o);
  d.recordCount = count;
  return d;
}

async function buildHistory(
  fetchRange: (start?: number, end?: number) => Promise<Rec[]>,
  period: Period,
  o: Option,
): Promise<Data> {
  if (period === "Semua") {
    // tahun -> bulan -> hari -> jam -> per siklus, sesuai rentang data yang ada
    return adaptive(await fetchRange(), true, true);
  }

  const { start, end } = o;
  if (start === undefined || end === undefined) {
    throw new Error("Rentang tanggal riwayat tidak tersedia.");
  }

  if (period === "Tahun") {
    const y = new Date(start).getFullYear();
    const recs = await fetchRange(
      new Date(y, 0, 1).getTime(),
      new Date(y + 1, 0, 1).getTime(),
    );
    // per bulan bila data >= 2 bulan; kalau belum, turun ke hari / jam / per siklus
    return adaptive(recs, false, false);
  }

  const recs = await fetchRange(start, end);
  if (period === "Hari") {
    // 1 titik per siklus ukur, label = jam.menit data diterima
    return toData(
      recs.map((r) => {
        const t = new Date(r.t);
        const a = newAcc(`${pad(t.getHours())}.${pad(t.getMinutes())}`);
        addTo(a, r);
        return a;
      }),
    );
  }
  if (period === "Minggu")
    return bucket(recs, start, DAY, 7, (i) => DAY_SHORT[i]);
  const days = Math.round((end - start) / DAY); // Bulan
  return bucket(recs, start, DAY, days, (i) => String(i + 1));
}
