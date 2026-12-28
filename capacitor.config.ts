import type { CapacitorConfig } from '@capacitor/cli';
import { APP_NAME } from './src/config/app';

const config: CapacitorConfig = {
  appId: 'com.yundroid.lasttoken',
  appName: APP_NAME,
  webDir: 'dist',
  plugins: {
    // Full screen game. The page itself uses viewport-fit=cover and respects the notch.
    SystemBars: { hidden: true, initialViewportFitValueHint: 'cover' },
  },
};

export default config;
