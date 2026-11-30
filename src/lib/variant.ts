import Constants from "expo-constants";

// Varian aplikasi ditentukan saat build (app.config.js, env AIRSENSE_VARIANT).
// "playground" = aplikasi coba-coba: tampilan Home dengan nilai yang diatur manual,
// tanpa login, tanpa Firebase, tanpa BLE.
export const APP_VARIANT: string =
  (Constants.expoConfig?.extra as { variant?: string } | undefined)?.variant ?? "main";

export const IS_PLAYGROUND = APP_VARIANT === "playground";
