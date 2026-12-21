import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  View,
  ViewStyle,
} from 'react-native';

import { COLORS, FONT_FAMILIES, RADII, SPACING } from '@/constants/theme';

interface TextFieldProps extends Omit<TextInputProps, 'style'> {
  label?: string;
  error?: string | null;
  leftIconName?: keyof typeof Ionicons.glyphMap;
  isPassword?: boolean;
  compact?: boolean;
  containerStyle?: ViewStyle;
}

/**
 * Form input matching the Figma auth and profile fields with inline validation feedback.
 */
export function TextField({
  label,
  error,
  leftIconName,
  isPassword = false,
  compact = false,
  containerStyle,
  ...inputProps
}: TextFieldProps) {
  const [hidden, setHidden] = useState(isPassword);
  const [focused, setFocused] = useState(false);

  return (
    <View style={[styles.wrapper, containerStyle]}>
      {label ? (
        <Text style={[styles.label, compact && styles.labelCompact]}>{label}</Text>
      ) : null}
      <View
        style={[
          styles.inputBox,
          compact && styles.inputBoxCompact,
          focused && styles.inputFocused,
          Boolean(error) && styles.inputError,
        ]}
      >
        {leftIconName ? (
          <Ionicons
            name={leftIconName}
            size={compact ? 16 : 18}
            color={focused ? COLORS.brandGoldText : COLORS.textPlaceholder}
            style={[styles.leftIcon, compact && styles.leftIconCompact]}
          />
        ) : null}
        <TextInput
          {...inputProps}
          secureTextEntry={hidden}
          placeholderTextColor={COLORS.textPlaceholder}
          onFocus={(e) => {
            setFocused(true);
            inputProps.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            inputProps.onBlur?.(e);
          }}
          style={[styles.input, compact && styles.inputCompact]}
        />
        {isPassword ? (
          <Pressable
            onPress={() => setHidden((prev) => !prev)}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={hidden ? 'Show password' : 'Hide password'}
            style={styles.eyeButton}
          >
            <Ionicons
              name={hidden ? 'eye-off-outline' : 'eye-outline'}
              size={compact ? 18 : 20}
              color={COLORS.textMuted}
            />
          </Pressable>
        ) : null}
      </View>
      {error ? (
        <Text style={[styles.errorText, compact && styles.errorTextCompact]}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    width: '100%',
  },
  label: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 13,
    lineHeight: 18,
    color: COLORS.textSecondary,
    marginBottom: 6,
  },
  labelCompact: {
    fontSize: 11.5,
    lineHeight: 15,
    marginBottom: 3,
  },
  inputBox: {
    minHeight: 54,
    backgroundColor: COLORS.canvasLight,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    borderRadius: RADII.md,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACING.lg,
  },
  inputBoxCompact: {
    minHeight: 42,
    borderRadius: 11,
    paddingHorizontal: SPACING.md,
  },
  inputFocused: {
    borderColor: COLORS.brandYellow,
    backgroundColor: COLORS.white,
  },
  inputError: {
    borderColor: COLORS.dangerRed,
  },
  leftIcon: {
    marginRight: SPACING.md,
  },
  leftIconCompact: {
    marginRight: SPACING.sm,
  },
  input: {
    flex: 1,
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 15,
    color: COLORS.textPrimary,
    paddingVertical: SPACING.md,
  },
  inputCompact: {
    fontSize: 13.5,
    paddingVertical: 7,
  },
  eyeButton: {
    marginLeft: SPACING.sm,
    padding: SPACING.xs,
  },
  errorText: {
    marginTop: 4,
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 12,
    lineHeight: 16,
    color: COLORS.dangerRed,
  },
  errorTextCompact: {
    marginTop: 2,
    fontSize: 10.5,
    lineHeight: 13,
  },
});
