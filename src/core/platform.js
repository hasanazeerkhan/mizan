import { Capacitor } from '@capacitor/core';

// True inside the Android APK, false in a browser preview.
export const isNative = () => Capacitor.isNativePlatform();

export const uid = () =>
  Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
