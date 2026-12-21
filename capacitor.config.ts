import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.gateflow.society',
  appName: 'GateFlow',
  webDir: 'dist',
  server: {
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
