import React from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { COLORS, FONT_FAMILIES, RADII, SPACING } from '@/constants/theme';
import { SHADOWS } from '@/styles/shadows';
import { MobileFrameModal } from './MobileFramePortal';

interface BottomSheetModalProps {
  visible: boolean;
  onClose: () => void;
  title?: string;
  children: React.ReactNode;
  contentStyle?: ViewStyle;
}

/**
 * Mobile-frame-constrained modal bottom sheet with rounded 24px top corners and drag handle.
 */
export function BottomSheetModal({
  visible,
  onClose,
  title,
  children,
  contentStyle,
}: BottomSheetModalProps) {
  const insets = useSafeAreaInsets();

  return (
    <MobileFrameModal
      visible={visible}
      transparent
      animationType="slide"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View
          style={[
            styles.sheet,
            { paddingBottom: Math.max(insets.bottom, SPACING.xl) },
            contentStyle,
          ]}
        >
          <View style={styles.handleWrap}>
            <View style={styles.handle} />
          </View>
          {title ? <Text style={styles.title}>{title}</Text> : null}
          {children}
        </View>
      </View>
    </MobileFrameModal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    width: '100%',
    height: '100%',
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  sheet: {
    width: '100%',
    maxHeight: '88%',
    backgroundColor: COLORS.white,
    borderTopLeftRadius: RADII.sheet,
    borderTopRightRadius: RADII.sheet,
    paddingHorizontal: SPACING.xl,
    paddingTop: SPACING.md,
    ...SHADOWS.sheet,
  },
  handleWrap: {
    alignItems: 'center',
    paddingBottom: SPACING.md,
  },
  handle: {
    width: 48,
    height: 6,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.borderInput,
  },
  title: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 18,
    lineHeight: 24,
    color: COLORS.textPrimary,
    marginBottom: SPACING.md,
  },
});
