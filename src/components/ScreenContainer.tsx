import React from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  View,
  ViewStyle,
} from 'react-native';
import { Edge, SafeAreaView } from 'react-native-safe-area-context';

import { COLORS } from '@/constants/theme';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';

interface ScreenContainerProps {
  children: React.ReactNode;
  backgroundColor?: string;
  edges?: Edge[];
  scrollable?: boolean;
  keyboardAvoiding?: boolean;
  maxWidth?: number;
  contentContainerStyle?: ViewStyle;
  style?: ViewStyle;
}

/**
 * Responsive, Android- and web-safe screen wrapper supporting optional scrolling,
 * keyboard avoidance, and centered max-width framing on tablet/desktop viewports.
 */
export function ScreenContainer({
  children,
  backgroundColor = COLORS.white,
  edges = ['top', 'bottom'],
  scrollable = false,
  keyboardAvoiding = false,
  maxWidth,
  contentContainerStyle,
  style,
}: ScreenContainerProps) {
  const { isMobile, contentMaxWidth } = useResponsiveLayout();
  const resolvedMaxWidth = maxWidth ?? (isMobile ? undefined : contentMaxWidth);

  const framedStyle: ViewStyle | undefined = resolvedMaxWidth
    ? {
        width: '100%',
        maxWidth: resolvedMaxWidth,
        alignSelf: 'center',
      }
    : {
        width: '100%',
      };

  const inner = scrollable ? (
    <ScrollView
      style={styles.flex}
      contentContainerStyle={[styles.scrollContent, framedStyle, contentContainerStyle]}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
    >
      {children}
    </ScrollView>
  ) : (
    <View style={[styles.flex, framedStyle, contentContainerStyle]}>{children}</View>
  );

  const wrapped = keyboardAvoiding ? (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      {inner}
    </KeyboardAvoidingView>
  ) : (
    inner
  );

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor }, style]} edges={edges}>
      {wrapped}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    width: '100%',
    overflow: 'hidden',
  },
  flex: {
    flex: 1,
    width: '100%',
  },
  scrollContent: {
    flexGrow: 1,
  },
});
