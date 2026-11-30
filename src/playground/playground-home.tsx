// AirSense Playground: Home yang sama dengan aplikasi utama, tetapi semua nilainya diatur
// manual lewat tombol profil (pojok kiri atas). Data hanya disimpan di HP (AsyncStorage);
// tidak ada login, Firebase, maupun BLE.
import { AirQualityScore } from "@/components/air-quality-score";
import { MetricCard } from "@/components/metric-card";
import BottomNavbar from "@/components/navbar";
import { RecommendationCard } from "@/components/recommendation-card";
import { ScreenBackground } from "@/components/screen-background";
import { getRecommendations, getStatus } from "@/data/mock-air-quality";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Feather } from "@expo/vector-icons";
import { StatusBar } from "expo-status-bar";
import React from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Pressable,
  ScrollView,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

type PlaygroundState = {
  name: string;
  avatarColor: string;
  deviceName: string;
  wearable: boolean;
  online: boolean;
  aqi: number;
  pm25: number;
  pm10: number;
  co: number;
  spo2: number;
  bpm: number;
  bpmSpread: number; // variasi grafik riwayat BPM (+/-)
};

const STORAGE_KEY = "airsense:playground:v1";

const DEFAULT_STATE: PlaygroundState = {
  name: "Pengguna",
  avatarColor: "#fcd34d",
  deviceName: "AirSense",
  wearable: true,
  online: true,
  aqi: 64,
  pm25: 15.9,
  pm10: 24.2,
  co: 1.14,
  spo2: 98,
  bpm: 83,
  bpmSpread: 6,
};

const PRESETS: { label: string; values: Partial<PlaygroundState> }[] = [
  { label: "Baik", values: { aqi: 32, pm25: 7.6, pm10: 15.2, co: 0.4, spo2: 98, bpm: 76 } },
  { label: "Sedang", values: { aqi: 78, pm25: 25.1, pm10: 48.3, co: 1.6, spo2: 97, bpm: 84 } },
  { label: "Tidak sehat", values: { aqi: 165, pm25: 82.4, pm10: 120.5, co: 4.2, spo2: 94, bpm: 102 } },
  { label: "Bahaya", values: { aqi: 320, pm25: 270.0, pm10: 410.0, co: 12.5, spo2: 86, bpm: 128 } },
];

const AVATAR_COLORS = ["#fcd34d", "#A8D3B9", "#93c5fd", "#f9a8d4", "#c4b5fd", "#fdba74"];

