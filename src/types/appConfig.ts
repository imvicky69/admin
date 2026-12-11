export interface AppUpdateConfig {
  latestVersion: string;
  latestBuild: number;
  minimumBuild: number;
  title: string;
  changelog: string[];
  storeUrl: string;
}

export interface AppToggleMessageConfig {
  enabled: boolean;
  message: string;
}

export interface AppConfigDoc {
  schemaVersion: 1;
  appId: string;
  appName: string;
  packageName: string;
  storeUrl: string;
  update: AppUpdateConfig;
  maintenance: AppToggleMessageConfig;
  announcement: AppToggleMessageConfig;
  customConfig: Record<string, unknown>;
  updatedAt?: unknown;
  updatedBy?: string | null;
}

export const DEFAULT_APP_CONFIG_PRESETS: AppConfigDoc[] = [
  {
    schemaVersion: 1,
    appId: "xweetgames",
    appName: "Xweet Games",
    packageName: "in.xweet.games",
    storeUrl: "https://play.google.com/store/apps/details?id=in.xweet.games",
    update: {
      latestVersion: "1.2.0",
      latestBuild: 3,
      minimumBuild: 2,
      title: "Xweet Games",
      changelog: [
        "Overhauled Arrow Escape with dense portrait mazes, zoom & crisp arrows",
        "Minimal editorial Game Hub redesign",
        "Added tactile game audio effects and Play review polish",
      ],
      storeUrl: "https://play.google.com/store/apps/details?id=in.xweet.games",
    },
    maintenance: {
      enabled: false,
      message: "",
    },
    announcement: {
      enabled: false,
      message: "",
    },
    customConfig: {},
  },
  {
    schemaVersion: 1,
    appId: "wallpapers",
    appName: "Xweet Wallpapers",
    packageName: "in.xweet.wallpapers",
    storeUrl: "https://play.google.com/store/apps/details?id=in.xweet.wallpapers",
    update: {
      latestVersion: "1.2.0",
      latestBuild: 3,
      minimumBuild: 1,
      title: "Xweet Wallpapers",
      changelog: [
        "Apple-style pair & Clock Studio enhancements",
        "Performance and caching improvements",
      ],
      storeUrl: "https://play.google.com/store/apps/details?id=in.xweet.wallpapers",
    },
    maintenance: { enabled: false, message: "" },
    announcement: { enabled: false, message: "" },
    customConfig: {
      dailyNotificationEnabled: false,
      dailyNotificationTitle: "Today's Fresh Wallpaper Pick",
      dailyNotificationBody:
        "A new minimal drop is ready for your home & lock screen.",
      dailyNotificationRoute: "new_drops",
      dailyNotificationAutoPickNewest: true,
    },
  },
  {
    schemaVersion: 1,
    appId: "smileypdf",
    appName: "Smiley PDF",
    packageName: "in.xweet.smileypdf",
    storeUrl: "https://play.google.com/store/apps/details?id=in.xweet.smileypdf",
    update: {
      latestVersion: "1.0.0",
      latestBuild: 1,
      minimumBuild: 1,
      title: "Smiley PDF",
      changelog: ["Initial release"],
      storeUrl: "https://play.google.com/store/apps/details?id=in.xweet.smileypdf",
    },
    maintenance: { enabled: false, message: "" },
    announcement: { enabled: false, message: "" },
    customConfig: {},
  },
];
