import React, { useRef } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { COLORS, FONT_FAMILIES, RADII, SPACING } from '@/constants/theme';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';

interface OtpInputProps {
  value: string;
  onChangeText: (code: string) => void;
  length?: number;
  error?: string | null;
}

/**
 * Multi-digit OTP input with a hidden native TextInput for clean Android keyboard and paste support.
 */
export function OtpInput({
  value,
  onChangeText,
  length = 6,
  error,
}: OtpInputProps) {
  const inputRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const { isVeryCompact } = useResponsiveLayout();
  const digits = value.replace(/\D/g, '').slice(0, length);

  return (
    <View style={styles.wrapper}>
      <Pressable
        onPress={() => inputRef.current?.focus()}
        style={styles.row}
        accessibilityLabel="Enter verification code"
      >
        {Array.from({ length }).map((_, index) => {
          const char = digits[index] ?? '';
          const isCurrent = index === Math.min(digits.length, length - 1);
          return (
            <View
              key={index}
              style={[
                styles.box,
                isVeryCompact && styles.boxCompact,
                char ? styles.boxFilled : null,
                isCurrent ? styles.boxActive : null,
                Boolean(error) && styles.boxError,
              ]}
            >
              <Text style={styles.digit}>{char}</Text>
            </View>
          );
        })}
      </Pressable>
      <TextInput
        ref={inputRef}
        value={digits}
        onChangeText={(text) => onChangeText(text.replace(/\D/g, '').slice(0, length))}
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        maxLength={length}
        style={styles.hiddenInput}
      />
      {error ? <Text style={styles.errorText}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    width: '100%',
    alignItems: 'center',
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    width: '100%',
    gap: SPACING.sm,
  },
  box: {
    flex: 1,
    height: 54,
    maxWidth: 58,
    borderRadius: RADII.md,
    borderWidth: 1.5,
    borderColor: COLORS.borderLight,
    backgroundColor: COLORS.canvasLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boxCompact: {
    height: 46,
    maxWidth: 46,
  },
  boxFilled: {
    backgroundColor: COLORS.white,
    borderColor: COLORS.textPrimary,
  },
  boxActive: {
    borderColor: COLORS.brandYellow,
  },
  boxError: {
    borderColor: COLORS.dangerRed,
  },
  digit: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 20,
    color: COLORS.textPrimary,
  },
  hiddenInput: {
    position: 'absolute',
    opacity: 0,
    width: 1,
    height: 1,
  },
  errorText: {
    marginTop: SPACING.sm,
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 12,
    color: COLORS.dangerRed,
    alignSelf: 'flex-start',
  },
});
