// "What do you wear?" setup steps, shown before the Health Connect /
// Apple Health permission screen (2026-12-15). Every watch reaches us
// through the phone's health store, but only once the member switches on
// sharing in the watch's own app, which we can't do for them.
//
// Not tested on real watches (none to hand). Paths come from each
// brand's help pages in December 2026 and menu names vary by app version,
// so the steps name the landmarks (Settings, Health Connect) rather than
// promise an exact tap-by-tap path.

export type HealthPlatform = "android" | "ios";

export type WearableBrand = "apple_watch" | "garmin" | "google_health" | "samsung" | "oura" | "other" | "phone_only";

export interface WearableBrandOption {
  id: WearableBrand;
  label: string;
  /** Which phones this choice makes sense on. */
  platforms: HealthPlatform[];
  /** Steps to show before connecting. Empty means connect straight away. */
  steps: Record<HealthPlatform, string[]>;
  /**
   * Android only: the brand app's package names as Health Connect reports
   * them on each step record (dataOrigin). Used to spot a watch that
   * isn't sharing yet. Empty means we can't check this choice.
   */
  androidPackages: string[];
  /** Play Store listing to send the member to their brand app. */
  androidAppName?: string;
  playStoreId?: string;
}

const STORE_NAME: Record<HealthPlatform, string> = {
  android: "Health Connect",
  ios: "Apple Health",
};

// Shown after the brand steps. A phone also counts steps, and if it
// outranks the watch the phone's lower count wins.
export const PRIORITY_STEP: Record<HealthPlatform, string> = {
  android:
    "Then, in your phone's Settings, open Health Connect, go to Steps and then Data sources and priority, and move your watch's app to the top.",
  ios: "Then, in the Health app, open Steps, go to Data Sources & Access, tap Edit and drag your watch's app to the top.",
};

export const WEARABLE_BRANDS: WearableBrandOption[] = [
  {
    id: "apple_watch",
    label: "Apple Watch",
    platforms: ["ios"],
    steps: { ios: [], android: [] },
    androidPackages: [],
  },
  {
    id: "garmin",
    label: "Garmin",
    platforms: ["android", "ios"],
    steps: {
      android: [
        "Open the Garmin Connect app.",
        "Go to More, then Settings, then Health Connect.",
        "Allow Steps, Sleep and Heart rate.",
      ],
      ios: [
        "Open the Garmin Connect app.",
        "Go to More, then Settings, then Connected Apps, then Apple Health.",
        "Turn on all categories.",
      ],
    },
    androidPackages: ["com.garmin.android.apps.connectmobile"],
    androidAppName: "Garmin Connect",
    playStoreId: "com.garmin.android.apps.connectmobile",
  },
  {
    id: "google_health",
    // Picking this connects through the Google Health API instead
    // (WearableConnectionCard), so these steps are only a fallback.
    label: "Fitbit or Pixel Watch (Google Health app)",
    platforms: ["android", "ios"],
    steps: {
      android: [
        "Open the Google Health app.",
        "Tap Connections, then Partner apps.",
        "Tap Sync your favorite health apps, then Set up, then Accept.",
        "Choose Allow all for fitness data, then Allow. (Already set up? Partner apps then shows Manage Health Connect instead.)",
      ],
      ios: [
        "Open the Google Health app.",
        "Tap your profile picture, then Partner apps, then Apple Health.",
        "Turn on Sync to Apple Health and allow all categories.",
      ],
    },
    // The Google Health app kept the Fitbit app's package when it was
    // renamed; Google Fit's is included for Pixel Watch owners on it.
    androidPackages: ["com.fitbit.FitbitMobile", "com.google.android.apps.fitness"],
    androidAppName: "Google Health",
    playStoreId: "com.fitbit.FitbitMobile",
  },
  {
    id: "samsung",
    label: "Samsung Galaxy Watch",
    platforms: ["android"],
    steps: {
      android: [
        "Open the Samsung Health app.",
        "Go to Settings, then Health Connect, and allow Samsung Health to share.",
        "Also in Settings, make sure Sync with Samsung Cloud is on.",
      ],
      ios: [],
    },
    androidPackages: ["com.sec.android.app.shealth"],
    androidAppName: "Samsung Health",
    playStoreId: "com.sec.android.app.shealth",
  },
  {
    id: "oura",
    label: "Oura Ring",
    platforms: ["android", "ios"],
    steps: {
      android: ["Open the Oura app.", "Go to Settings, then Data sharing, then Health Connect.", "Turn on the data you want to share."],
      ios: ["Open the Oura app.", "Go to Settings, then Data sharing, then Apple Health.", "Turn on Connect to Health."],
    },
    androidPackages: ["com.ouraring.oura"],
    androidAppName: "Oura",
    playStoreId: "com.ouraring.oura",
  },
  {
    id: "other",
    label: "Another watch or tracker",
    platforms: ["android", "ios"],
    steps: {
      android: [
        "Open your watch's own app.",
        `Look in its Settings for Health Connect (sometimes under Connected apps or Data sharing).`,
        "Turn on Steps, Sleep and Heart rate.",
      ],
      ios: [
        "Open your watch's own app.",
        `Look in its Settings for Apple Health (sometimes under Connected apps or Data sharing).`,
        "Turn on Steps, Sleep and Heart rate.",
      ],
    },
    androidPackages: [],
  },
  {
    id: "phone_only",
    label: "Nothing, just my phone",
    platforms: ["android", "ios"],
    steps: { ios: [], android: [] },
    androidPackages: [],
  },
];

export function brandsForPlatform(platform: HealthPlatform): WearableBrandOption[] {
  return WEARABLE_BRANDS.filter((b) => b.platforms.includes(platform));
}

export function storeName(platform: HealthPlatform): string {
  return STORE_NAME[platform];
}

export function brandById(id: string | null): WearableBrandOption | null {
  return WEARABLE_BRANDS.find((b) => b.id === id) ?? null;
}

/** True when any of the brand's apps wrote one of the recent step records. */
export function brandIsSharing(brand: WearableBrandOption, stepSourceIds: string[]): boolean {
  return brand.androidPackages.some((pkg) => stepSourceIds.includes(pkg));
}
