import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.gateflow.society',
  appName: 'GateFlow',
  webDir: 'dist',
  server: {
    // Live Hosted Mode: Android APK automatically loads latest updates from Cloudflare Pages!
    // Users install the APK ONCE — every future push updates Android + iPhone + Admin instantly.
    url: 'https://dheeraj-savera-gate.pages.dev',
    cleartext: false,
    androidScheme: 'https'
  },
  plugins: {
    PushNotifications: {
      presentationOptions: ['badge', 'sound', 'alert']
    },
    StatusBar: {
      style: 'DARK',
      backgroundColor: '#0F766E'
    },
    SplashScreen: {
      launchShowDuration: 1500,
      backgroundColor: '#0F766E',
      showSpinner: false
    }
  }
};

export default config;
