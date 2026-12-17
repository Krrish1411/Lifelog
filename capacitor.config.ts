import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.lifelog.app",
  appName: "LifeLog",
  webDir: "dist",
  server: {
    androidScheme: "https",
  },
  android: {
    backgroundColor: "#080b09",
    allowMixedContent: false,
    webContentsDebuggingEnabled: false,
  },
  plugins: {
    CapacitorHttp: {
      enabled: true,
    },
    StatusBar: {
      style: "DARK",
      backgroundColor: "#080b09",
      overlaysWebView: true,
    },
    SystemBars: {
      insetsHandling: "css",
    },
    LocalNotifications: {
      smallIcon: "ic_stat_lifelog",
      iconColor: "#4fa3a5",
    },
  },
};

export default config;
