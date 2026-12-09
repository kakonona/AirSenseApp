import { ANOMALY_LABEL, checkSensor } from "@/lib/sensor-validity";
import React, { useEffect, useRef, useState } from "react";
import {
  Animated,
  Pressable,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { Path, Svg } from "react-native-svg";

interface PollutantReading {
  label: string;
  value: number | null; // null = anomali, tampil "—"
  unit: string;
  color: string;
}

interface AirQualityScoreProps {
  score?: number;
  date?: string;
  pollutants?: PollutantReading[];
  onPressArrow?: () => void;
  // belum ada data hari ini: tampil "—" dan gauge abu-abu
  empty?: boolean;
  emptyNote?: string;
  // wearable mengirim nilai AQI mustahil
  anomaly?: boolean;
}

const ANOMALY_LEVEL = { label: ANOMALY_LABEL, color: "#B45309" };
const ANOMALY_NOTE =
  "Nilai AQI dari sensor tidak masuk akal (harus angka 0–500), jadi tidak dinilai. Periksa wearable.";

const EMPTY_LEVEL = {
  label: "Belum ada data hari ini",
  color: "#6B7280",
};

const DEFAULT_POLLUTANTS: PollutantReading[] = [
  { label: "PM2.5", value: 39.2, unit: "µg/m³", color: "#F0BD8C" },
  { label: "PM10", value: 101.34, unit: "µg/m³", color: "#F5E08C" },
  { label: "CO", value: 0.49, unit: "µg/m³", color: "#A8D3B9" },
];

// Gradasi 0–500 mengikuti breakpoint AQI.
const COLOR_STOPS: { aqi: number; r: number; g: number; b: number }[] = [
  { aqi: 0, r: 168, g: 211, b: 185 }, // Baik
  { aqi: 50, r: 168, g: 211, b: 185 },
  { aqi: 100, r: 240, g: 222, b: 150 }, // Sedang
  { aqi: 150, r: 236, g: 191, b: 145 }, // Tidak sehat (sensitif)
  { aqi: 200, r: 224, g: 148, b: 140 }, // Tidak sehat
  { aqi: 300, r: 189, g: 150, b: 196 }, // Sangat tidak sehat
  { aqi: 500, r: 163, g: 110, b: 110 }, // Berbahaya
];

function lerpColor(aqi: number): { r: number; g: number; b: number } {
  const clamped = Math.min(500, Math.max(0, aqi));
  for (let i = 0; i < COLOR_STOPS.length - 1; i++) {
    const a = COLOR_STOPS[i];
    const b = COLOR_STOPS[i + 1];
    if (clamped <= b.aqi) {
      const t = (clamped - a.aqi) / (b.aqi - a.aqi);
      return {
        r: Math.round(a.r + (b.r - a.r) * t),
        g: Math.round(a.g + (b.g - a.g) * t),
        b: Math.round(a.b + (b.b - a.b) * t),
      };
    }
  }
  const last = COLOR_STOPS[COLOR_STOPS.length - 1];
  return { r: last.r, g: last.g, b: last.b };
}

function toHex({ r, g, b }: { r: number; g: number; b: number }) {
  return (
    "#" +
    [r, g, b]
      .map((v) => Math.min(255, Math.max(0, v)).toString(16).padStart(2, "0"))
      .join("")
  );
}

const AQI_LEVELS = [
  {
    max: 50,
    label: "Baik",
    color: "#5E9E6F",
    range: "0–50",
    verdict: "Aman",
    note: "Udara bersih, aman untuk semua aktivitas di luar.",
  },
  {
    max: 100,
    label: "Sedang",
    color: "#B08A12",
    range: "51–100",
    verdict: "Cukup aman",
    note: "Kelompok sensitif sebaiknya tidak terlalu lama di luar.",
  },
  {
    max: 150,
    label: "Tidak Sehat utk Sensitif",
    color: "#C97A3D",
    range: "101–150",
    verdict: "Waspada",
    note: "Anak, lansia & penderita asma kurangi aktivitas di luar.",
  },
  {
    max: 200,
    label: "Tidak Sehat",
    color: "#C15C55",
    range: "151–200",
    verdict: "Tidak aman",
    note: "Batasi aktivitas di luar dan gunakan masker.",
  },
  {
    max: 300,
    label: "Sangat Tidak Sehat",
    color: "#8E5FA3",
    range: "201–300",
    verdict: "Bahaya",
    note: "Hindari aktivitas di luar, gunakan masker N95.",
  },
  {
    max: Infinity,
    label: "Berbahaya",
    color: "#7A4A4A",
    range: "301+",
    verdict: "Darurat",
    note: "Tetap di dalam ruangan, tutup jendela & pintu.",
  },
];

function getLevel(s: number): (typeof AQI_LEVELS)[number] {
  return (
    AQI_LEVELS.find((lvl) => s <= lvl.max) ?? AQI_LEVELS[AQI_LEVELS.length - 1]
  );
}

function ellipticalXY(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  angleDeg: number,
) {
  const rad = (angleDeg * Math.PI) / 180;
  return { x: cx + rx * Math.cos(rad), y: cy + ry * Math.sin(rad) };
}

const CornerArrowButton = ({ onPress }: { onPress?: () => void }) => (
  <Pressable
    onPress={onPress}
    hitSlop={8}
    style={{
      position: "absolute",
      bottom: 0,
      right: 0,
      width: 32,
      height: 32,
      borderRadius: 16,
      backgroundColor: "rgba(0,0,0,0.85)",
      alignItems: "center",
      justifyContent: "center",
    }}
  >
    <Text style={{ color: "#fff", fontSize: 14, fontWeight: "700" }}>↗</Text>
  </Pressable>
);

export const AirQualityScore = React.memo(
  ({
    score: externalScore,
    date = "Senin, 25 Mei 2026",
    pollutants = DEFAULT_POLLUTANTS,
    onPressArrow,
    empty: noData = false,
    emptyNote,
    anomaly = false,
  }: AirQualityScoreProps) => {
    const animatedScore = useRef(new Animated.Value(110)).current;
    const [displayScore, setDisplayScore] = useState(110);
    const targetScore = useRef(110);

    const { width: screenW } = useWindowDimensions();

    useEffect(() => {
      const id = animatedScore.addListener(({ value }) => {
        setDisplayScore(value);
      });
      return () => animatedScore.removeListener(id);
    }, [animatedScore]);

    useEffect(() => {
      if (externalScore !== undefined) return;
      const interval = setInterval(() => {
        const delta = Math.floor(Math.random() * 31) - 15;
        const next = Math.min(500, Math.max(0, targetScore.current + delta));
        targetScore.current = next;
        Animated.spring(animatedScore, {
          toValue: next,
          useNativeDriver: false,
          damping: 18,
          stiffness: 120,
          mass: 1,
        }).start();
      }, 1000);
      return () => clearInterval(interval);
    }, [animatedScore, externalScore]);

    const isAnomaly =
      !noData &&
      (anomaly ||
        (externalScore !== undefined &&
          checkSensor("AQI", externalScore).state !== "valid"));
    const empty = noData || isAnomaly;
    const score = empty ? 0 : (externalScore ?? displayScore);

    const cardW = screenW - 32;
    const ARC_W = Math.min(cardW - 16, 380);
    const ARC_H = ARC_W * 0.52;
    const SW = ARC_W * 0.115;
    const cx = ARC_W / 2;
    const cy = ARC_H + SW / 2;
    const rx = ARC_W / 2 - SW / 2;
    const ry = ARC_H - SW / 2;

    const START_DEG = 190;
    const END_DEG = 350;
    const totalSpan = END_DEG - START_DEG;

    const frac = Math.min(1, Math.max(0, score / 500));
    const progSpan = frac * totalSpan;

    const colorAtScore = lerpColor(score);
    const colorHex = toHex(colorAtScore);

    // Busur digambar per segmen kecil agar gradasi mengikuti lengkungan.
    const ARC_SEGMENTS = 100;
    const progressSegs: { path: string; color: string }[] = [];
    if (frac > 0.004) {
      const segCount = Math.max(1, Math.ceil(ARC_SEGMENTS * frac));
      const overlapDeg = totalSpan * 0.001;
      for (let i = 0; i < segCount; i++) {
        const t0 = (i / segCount) * frac;
        const t1 = ((i + 1) / segCount) * frac;
        const deg0 = START_DEG + t0 * totalSpan - (i === 0 ? 0 : overlapDeg);
        const deg1 =
          START_DEG + t1 * totalSpan + (i === segCount - 1 ? 0 : overlapDeg);
        const p0 = ellipticalXY(cx, cy, rx, ry, deg0);
        const p1 = ellipticalXY(cx, cy, rx, ry, deg1);
        const midT = (t0 + t1) / 2;
        const aqiAtMid = frac > 0 ? (midT / frac) * score : 0;
        progressSegs.push({
          path: `M ${p0.x} ${p0.y} A ${rx} ${ry} 0 0 1 ${p1.x} ${p1.y}`,
          color: toHex(lerpColor(aqiAtMid)),
        });
      }
    }
    const progEndDeg = START_DEG + progSpan;
    const progStart = ellipticalXY(cx, cy, rx, ry, START_DEG);
    const progEnd = ellipticalXY(cx, cy, rx, ry, progEndDeg);

    const trackStart = ellipticalXY(cx, cy, rx, ry, START_DEG + progSpan);
    const trackEnd = ellipticalXY(cx, cy, rx, ry, END_DEG);
    const trackLargeArc = totalSpan - progSpan > 180 ? 1 : 0;
    const trackPath =
      frac < 1
        ? `M ${trackStart.x} ${trackStart.y} A ${rx} ${ry} 0 ${trackLargeArc} 1 ${trackEnd.x} ${trackEnd.y}`
        : "";

    const realLevel = getLevel(score);
    const level = isAnomaly
      ? { ...realLevel, ...ANOMALY_LEVEL }
      : empty
        ? { ...realLevel, ...EMPTY_LEVEL }
        : realLevel;

    return (
      <View style={{ paddingHorizontal: 16 }}>
        <View
          style={{
            backgroundColor: "#fff",
            borderRadius: 24,
            paddingVertical: 12,
            paddingHorizontal: 12,
            width: "100%",
            elevation: 3,
            shadowColor: "#000",
            shadowOpacity: 0.06,
            shadowRadius: 8,
            shadowOffset: { width: 0, height: 2 },
          }}
        >
          <Text
            style={{
              fontSize: 19,
              fontWeight: "700",
              color: "#111827",
              marginBottom: 1,
            }}
          >
            Kualitas udara saat ini
          </Text>
          <Text style={{ fontSize: 12, color: "#9ca3af", marginBottom: 2 }}>
            {date}
          </Text>

          <View
            style={{
              width: ARC_W,
              height: ARC_H + SW,
              alignSelf: "center",
              alignItems: "center",
              justifyContent: "flex-end",
            }}
          >
            <Svg
              width={ARC_W}
              height={ARC_H + SW}
              style={{ position: "absolute", top: 0 }}
            >
              {trackPath !== "" && (
                <Path
                  d={trackPath}
                  stroke="#dfe2e6"
                  strokeWidth={SW}
                  fill="none"
                  strokeLinecap="round"
                />
              )}
              {progressSegs.map((seg, i) => (
                <Path
                  key={i}
                  d={seg.path}
                  stroke={seg.color}
                  strokeWidth={SW}
                  fill="none"
                  strokeLinecap="round"
                />
              ))}
            </Svg>

            <View style={{ alignItems: "center", marginBottom: ARC_H * 0.15 }}>
              <Text
                style={{
                  fontSize: ARC_W * 0.22,
                  fontWeight: "700",
                  color: "#111827",
                  lineHeight: ARC_W * 0.23,
                }}
              >
                {empty ? "—" : score >= 500 ? "500+" : Math.round(score)}
              </Text>
              <Text style={{ fontSize: 11, color: "#9ca3af", marginTop: 1 }}>
                AQI⁺
              </Text>
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  marginTop: 5,
                  paddingVertical: 4,
                  paddingHorizontal: 11,
                  borderRadius: 999,
                  backgroundColor: level.color + "1F",
                  borderWidth: 1,
                  borderColor: level.color + "40",
                }}
              >
                <View
                  style={{
                    width: 7,
                    height: 7,
                    borderRadius: 4,
                    backgroundColor: level.color,
                    marginRight: 6,
                  }}
                />
                <Text
                  style={{
                    fontSize: 15,
                    fontWeight: "800",
                    color: level.color,
                    letterSpacing: 0.2,
                  }}
                  numberOfLines={1}
                >
                  {level.label}
                </Text>
              </View>
            </View>
          </View>

          <View
            style={{
              alignItems: "center",
              marginTop: -14,
              paddingHorizontal: 12,
            }}
          >
            <Text
              style={{
                fontSize: 12.5,
                color: "#4b5563",
                textAlign: "center",
                lineHeight: 17,
              }}
            >
              {empty ? (
                isAnomaly
                  ? ANOMALY_NOTE
                  : (emptyNote ?? "Data akan muncul otomatis saat wearable mengirim data.")
              ) : (
                <>
                  <Text style={{ fontWeight: "800", color: level.color }}>
                    {level.verdict}
                  </Text>
                  <Text style={{ color: "#9ca3af" }}>
                    {"  ·  "}AQI {level.range}
                    {"\n"}
                  </Text>
                  {level.note}
                </>
              )}
            </Text>
          </View>

          <View
            style={{
              flexDirection: "row",
              marginTop: 10,
              gap: 6,
              justifyContent: "center",
              alignItems: "center",
              flexWrap: "wrap",
            }}
          >
            {pollutants.map((p) => (
              <View
                key={p.label}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  backgroundColor: "#f7f8f9",
                  borderRadius: 20,
                  paddingVertical: 5,
                  paddingRight: 10,
                  paddingLeft: 5,
                }}
              >
                <View
                  style={{
                    width: 30,
                    height: 30,
                    borderRadius: 15,
                    backgroundColor: p.color,
                    alignItems: "center",
                    justifyContent: "center",
                    marginRight: 6,
                  }}
                >
                  <Text
                    style={{
                      fontSize: p.label.length > 2 ? 8.5 : 10,
                      fontWeight: "700",
                      color: "#ffffff",
                    }}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                  >
                    {p.label}
                  </Text>
                </View>
                <Text
                  style={{
                    fontSize: 12,
                    fontWeight: "600",
                    color: "#374151",
                  }}
                  numberOfLines={1}
                >
                  {noData || p.value === null || !Number.isFinite(p.value)
                    ? "—"
                    : p.value}{" "}
                  {p.unit}
                </Text>
              </View>
            ))}
          </View>
        </View>
      </View>
    );
  },
);
AirQualityScore.displayName = "AirQualityScore";
