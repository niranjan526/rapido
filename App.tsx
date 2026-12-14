import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { MobileFramePortalProvider } from '@/components';
import { useAppFonts } from '@/hooks/useAppFonts';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { RootNavigator } from '@/navigation/RootNavigator';

void SplashScreen.preventAutoHideAsync();

function MobileFrameShell({ children }: { children: React.ReactNode }) {
  const { width, height, showMobileFrame } = useResponsiveLayout();

  return (
    <View style={[styles.viewport, showMobileFrame && styles.viewportFramed]}>
      <View
        style={[
          styles.frameBase,
          showMobileFrame
            ? [styles.mobileFrameCard, { width, height }]
            : styles.frameFull,
        ]}
      >
        {children}
      </View>
    </View>
  );
}

export default function App() {
  const { fontsLoaded, fontError } = useAppFonts();

  useEffect(() => {
    if (fontsLoaded || fontError) {
      void SplashScreen.hideAsync();
    }
  }, [fontsLoaded, fontError]);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') {
      return;
    }
    const html = document.documentElement;
    const body = document.body;
    html.style.width = '100%';
    html.style.height = '100%';
    html.style.overflowX = 'hidden';
    body.style.margin = '0';
    body.style.padding = '0';
    body.style.width = '100%';
    body.style.height = '100%';
    body.style.minHeight = '100%';
    body.style.overflowX = 'hidden';
    const rootEl = document.getElementById('root');
    if (rootEl) {
      rootEl.style.width = '100%';
      rootEl.style.minHeight = '100%';
    }
  }, []);

  if (!fontsLoaded && !fontError) {
    return null;
  }

  return (
    <MobileFrameShell>
      <SafeAreaProvider style={styles.safeProvider}>
        <MobileFramePortalProvider>
          <StatusBar style="dark" />
          <RootNavigator />
        </MobileFramePortalProvider>
      </SafeAreaProvider>
    </MobileFrameShell>
  );
}

const styles = StyleSheet.create({
  viewport: {
    flex: 1,
    width: '100%',
    height: '100%',
    backgroundColor: '#000000',
    overflow: 'hidden',
  },
  viewportFramed: {
    backgroundColor: '#0A0A0D',
    alignItems: 'center',
    justifyContent: 'center',
  },
  frameBase: {
    backgroundColor: '#FFFFFF',
    overflow: 'hidden',
    position: 'relative',
  },
  frameFull: {
    flex: 1,
    width: '100%',
    height: '100%',
  },
  mobileFrameCard: {
    flexGrow: 0,
    flexShrink: 0,
    borderRadius: 28,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
  },
  safeProvider: {
    flex: 1,
    width: '100%',
    height: '100%',
  },
});
