import { Ionicons } from '@expo/vector-icons';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import type { CompositeScreenProps } from '@react-navigation/native';
import type {
  NativeStackNavigationProp,
  NativeStackScreenProps,
} from '@react-navigation/native-stack';
import React, { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import {
  type AnyFigmaIconName,
  BottomSheetModal,
  FigmaIcon,
  PrimaryButton,
  ScreenContainer,
} from '@/components';
import { SUPPORTED_LANGUAGES } from '@/constants/appCatalog';
import { COLORS, FONT_FAMILIES, SPACING } from '@/constants/theme';
import { useAppState } from '@/hooks/AppStateContext';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import type { MainTabParamList, RootStackParamList } from '@/types';

type Props = CompositeScreenProps<
  BottomTabScreenProps<MainTabParamList, 'ProfileTab'>,
  NativeStackScreenProps<RootStackParamList>
>;

interface MenuItemRowProps {
  title: string;
  svgIcon?: AnyFigmaIconName;
  svgWidth?: number;
  svgHeight?: number;
  pngIcon?: 'about' | 'terms';
  onPress: () => void;
  rightText?: string;
  isDanger?: boolean;
  showDivider?: boolean;
}

const ABOUT_ICON_PNG = require('../../../assets/figma-icons/prof-about.png');
const TERMS_ICON_PNG = require('../../../assets/figma-icons/prof-terms.png');

function ProfileMenuGroupRow({
  title,
  svgIcon,
  svgWidth = 18,
  svgHeight = 18,
  pngIcon,
  onPress,
  rightText,
  isDanger = false,
  showDivider = true,
}: MenuItemRowProps) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.menuRow,
        showDivider && styles.menuRowDivider,
        pressed && styles.pressed,
      ]}
    >
      <View style={styles.menuLeft}>
        {pngIcon === 'about' ? (
          <View style={styles.aboutPngWrap}>
            <Image source={ABOUT_ICON_PNG} style={styles.rowPngImg} resizeMode="cover" />
          </View>
        ) : pngIcon === 'terms' ? (
          <Image source={TERMS_ICON_PNG} style={styles.rowPngImg} resizeMode="cover" />
        ) : svgIcon ? (
          <View style={styles.rowIconWrap}>
            <FigmaIcon name={svgIcon} width={svgWidth} height={svgHeight} />
          </View>
        ) : null}
        <Text style={[styles.menuTitle, isDanger && styles.menuTitleDanger]}>
          {title}
        </Text>
      </View>

      {rightText ? (
        <Text style={styles.rightValueText}>{rightText}</Text>
      ) : !isDanger ? (
        <Ionicons name="chevron-forward" size={16} color="#5F5E5E" />
      ) : null}
    </Pressable>
  );
}

/**
 * Customer Profile hub pixel-aligned with Figma Prototype (`1409-235`).
 */
