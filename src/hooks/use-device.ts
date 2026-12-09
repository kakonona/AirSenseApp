import { db, rtdb } from "@/lib/firebase";
import {
  checkSensor,
  packAnomaly,
  unpackAnomaly,
  validOrNull,
  type SensorKey,
} from "@/lib/sensor-validity";
import { subscribeLocalDevice, type LocalDevice } from "@/lib/local-device";
import { onValue, ref } from "firebase/database";
import {
  collection,
  limit,
  onSnapshot,
  orderBy,
  query,
} from "firebase/firestore";
import React from "react";

export type DeviceState = LocalDevice;

export const EMPTY_DEVICE: DeviceState = {
  status: "offline",
  wearable_added: false,
  threshold_status: "unknown",
  aqi: 0,
  pm25: 0,
  pm10: 0,
  co: 0,
  spo2: 0,
  bpm: 0,
};

// HP penerima BLE memakai nilai lokal; selain itu pakai yang terbaru dari lokal/RTDB.
function pickDevice(local: DeviceState | null, remote: DeviceState | null) {
  if (!local) return remote;
  if (!remote || local.status === "online") return local;
  return (remote.received_at_ms ?? 0) > (local.received_at_ms ?? 0) ? remote : local;
}

// validasi ulang sebelum ditampilkan: nilai mustahil jadi anomali
function sanitizeDevice(d: DeviceState | null): DeviceState | null {
  if (!d) return null;
  const anomaly = new Set(unpackAnomaly(d.sensor_anomaly));
  const clean = (key: SensorKey, raw: unknown) => {
    const check = checkSensor(key, raw);
    if (check.state === "anomaly") anomaly.add(key);
    return anomaly.has(key) ? 0 : (check.value ?? 0);
  };
  const values = {
    aqi: clean("AQI", d.aqi),
    pm25: clean("PM2.5", d.pm25),
    pm10: clean("PM10", d.pm10),
    co: clean("CO", d.co),
    spo2: clean("SpO2", d.spo2),
    bpm: clean("BPM", d.bpm),
  };
  return { ...d, ...values, sensor_anomaly: packAnomaly([...anomaly]) };
}

// nilai terkini: salinan lokal + Realtime Database device/{uid}
export function useDevice(uid?: string | null) {
  // disimpan bersama uid agar data akun lama tidak ikut tampil
  type Slot = { uid: string; value: DeviceState | null } | null;
  const [remote, setRemote] = React.useState<Slot>(null);
  const [local, setLocal] = React.useState<Slot>(null);
  React.useEffect(() => {
    if (!uid) return;
    const stopLocal = subscribeLocalDevice(uid, (value) => setLocal({ uid, value }));
    const stopRemote = onValue(
      ref(rtdb, `device/${uid}`),
      (snap) => setRemote({ uid, value: snap.val() as DeviceState | null }),
      () => setRemote({ uid, value: null }),
    );
    return () => {
      stopLocal();
      stopRemote();
    };
  }, [uid]);
  const device = React.useMemo(
    () =>
      sanitizeDevice(
        pickDevice(
          local && local.uid === uid ? local.value : null,
          remote && remote.uid === uid ? remote.value : null,
        ),
      ),
    [local, remote, uid],
  );
  return { device };
}

// N pembacaan BPM terakhir dari Firestore (urut lama → baru)
export function useRecentBpm(uid?: string | null, n = 12) {
  const [values, setValues] = React.useState<number[]>([]);
  React.useEffect(() => {
    if (!uid) return;
    const q = query(
      collection(db, "profile", uid, "history"),
      orderBy("timestamp", "desc"),
      limit(n),
    );
    return onSnapshot(
      q,
      (snap) =>
        setValues(
          snap.docs
            .map((d) => validOrNull("BPM", d.data().bpm))
            .filter((v): v is number => v !== null)
            .reverse(),
        ),
      () => setValues([]),
    );
  }, [uid, n]);
  return values;
}

export type MonitoredUser = {
  monitoringId: string;
  target_uid: string;
  target_name: string;
  status: "pending" | "accepted";
};

// Pengguna yang meminta/mengizinkan saya memantau mereka
export function useMonitoring(uid?: string | null) {
  const [all, setAll] = React.useState<MonitoredUser[]>([]);
  React.useEffect(() => {
    if (!uid) return;
    return onSnapshot(
      collection(db, "profile", uid, "monitoring"),
      (snap) => setAll(snap.docs.map((d) => d.data() as MonitoredUser)),
      () => setAll([]),
    );
  }, [uid]);
  return {
    accepted: all.filter((m) => m.status === "accepted"),
    pending: all.filter((m) => m.status === "pending"),
  };
}

export type Contact = {
  contactId: string;
  name: string;
  phone: string;
  type: "registered" | "guest";
  fcm_token: string;
  uid?: string;
  status: "pending" | "accepted" | "rejected";
};

// Orang-orang yang memantau saya (emergency_contacts)
export function useContacts(uid?: string | null) {
  const [list, setList] = React.useState<Contact[]>([]);
  React.useEffect(() => {
    if (!uid) return;
    return onSnapshot(
      collection(db, "profile", uid, "emergency_contacts"),
      (snap) => setList(snap.docs.map((d) => d.data() as Contact)),
      () => setList([]),
    );
  }, [uid]);
  return list;
}
