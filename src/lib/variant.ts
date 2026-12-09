import Constants from "expo-constants";

// Ditentukan saat build (AIRSENSE_VARIANT). playground = Home dengan nilai manual, tanpa login/Firebase/BLE.
export const APP_VARIANT: string =
  (Constants.expoConfig?.extra as { variant?: string } | undefined)?.variant ?? "main";

export const IS_PLAYGROUND = APP_VARIANT === "playground";
