import { LinearGradient } from "expo-linear-gradient";
import React from "react";
import { StyleSheet, View } from "react-native";

/** Latar halaman: warna dasar, gradasi hijau ke kuning, lalu lapisan terang transparan. */
export function ScreenBackground({ children }: { children: React.ReactNode }) {
  return (
    <View style={styles.root}>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: "#EEF0F2" }]} />

      <LinearGradient
        colors={["#A8D3B9", "#FDEA70"]}
        start={{ x: 0, y: 0 }}
        end={{ x: 0.9, y: 1 }}
        locations={[0, 0.81]}
        style={StyleSheet.absoluteFill}
      />

      <View
        style={[
          StyleSheet.absoluteFill,
          { backgroundColor: "rgba(238, 240, 242, 0.76)" },
        ]}
      />

      <View style={styles.content}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  content: {
    flex: 1,
  },
});