const DAYS = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
const MONTHS = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];
const todayLabel = () => {
  const d = new Date();
  return `${DAYS[d.getDay()]}, ${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
};
const greeting = () => {
  const h = new Date().getHours();
  return h < 11 ? "Selamat pagi" : h < 15 ? "Selamat siang" : h < 18 ? "Selamat sore" : "Selamat malam";
};

// Riwayat BPM sintetis di sekitar nilai BPM (stabil selama nilai tidak diubah)
function bpmSeries(bpm: number, spread: number, n = 12) {
  if (bpm <= 0) return [];
  return Array.from({ length: n }, (_, i) =>
    Math.max(30, Math.round(bpm + spread * Math.sin(i * 1.7) * (i % 3 === 0 ? 1 : 0.6))),
  );
}

const rand = (min: number, max: number, digits = 0) => {
  const f = 10 ** digits;
  return Math.round((min + Math.random() * (max - min)) * f) / f;
};

function usePlaygroundState() {
  const [state, setState] = React.useState<PlaygroundState>(DEFAULT_STATE);
  const [loaded, setLoaded] = React.useState(false);

  React.useEffect(() => {
    void AsyncStorage.getItem(STORAGE_KEY)
      .then((raw) => {
        if (raw) setState({ ...DEFAULT_STATE, ...(JSON.parse(raw) as Partial<PlaygroundState>) });
      })
      .catch(() => {})
      .finally(() => setLoaded(true));
  }, []);

  React.useEffect(() => {
    if (!loaded) return;
    void AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(state)).catch(() => {});
  }, [state, loaded]);

  return [state, setState] as const;
}

// ── Kolom isian ──────────────────────────────────────────────────────────────
function NumberField({
  label,
  unit,
  value,
  onChange,
  decimal = false,
}: {
  label: string;
  unit?: string;
  value: number;
  onChange: (v: number) => void;
  decimal?: boolean;
}) {
  const [text, setText] = React.useState(String(value));
  const [shown, setShown] = React.useState(value);
  if (shown !== value) {
    // nilai berubah dari luar (preset / acak) -> tampilkan ulang, kecuali sama dengan ketikan
    setShown(value);
    if (Number(text.replace(",", ".")) !== value) setText(String(value));
  }
  return (
    <View style={{ flex: 1, minWidth: "45%" }}>
      <Text style={{ fontSize: 12, color: "#6B7280", marginBottom: 4 }}>
        {label}
        {unit ? ` (${unit})` : ""}
      </Text>
      <TextInput
        value={text}
        keyboardType={decimal ? "decimal-pad" : "number-pad"}
        onChangeText={(t) => {
          setText(t);
          const n = Number(t.replace(",", "."));
          onChange(Number.isFinite(n) ? n : 0);
        }}
        style={{
          borderWidth: 1,
          borderColor: "#DDE4DD",
          borderRadius: 12,
          paddingHorizontal: 12,
          paddingVertical: 10,
          fontSize: 15,
          color: "#111827",
          backgroundColor: "#fff",
        }}
      />
    </View>
  );
}

function ToggleRow({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 6 }}>
      <Text style={{ fontSize: 14, color: "#111827" }}>{label}</Text>
      <Switch value={value} onValueChange={onChange} trackColor={{ true: "#6B9E7E" }} />
    </View>
  );
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <Text style={{ fontSize: 13, fontWeight: "700", color: "#356347", marginTop: 18, marginBottom: 8 }}>
      {children}
    </Text>
  );
}

function SettingsSheet({
  visible,
  state,
  onChange,
  onClose,
}: {
  visible: boolean;
  state: PlaygroundState;
  onChange: (patch: Partial<PlaygroundState>) => void;
  onClose: () => void;
}) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <Pressable style={{ flex: 1, backgroundColor: "rgba(17,24,39,0.35)" }} onPress={onClose} />
        <View
          style={{
            maxHeight: "82%",
            backgroundColor: "#F7F8F3",
            borderTopLeftRadius: 24,
            borderTopRightRadius: 24,
            paddingTop: 10,
          }}
        >
          <View style={{ alignSelf: "center", width: 40, height: 4, borderRadius: 2, backgroundColor: "#D1D5DB" }} />
          <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: 20, paddingTop: 12 }}>
            <Text style={{ flex: 1, fontSize: 18, fontWeight: "700", color: "#111827" }}>Atur tampilan Home</Text>
            <Pressable accessibilityRole="button" onPress={onClose} hitSlop={12}>
              <Feather name="x" size={22} color="#6B7280" />
            </Pressable>
          </View>

          <ScrollView
            contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 32 }}
            keyboardShouldPersistTaps="handled"
          >
            <SectionTitle>Preset cepat</SectionTitle>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {PRESETS.map((p) => (
                <Pressable
                  key={p.label}
                  accessibilityRole="button"
                  onPress={() => onChange(p.values)}
                  style={{ paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, backgroundColor: "#E8F3EC" }}
                >
                  <Text style={{ color: "#356347", fontWeight: "600", fontSize: 13 }}>{p.label}</Text>
                </Pressable>
              ))}
              <Pressable
                accessibilityRole="button"
                onPress={() =>
                  onChange({
                    aqi: rand(0, 350),
                    pm25: rand(0, 250, 1),
                    pm10: rand(0, 400, 1),
                    co: rand(0, 15, 2),
                    spo2: rand(85, 100),
                    bpm: rand(50, 140),
                  })
                }
                style={{ paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, backgroundColor: "#FEF3C7" }}
              >
                <Text style={{ color: "#92400E", fontWeight: "600", fontSize: 13 }}>Acak</Text>
              </Pressable>
            </View>

            <SectionTitle>Profil</SectionTitle>
            <Text style={{ fontSize: 12, color: "#6B7280", marginBottom: 4 }}>Nama</Text>
            <TextInput
              value={state.name}
              onChangeText={(name) => onChange({ name })}
              maxLength={40}
              style={{
                borderWidth: 1,
                borderColor: "#DDE4DD",
                borderRadius: 12,
                paddingHorizontal: 12,
                paddingVertical: 10,
                fontSize: 15,
                color: "#111827",
                backgroundColor: "#fff",
              }}
            />
            <View style={{ flexDirection: "row", gap: 10, marginTop: 10 }}>
              {AVATAR_COLORS.map((c) => (
                <Pressable
                  key={c}
                  accessibilityRole="button"
                  accessibilityLabel={`Warna avatar ${c}`}
                  onPress={() => onChange({ avatarColor: c })}
                  style={{
                    width: 30,
                    height: 30,
                    borderRadius: 15,
                    backgroundColor: c,
                    borderWidth: state.avatarColor === c ? 3 : 0,
                    borderColor: "#111827",
                  }}
                />
              ))}
            </View>

            <SectionTitle>Perangkat</SectionTitle>
            <ToggleRow label="Wearable terpasang" value={state.wearable} onChange={(wearable) => onChange({ wearable })} />
            <ToggleRow label="Status online" value={state.online} onChange={(online) => onChange({ online })} />
            <Text style={{ fontSize: 12, color: "#6B7280", marginBottom: 4, marginTop: 6 }}>Nama perangkat</Text>
            <TextInput
              value={state.deviceName}
              onChangeText={(deviceName) => onChange({ deviceName })}
              maxLength={30}
              style={{
                borderWidth: 1,
                borderColor: "#DDE4DD",
                borderRadius: 12,
                paddingHorizontal: 12,
                paddingVertical: 10,
                fontSize: 15,
                color: "#111827",
                backgroundColor: "#fff",
              }}
            />

            <SectionTitle>Kualitas udara</SectionTitle>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
              <NumberField label="AQI" value={state.aqi} onChange={(aqi) => onChange({ aqi })} />
              <NumberField label="PM2.5" unit="µg/m³" decimal value={state.pm25} onChange={(pm25) => onChange({ pm25 })} />
              <NumberField label="PM10" unit="µg/m³" decimal value={state.pm10} onChange={(pm10) => onChange({ pm10 })} />
              <NumberField label="CO" unit="ppm" decimal value={state.co} onChange={(co) => onChange({ co })} />
            </View>

            <SectionTitle>Kesehatan</SectionTitle>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
              <NumberField label="SpO2" unit="%" value={state.spo2} onChange={(spo2) => onChange({ spo2 })} />
              <NumberField label="Detak jantung" unit="BPM" value={state.bpm} onChange={(bpm) => onChange({ bpm })} />
              <NumberField
                label="Variasi grafik BPM"
                unit="±"
                value={state.bpmSpread}
                onChange={(bpmSpread) => onChange({ bpmSpread })}
              />
            </View>

            <Pressable
              accessibilityRole="button"
              onPress={() => onChange(DEFAULT_STATE)}
              style={{ marginTop: 24, alignSelf: "center", padding: 10 }}
            >
              <Text style={{ color: "#B42318", fontWeight: "600" }}>Kembalikan ke awal</Text>
            </Pressable>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

// ── Home ─────────────────────────────────────────────────────────────────────
export default function PlaygroundHome() {
  const [s, setS] = usePlaygroundState();
  const [settingsOpen, setSettingsOpen] = React.useState(false);

  const update = React.useCallback(
    (patch: Partial<PlaygroundState>) => setS((prev) => ({ ...prev, ...patch })),
    [setS],
  );

  const name = s.name.trim() || "Pengguna";
  const status = getStatus(s.aqi);
  const recommendations = getRecommendations(status, s.aqi);
  const bpmHistory = React.useMemo(() => bpmSeries(s.bpm, s.bpmSpread), [s.bpm, s.bpmSpread]);

  return (
    <ScreenBackground>
      {/* Status bar HP (jam, notifikasi, sinyal, baterai) disembunyikan selama app terbuka.
          Swipe dari atas memunculkannya sebentar. */}
      <StatusBar hidden />
      <SafeAreaView style={{ flex: 1 }} edges={["top", "left", "right"]}>
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{ paddingBottom: 100 }}
          showsVerticalScrollIndicator={false}
        >
          {/* Header: avatar = tombol pengaturan */}
          <View
            style={{
              paddingHorizontal: 16,
              paddingTop: 16,
              paddingBottom: 8,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Atur nilai tampilan"
                onPress={() => setSettingsOpen(true)}
                style={({ pressed }) => ({
                  backgroundColor: s.avatarColor,
                  borderRadius: 50,
                  width: 48,
                  height: 48,
                  alignItems: "center",
                  justifyContent: "center",
                  opacity: pressed ? 0.75 : 1,
                })}
              >
                <Text style={{ fontSize: 18, fontWeight: "bold", color: "#78350f" }}>
                  {name.charAt(0).toUpperCase()}
                </Text>
                <View
                  style={{
                    position: "absolute",
                    right: -2,
                    bottom: -2,
                    width: 20,
                    height: 20,
                    borderRadius: 10,
                    backgroundColor: "#356347",
                    borderWidth: 2,
                    borderColor: "#fff",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Feather name="sliders" size={10} color="#fff" />
                </View>
              </Pressable>
              <View>
                <Text style={{ fontSize: 12, color: "#9ca3af" }}>{greeting()}</Text>
                <Text style={{ fontSize: 18, fontWeight: "bold", color: "#111827" }}>{name}</Text>
              </View>
            </View>
            <View
              style={{
                backgroundColor: "#fee2e2",
                borderRadius: 50,
                width: 40,
                height: 40,
                alignItems: "center",
                justifyContent: "center",
                borderWidth: 2,
                borderColor: "#fecaca",
              }}
            >
              <Feather name="bell" size={18} color="#dc2626" />
            </View>
          </View>

          {!s.wearable ? (
            <View
              style={{
                marginHorizontal: 16,
                marginTop: 24,
                padding: 24,
                alignItems: "center",
                backgroundColor: "#fff",
                borderRadius: 24,
                elevation: 2,
              }}
            >
              <View
                style={{
                  width: 60,
                  height: 60,
                  borderRadius: 30,
                  backgroundColor: "#E8F3EC",
                  alignItems: "center",
                  justifyContent: "center",
                  marginBottom: 16,
                }}
              >
                <Feather name="bluetooth" size={28} color="#356347" />
              </View>
              <Text style={{ fontSize: 18, fontWeight: "700", color: "#111827", textAlign: "center" }}>
                Belum ada wearable
              </Text>
              <Text style={{ marginTop: 8, fontSize: 14, lineHeight: 20, color: "#6B7280", textAlign: "center" }}>
                Tambahkan perangkat AirSense untuk melihat data sensor di sini.
              </Text>
            </View>
          ) : (
            <>
              <View
                style={{
                  marginHorizontal: 16,
                  marginTop: 12,
                  padding: 16,
                  borderRadius: 18,
                  backgroundColor: "#fff",
                  flexDirection: "row",
                  alignItems: "center",
                  elevation: 2,
                }}
              >
                <View
                  style={{
                    width: 42,
                    height: 42,
                    borderRadius: 21,
                    backgroundColor: s.online ? "#E8F3EC" : "#F3F4F6",
                    alignItems: "center",
                    justifyContent: "center",
                    marginRight: 12,
                  }}
                >
                  <Feather name="bluetooth" size={20} color={s.online ? "#356347" : "#6B7280"} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 14, fontWeight: "600", color: "#111827" }}>
                    {s.deviceName || "Wearable AirSense"}
                  </Text>
                  <Text style={{ marginTop: 3, fontSize: 13, color: s.online ? "#356347" : "#6B7280" }}>
                    {s.online ? "Online" : "Offline"}
                  </Text>
                </View>
                <View
                  style={{
                    marginLeft: 12,
                    paddingVertical: 8,
                    paddingHorizontal: 10,
                    borderRadius: 12,
                    backgroundColor: "#E8F3EC",
                  }}
                >
                  <Text style={{ color: "#356347", fontSize: 12, fontWeight: "600" }}>
                    {s.online ? "Ganti" : "Hubungkan"}
                  </Text>
                </View>
              </View>

              {!s.online && (
                <Text style={{ marginHorizontal: 16, marginTop: 8, fontSize: 12, color: "#6b7280", textAlign: "center" }}>
                  Menampilkan data terakhir yang diterima.
                </Text>
              )}

              <View style={{ paddingVertical: 16, paddingHorizontal: 2 }}>
                <AirQualityScore
                  score={s.aqi}
                  date={todayLabel()}
                  pollutants={[
                    { label: "PM2.5", value: s.pm25, unit: "µg/m³", color: "#F0BD8C" },
                    { label: "PM10", value: s.pm10, unit: "µg/m³", color: "#F5E08C" },
                    { label: "CO", value: s.co, unit: "ppm", color: "#A8D3B9" },
                  ]}
                />
              </View>

              <View style={{ paddingBottom: 16, paddingHorizontal: 2 }}>
                <MetricCard spo2={s.spo2} heartRate={s.bpm} bpmHistory={bpmHistory} />
              </View>

              <View style={{ paddingHorizontal: 16, paddingBottom: 32 }}>
                <Text style={{ fontSize: 16, fontWeight: "bold", color: "#111827", marginBottom: 16 }}>
                  Rekomendasi
                </Text>
                {recommendations.length > 0 ? (
                  recommendations.map((rec) => <RecommendationCard key={rec.id} recommendation={rec} />)
                ) : (
                  <Text style={{ fontSize: 14, color: "#6b7280" }}>Tidak ada rekomendasi saat ini.</Text>
                )}
              </View>
            </>
          )}
        </ScrollView>

        {/* Navbar hanya tampilan; Playground cuma punya halaman Home */}
        <BottomNavbar activeTab="home" onTabPress={() => {}} />
        <SettingsSheet
          visible={settingsOpen}
          state={s}
          onChange={update}
          onClose={() => setSettingsOpen(false)}
        />
      </SafeAreaView>
    </ScreenBackground>
  );
}
