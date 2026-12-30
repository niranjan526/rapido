import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';

import { AppHeader, ListMenuRow, ScreenContainer, SectionCard } from '@/components';
import { SUPPORTED_LANGUAGES } from '@/constants/appCatalog';
import { COLORS, FONT_FAMILIES, RADII, SPACING } from '@/constants/theme';
import { useAppState } from '@/hooks/AppStateContext';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import type { RootStackParamList } from '@/types';

type Props = NativeStackScreenProps<RootStackParamList, 'MenuDrawer'>;

export function MenuDrawerScreen({ navigation }: Props) {
  const { horizontalPadding } = useResponsiveLayout();
  const { user, selectedLanguageCode } = useAppState();
  const selectedLanguageLabel =
    SUPPORTED_LANGUAGES.find((lang) => lang.code === selectedLanguageCode)
      ?.nativeName ?? 'English';

  return (
    <ScreenContainer scrollable backgroundColor={COLORS.canvasLight}>
      <AppHeader
        variant="back"
        title="Menu & Settings"
        onBackPress={() => navigation.goBack()}
      />

      <View style={[styles.content, { paddingHorizontal: horizontalPadding }]}>
        <SectionCard variant="cream" style={styles.userCard}>
          <View style={styles.avatarCircle}>
            <Image
              source={
                user.avatarUri
                  ? { uri: user.avatarUri }
                  : require('../../../assets/images/user-photo.png')
              }
              style={styles.avatarImage}
              resizeMode="cover"
            />
          </View>
          <View style={styles.userText}>
            <Text style={styles.userName}>{user.fullName}</Text>
            <Text style={styles.userSub}>{user.phone}</Text>
          </View>
        </SectionCard>

        <SectionCard padded={false}>
          <ListMenuRow
            title="My Trips"
            subtitle="Upcoming & past ride history"
            iconName="car-outline"
            onPress={() =>
              navigation.navigate('MainTabs', { screen: 'TripsTab' })
            }
          />
          <ListMenuRow
            title="Ultra Pass"
            subtitle="Active pass & savings"
            iconName="ticket-outline"
            onPress={() =>
              navigation.navigate('MainTabs', { screen: 'PassesTab' })
            }
          />
          <ListMenuRow
            title="Wallet & Payments"
            subtitle="Balance & recent transactions"
            iconName="wallet-outline"
            showDivider={false}
            onPress={() =>
              navigation.navigate('MainTabs', { screen: 'WalletTab' })
            }
          />
        </SectionCard>

        <SectionCard padded={false}>
          <ListMenuRow
            title="Notification Preferences"
            subtitle="Ride, pass & safety alerts"
            iconName="notifications-outline"
            onPress={() => navigation.navigate('NotificationSettings')}
          />
          <ListMenuRow
            title="App Language"
            subtitle={`Current: ${selectedLanguageLabel}`}
            iconName="language-outline"
            onPress={() => navigation.navigate('LanguageSettings')}
          />
          <ListMenuRow
            title="Safety Center"
            subtitle="Trusted contacts & ride check"
            iconName="shield-checkmark-outline"
            iconColor={COLORS.dangerRed}
            iconBgColor={COLORS.cancelledBg}
            showDivider={false}
            onPress={() => navigation.navigate('SafetyCenter')}
          />
        </SectionCard>

        <SectionCard padded={false}>
          <ListMenuRow
            title="Support Assistant"
            subtitle="Chat FAQ or report a trip issue"
            iconName="help-circle-outline"
            onPress={() => navigation.navigate('ChatbotSupport')}
          />
          <ListMenuRow
            title="About Ultra Rapido"
            subtitle="Version & platform overview"
            iconName="information-circle-outline"
            onPress={() => navigation.navigate('About')}
          />
          <ListMenuRow
            title="Terms & Conditions"
            subtitle="Rider policies & privacy"
            iconName="document-text-outline"
            showDivider={false}
            onPress={() => navigation.navigate('TermsAndConditions')}
          />
        </SectionCard>
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingTop: SPACING.md,
    paddingBottom: SPACING.xxl,
    gap: SPACING.lg,
  },
  userCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  avatarCircle: {
    width: 48,
    height: 48,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.creamIconBg,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarImage: {
    width: 48,
    height: 48,
  },
  userText: {
    flex: 1,
    gap: 2,
  },
  userName: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 16,
    color: COLORS.textInk,
  },
  userSub: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 13,
    color: COLORS.textSecondary,
  },
});