export function ProfileScreen({ navigation }: Props) {
  const { horizontalPadding } = useResponsiveLayout();
  const { user, activePasses, selectedLanguageCode } = useAppState();
  const [signOutModalVisible, setSignOutModalVisible] = useState(false);

  const activePass = activePasses[0];
  const selectedLanguageLabel =
    SUPPORTED_LANGUAGES.find((lang) => lang.code === selectedLanguageCode)
      ?.nativeName ?? 'English';

  const confirmSignOut = () => {
    setSignOutModalVisible(false);
    navigation
      .getParent<NativeStackNavigationProp<RootStackParamList>>()
      ?.reset({
        index: 0,
        routes: [{ name: 'Auth' }],
      });
  };

  return (
    <ScreenContainer scrollable backgroundColor="#F9F9F9" edges={['top']}>
      {/* Cream Header matching Figma 1409-235 */}
      <View style={[styles.topHeader, { paddingHorizontal: horizontalPadding }]}>
        <View style={styles.brandLeft}>
          <View style={styles.headerAvatarCircle}>
            <Image
              source={require('../../../assets/images/profile-avatar.png')}
              style={styles.headerAvatarImg}
              resizeMode="cover"
            />
          </View>
          <Text style={styles.brandText}>ULTRA RAPIDO</Text>
        </View>

        <View style={styles.headerActions}>
          <Pressable
            onPress={() => navigation.navigate('Notifications')}
            hitSlop={8}
            accessibilityLabel="Notifications"
            style={({ pressed }) => [styles.iconBtn, pressed && styles.pressed]}
          >
            <FigmaIcon name="prof-bell" width={16} height={20} />
          </Pressable>
        </View>
      </View>

      <View style={[styles.content, { paddingHorizontal: horizontalPadding }]}>
        {/* User Profile Card matching Figma */}
        <View style={styles.userCard}>
          <View style={styles.avatarRing}>
            <Image
              source={require('../../../assets/images/user-photo.png')}
              style={styles.avatarRingImg}
              resizeMode="cover"
            />
          </View>

          <View style={styles.userTextCol}>
            <Text style={styles.userName}>{user.fullName}</Text>
            <Text style={styles.userPhone}>{user.phone}</Text>
          </View>

          <Pressable
            onPress={() => navigation.navigate('EditProfile')}
            hitSlop={8}
            style={({ pressed }) => [styles.editBtnCol, pressed && styles.pressed]}
          >
            <FigmaIcon name="prof-edit" width={15} height={15} />
            <Text style={styles.editText}>Edit</Text>
          </Pressable>
        </View>

        {/* Your Ultra Pass Summary Card */}
        <View style={styles.passSummaryCard}>
          <View style={styles.passHeaderRow}>
            <Text style={styles.passHeading}>Your Ultra Pass</Text>
            <View style={styles.activePill}>
              <View style={styles.activeDot} />
              <Text style={styles.activeText}>Active</Text>
            </View>
          </View>

          <Text style={styles.passTierTitle}>
            {activePass
              ? `${activePass.tier.charAt(0).toUpperCase() + activePass.tier.slice(1)} Pass`
              : 'Monthly Pass'}
          </Text>

          <View style={styles.passMetaRow}>
            <Text style={styles.passMetaLeft}>
              {activePass ? `Valid till ${activePass.validUntilIso}` : 'Renews on 21 Sep 2026'}
            </Text>
            <Text style={styles.passMetaRight}>
              {activePass ? `${activePass.ridesRemaining} rides remaining` : '23 days remaining'}
            </Text>
          </View>

          <View style={styles.cardDivider} />

          <Pressable
            onPress={() => navigation.navigate('PassUsage')}
            hitSlop={6}
            style={({ pressed }) => [styles.viewDetailsRow, pressed && styles.pressed]}
          >
            <Text style={styles.viewDetailsText}>View Pass Details</Text>
            <Ionicons name="arrow-forward" size={14} color="#755B00" />
          </Pressable>
        </View>

        {/* PASS ACTIVITY */}
        <View style={styles.sectionBlock}>
          <Text style={styles.sectionCapLabel}>PASS ACTIVITY</Text>
          <View style={styles.groupCard}>
            <ProfileMenuGroupRow
              title="Pass usage"
              svgIcon="prof-pass-usage"
              svgWidth={18}
              svgHeight={18}
              onPress={() => navigation.navigate('PassUsage')}
            />
            <ProfileMenuGroupRow
              title="Benefits used"
              svgIcon="prof-saved"
              svgWidth={20}
              svgHeight={19}
              showDivider={false}
              onPress={() => navigation.navigate('PassBenefitsUsed')}
            />
          </View>
        </View>

        {/* YOUR ACCOUNT */}
        <View style={styles.sectionBlock}>
          <Text style={styles.sectionCapLabel}>YOUR ACCOUNT</Text>
          <View style={styles.groupCard}>
            <ProfileMenuGroupRow
              title="Saved Places"
              svgIcon="prof-history"
              svgWidth={16}
              svgHeight={20}
              onPress={() => navigation.navigate('SavedPlaces')}
            />
            <ProfileMenuGroupRow
              title="Ride History"
              svgIcon="prof-safety"
              svgWidth={18}
              svgHeight={18}
              showDivider={false}
              onPress={() => navigation.navigate('MainTabs', { screen: 'TripsTab' })}
            />
          </View>
        </View>

        {/* SAFETY & SUPPORT */}
        <View style={styles.sectionBlock}>
          <Text style={styles.sectionCapLabel}>SAFETY & SUPPORT</Text>
          <View style={styles.groupCard}>
            <ProfileMenuGroupRow
              title="Safety Center"
              svgIcon="prof-sos"
              svgWidth={16}
              svgHeight={20}
              onPress={() => navigation.navigate('SafetyCenter')}
            />
            <ProfileMenuGroupRow
              title="Emergency / SOS"
              svgIcon="prof-notif"
              svgWidth={22}
              svgHeight={10}
              onPress={() =>
                navigation.navigate('EmergencyAlert', { mode: 'standard' })
              }
            />
            <ProfileMenuGroupRow
              title="Help & Support Bot"
              svgIcon="safety-support"
              svgWidth={18}
              svgHeight={16}
              showDivider={false}
              onPress={() => navigation.navigate('ChatbotSupport')}
            />
          </View>
        </View>

        {/* SETTINGS */}
        <View style={styles.sectionBlock}>
          <Text style={styles.sectionCapLabel}>SETTINGS</Text>
          <View style={styles.groupCard}>
            <ProfileMenuGroupRow
              title="About"
              pngIcon="about"
              onPress={() => navigation.navigate('About')}
            />
            <ProfileMenuGroupRow
              title="Notifications"
              svgIcon="prof-lang"
              svgWidth={20}
              svgHeight={20}
              onPress={() => navigation.navigate('NotificationSettings')}
            />
            <ProfileMenuGroupRow
              title="Terms and Conditions"
              pngIcon="terms"
              onPress={() => navigation.navigate('TermsAndConditions')}
            />
            <ProfileMenuGroupRow
              title="Language"
              svgIcon="prof-logout"
              svgWidth={20}
              svgHeight={20}
              rightText={selectedLanguageLabel}
              onPress={() => navigation.navigate('LanguageSettings')}
            />
            <ProfileMenuGroupRow
              title="Logout"
              svgIcon="prof-exit"
              svgWidth={18}
              svgHeight={18}
              isDanger
              showDivider={false}
              onPress={() => setSignOutModalVisible(true)}
            />
          </View>
        </View>
      </View>

      <BottomSheetModal
        visible={signOutModalVisible}
        onClose={() => setSignOutModalVisible(false)}
        title="Logout"
      >
        <View style={styles.modalBody}>
          <Text style={styles.modalText}>
            Return to the Ultra Rapido welcome screen? Local session edits reset when signing out.
          </Text>
          <PrimaryButton
            label="Confirm Logout"
            variant="danger"
            onPress={confirmSignOut}
          />
          <PrimaryButton
            label="Stay Signed In"
            variant="secondary"
            onPress={() => setSignOutModalVisible(false)}
          />
        </View>
      </BottomSheetModal>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  topHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFF8F1',
    paddingVertical: 12,
  },
  brandLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  headerAvatarCircle: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#C2592B',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerAvatarImg: {
    width: 30,
    height: 30,
  },
  brandText: {
    fontFamily: FONT_FAMILIES.plusJakartaBold,
    fontSize: 24,
    lineHeight: 32,
    color: '#1F1B11',
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  iconBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.8 },
  content: {
    paddingTop: 14,
    paddingBottom: SPACING.xxl,
    gap: 16,
  },
  userCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#EEEEEE',
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  avatarRing: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#EEEEEE',
    borderWidth: 2,
    borderColor: COLORS.brandYellow,
    padding: 2,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarRingImg: {
    width: '100%',
    height: '100%',
    borderRadius: 30,
  },
  userTextCol: {
    flex: 1,
    gap: 2,
  },
  userName: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 24,
    lineHeight: 32,
    color: '#1A1C1C',
  },
  userPhone: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 16,
    lineHeight: 24,
    color: '#4E4633',
  },
  editBtnCol: {
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: 6,
  },
  editText: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 11,
    color: '#4E4633',
  },
  passSummaryCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#EEEEEE',
    padding: 16,
    gap: 6,
  },
  passHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  passHeading: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 17,
    color: '#1A1C1C',
  },
  activePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#F3F4F6',
    borderRadius: 9999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  activeDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#16A34A',
  },
  activeText: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 11,
    color: '#1A1C1C',
  },
  passTierTitle: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 15.5,
    color: '#1A1C1C',
    marginTop: 2,
  },
  passMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 2,
  },
  passMetaLeft: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 12,
    color: '#5F5E5E',
  },
  passMetaRight: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 12,
    color: '#755B00',
  },
  cardDivider: {
    height: 1,
    backgroundColor: '#F3F4F6',
    marginVertical: 6,
  },
  viewDetailsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  viewDetailsText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 13,
    color: '#755B00',
  },
  sectionBlock: {
    gap: 12,
  },
  sectionCapLabel: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 13,
    lineHeight: 18,
    letterSpacing: 0.65,
    color: '#4E4633',
    paddingLeft: 12,
  },
  groupCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    overflow: 'hidden',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.03,
    shadowRadius: 12,
    elevation: 1,
  },
  menuRow: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 16,
    paddingVertical: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  menuRowDivider: {
    borderBottomWidth: 1,
    borderBottomColor: '#EEEEEE',
  },
  menuLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  rowIconWrap: {
    width: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  aboutPngWrap: {
    width: 20,
    height: 20,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#D0C6AB',
    overflow: 'hidden',
  },
  rowPngImg: {
    width: 20,
    height: 20,
  },
  menuTitle: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 16,
    lineHeight: 24,
    color: '#1A1C1C',
  },
  menuTitleDanger: {
    color: '#BA1A1A',
    fontFamily: FONT_FAMILIES.poppinsRegular,
  },
  rightValueText: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 13,
    color: '#6B7280',
  },
  modalBody: {
    gap: SPACING.md,
  },
  modalText: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 14,
    lineHeight: 20,
    color: COLORS.textSecondary,
  },
});
