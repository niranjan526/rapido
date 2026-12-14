import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AppHeader, BottomSheetModal, ScreenContainer } from '@/components';
import { COLORS, FONT_FAMILIES, RADII, SPACING } from '@/constants/theme';
import { useRiderProfile } from '@/hooks/RiderProfileContext';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { SHADOWS } from '@/styles/shadows';
import type { RootStackParamList } from '@/types';

type Props = NativeStackScreenProps<RootStackParamList, 'RiderLanguageSettings'>;

const LANGUAGES = [
  'English',
  'हिन्दी (Hindi)',
  'తెలుగు (Telugu)',
  'தமிழ் (Tamil)',
  'ಕನ್ನಡ (Kannada)',
];

export function RiderLanguageSettingsScreen({ navigation }: Props) {
  const { horizontalPadding } = useResponsiveLayout();
  const {
    appLanguage,
    setAppLanguage,
    notificationLanguage,
    setNotificationLanguage,
  } = useRiderProfile();
  const [target, setTarget] = useState<'app' | 'notif' | null>(null);

  const currentValue = target === 'app' ? appLanguage : notificationLanguage;

  const handleSelect = (lang: string) => {
    if (target === 'app') setAppLanguage(lang);
    if (target === 'notif') setNotificationLanguage(lang);
    setTarget(null);
  };

  return (
    <ScreenContainer scrollable backgroundColor="#F7F7F5" edges={['top', 'bottom']}>
      <AppHeader
        title="Language Settings"
        onBackPress={() => navigation.goBack()}
        backgroundColor={COLORS.white}
        showBottomBorder
      />

      <View style={[styles.content, { paddingHorizontal: horizontalPadding }]}>
        <Pressable onPress={() => setTarget('app')} style={styles.card}>
          <View style={styles.iconBox}>
            <Ionicons name="phone-portrait-outline" size={20} color={COLORS.textPrimary} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.cardTitle}>App Language</Text>
            <Text style={styles.cardSub}>{`Current: ${appLanguage}`}</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={COLORS.textMuted} />
        </Pressable>

        <Pressable onPress={() => setTarget('notif')} style={styles.card}>
          <View style={styles.iconBox}>
            <Ionicons name="notifications-outline" size={20} color={COLORS.textPrimary} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.cardTitle}>Notification & Voice Alert Language</Text>
            <Text style={styles.cardSub}>{`Current: ${notificationLanguage}`}</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={COLORS.textMuted} />
        </Pressable>
      </View>

      <BottomSheetModal
        visible={Boolean(target)}
        onClose={() => setTarget(null)}
        title={target === 'app' ? 'Select App Language' : 'Select Notification Language'}
      >
        <View style={styles.langList}>
          {LANGUAGES.map((lang) => {
            const selected = lang === currentValue;
            return (
              <Pressable
                key={lang}
                onPress={() => handleSelect(lang)}
                style={[styles.langRow, selected && styles.langRowActive]}
              >
                <Text style={[styles.langText, selected && styles.langTextActive]}>{lang}</Text>
                {selected ? (
                  <Ionicons name="checkmark-circle" size={20} color={COLORS.successGreen} />
                ) : null}
              </Pressable>
            );
          })}
        </View>
      </BottomSheetModal>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: SPACING.lg, gap: SPACING.md },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: COLORS.white,
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    padding: SPACING.lg,
    ...SHADOWS.cardSoft,
  },
  iconBox: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: COLORS.creamTag,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 14, color: COLORS.textPrimary },
  cardSub: { fontFamily: FONT_FAMILIES.poppinsRegular, fontSize: 12, color: COLORS.textMuted, marginTop: 2 },
  langList: { gap: SPACING.sm },
  langRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: SPACING.md,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
  },
  langRowActive: { backgroundColor: COLORS.creamTag, borderColor: COLORS.brandYellow },
  langText: { fontFamily: FONT_FAMILIES.poppinsMedium, fontSize: 14, color: COLORS.textPrimary },
  langTextActive: { fontFamily: FONT_FAMILIES.poppinsBold },
});
