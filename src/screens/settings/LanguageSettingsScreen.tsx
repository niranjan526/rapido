import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { FigmaIcon, ScreenContainer } from '@/components';
import { SUPPORTED_LANGUAGES } from '@/constants/appCatalog';
import { COLORS, FONT_FAMILIES } from '@/constants/theme';
import { useAppState } from '@/hooks/AppStateContext';
import type { RootStackParamList } from '@/types';

type Props = NativeStackScreenProps<RootStackParamList, 'LanguageSettings'>;

/**
 * Languages selection screen matching Figma Prototype node `1752:711`.
 */
export function LanguageSettingsScreen({ navigation }: Props) {
  const { selectedLanguageCode, setSelectedLanguageCode } = useAppState();
  const [draftCode, setDraftCode] = useState(selectedLanguageCode);

  const handleDone = () => {
    setSelectedLanguageCode(draftCode);
    navigation.goBack();
  };

  return (
    <ScreenContainer backgroundColor={COLORS.white} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <Pressable
          onPress={() => navigation.goBack()}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Back"
          style={({ pressed }) => [styles.backBtn, pressed && styles.pressed]}>
          <FigmaIcon name="lang-back" width={16} height={16} />
        </Pressable>
        <Text style={styles.headerTitle}>Languages</Text>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}>
        <View style={styles.listCard}>
          {SUPPORTED_LANGUAGES.map((lang, index) => {
            const selected = draftCode === lang.code;
            return (
              <Pressable
                key={lang.code}
                onPress={() => setDraftCode(lang.code)}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                style={({ pressed }) => [
                  styles.langRow,
                  index < SUPPORTED_LANGUAGES.length - 1 && styles.langDivider,
                  pressed && styles.rowPressed,
                ]}>
                <Text style={styles.langName}>{lang.nativeName}</Text>
                <View
                  style={[
                    styles.radioCircle,
                    selected ? styles.radioActive : styles.radioInactive,
                  ]}>
                  {selected ? (
                    <FigmaIcon name="lang-check" width={11} height={8} />
                  ) : null}
                </View>
              </Pressable>
            );
          })}
        </View>
      </ScrollView>

      <Pressable
        onPress={handleDone}
        accessibilityRole="button"
        style={({ pressed }) => [styles.doneBar, pressed && styles.pressed]}>
        <Text style={styles.doneText}>Done</Text>
      </Pressable>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: {
    height: 56,
    backgroundColor: COLORS.white,
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 18,
  },
  backBtn: {
    width: 24,
    height: 32,
    justifyContent: 'center',
    alignItems: 'flex-start',
  },
  headerTitle: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 16,
    lineHeight: 24,
    color: '#000000',
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 2,
    paddingBottom: 80,
  },
  listCard: {
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 12,
    overflow: 'hidden',
  },
  langRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 16,
  },
  langDivider: {
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  langName: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 16,
    lineHeight: 24,
    color: '#000000',
  },
  radioCircle: {
    width: 24,
    height: 24,
    borderRadius: 9999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioActive: {
    backgroundColor: COLORS.brandYellow,
    borderWidth: 2,
    borderColor: COLORS.brandYellow,
  },
  radioInactive: {
    borderWidth: 2,
    borderColor: '#E5E7EB',
    backgroundColor: COLORS.white,
  },
  doneBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 56,
    backgroundColor: COLORS.white,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 6,
  },
  doneText: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 16,
    lineHeight: 24,
    color: '#000000',
  },
  rowPressed: {
    backgroundColor: '#FAFAFA',
  },
  pressed: {
    opacity: 0.85,
  },
});
