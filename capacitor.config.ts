import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.tapetomy.player',
  appName: 'Tapetomy',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
};

export default config;
