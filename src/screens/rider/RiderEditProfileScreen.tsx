import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import {
  AppHeader,
  PrimaryButton,
  ScreenContainer,
  TextField,
  showMobileToast,
} from '@/components';
import { COLORS, FONT_FAMILIES, RADII, SPACING } from '@/constants/theme';
import { useRiderProfile } from '@/hooks/RiderProfileContext';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { SHADOWS } from '@/styles/shadows';
import type { RootStackParamList } from '@/types';

type Props = NativeStackScreenProps<RootStackParamList, 'RiderEditProfile'>;

const DEFAULT_AVATAR = require('../../../assets/images/captain-lalith.png');

export function RiderEditProfileScreen({ navigation }: Props) {
  const { horizontalPadding } = useResponsiveLayout();
  const {
    profile,
    isSyncing,
    backendError,
    updateProfile,
    updateProfilePhoto,
  } = useRiderProfile();

  const [fullName, setFullName] = useState(profile.fullName);
  const [email, setEmail] = useState(profile.email);
  const [languagesSpoken, setLanguagesSpoken] = useState(profile.languagesSpoken);
  const [emergencyContact, setEmergencyContact] = useState(profile.emergencyContact);
  const [bloodGroup, setBloodGroup] = useState(profile.bloodGroup);
  const [error, setError] = useState<string | null>(null);

  const handlePickPhoto = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.8,
      });
      if (!result.canceled && result.assets[0]?.uri) {
        const asset = result.assets[0];
        const uploadRes = await updateProfilePhoto(
          asset.uri,
          asset.fileName || 'rider-profile.jpg',
          asset.mimeType ?? undefined,
          (asset as { file?: Blob }).file ?? undefined
        );
        showMobileToast({
          title: uploadRes.ok ? 'Profile Photo Updated' : 'Photo Upload Failed',
          message: uploadRes.ok
            ? 'Your profile photo was uploaded to cloud storage.'
            : uploadRes.error ?? 'Unable to upload profile photo.',
          tone: uploadRes.ok ? 'success' : 'warning',
        });
      }
    } catch {
      setError('Unable to open image library on this device.');
    }
  };

  const handleSave = async () => {
    if (!fullName.trim() || !email.trim()) {
      setError('Full name and email address are required.');
      return;
    }
    setError(null);
    const res = await updateProfile({
      fullName: fullName.trim(),
      email: email.trim(),
      languagesSpoken: languagesSpoken.trim(),
      emergencyContact: emergencyContact.trim(),
      bloodGroup: bloodGroup.trim(),
    });
    if (!res.ok) {
      setError(res.error ?? 'Unable to save profile updates.');
      return;
    }
    showMobileToast({
      title: 'Profile Updated',
      message: 'Your Rider profile changes have been saved.',
      tone: 'success',
    });
    navigation.goBack();
  };

  return (
    <ScreenContainer
      scrollable
      keyboardAvoiding
      backgroundColor="#F7F7F5"
      edges={['top', 'bottom']}
    >
      <AppHeader
        title="Personal Info & Edit Profile"
        onBackPress={() => navigation.goBack()}
        backgroundColor={COLORS.white}
        showBottomBorder
      />

      <View style={[styles.content, { paddingHorizontal: horizontalPadding }]}>
        {backendError ? (
          <View style={styles.noticeCard}>
            <Ionicons name="information-circle" size={16} color={COLORS.brandGoldText} />
            <Text style={styles.noticeText}>
              {backendError} Phone number & Captain ID are read-only backend fields.
            </Text>
          </View>
        ) : null}

        <View style={styles.photoCard}>
          <Pressable onPress={() => void handlePickPhoto()} style={styles.avatarWrap}>
            <Image
              source={profile.avatarUri ? { uri: profile.avatarUri } : DEFAULT_AVATAR}
              style={styles.avatarImg}
              resizeMode="cover"
            />
            <View style={styles.camBadge}>
              <Ionicons name="camera" size={14} color={COLORS.textPrimary} />
            </View>
          </Pressable>
          <View style={styles.photoCopy}>
            <Text style={styles.photoTitle}>{profile.fullName || 'Rider Account'}</Text>
            <Text style={styles.photoSub}>
              {profile.captainId ? `Captain ID • ${profile.captainId}` : 'Captain ID pending'}
            </Text>
            <Pressable onPress={() => void handlePickPhoto()}>
              <Text style={styles.changePhotoLink}>Change Profile Photo</Text>
            </Pressable>
          </View>
        </View>

        <View style={styles.formCard}>
          <TextField
            label="Full Name"
            value={fullName}
            onChangeText={setFullName}
            placeholder="Enter full name"
            leftIconName="person-outline"
          />
          <TextField
            label="Registered Mobile (Read-Only)"
            value={profile.phone || 'Not synced'}
            editable={false}
            leftIconName="call-outline"
          />
          <TextField
            label="Email Address"
            value={email}
            onChangeText={setEmail}
            placeholder="Enter email address"
            leftIconName="mail-outline"
            keyboardType="email-address"
            autoCapitalize="none"
          />
          <TextField
            label="Languages Spoken"
            value={languagesSpoken}
            onChangeText={setLanguagesSpoken}
            placeholder="e.g. English, Hindi, Telugu"
            leftIconName="chatbubble-outline"
          />
          <TextField
            label="Emergency Contact"
            value={emergencyContact}
            onChangeText={setEmergencyContact}
            placeholder="Emergency contact number"
            leftIconName="shield-outline"
            keyboardType="phone-pad"
          />
          <TextField
            label="Blood Group"
            value={bloodGroup}
            onChangeText={setBloodGroup}
            placeholder="e.g. O+ve"
            leftIconName="medkit-outline"
          />
        </View>

        {error ? <Text style={styles.errorText}>{error}</Text> : null}

        <PrimaryButton
          label="Save Profile Changes"
          loading={isSyncing}
          onPress={() => void handleSave()}
        />
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: SPACING.lg, paddingBottom: SPACING.xxl, gap: SPACING.md },
  noticeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: COLORS.brandYellow,
    borderRadius: RADII.md,
    padding: SPACING.md,
  },
  noticeText: {
    flex: 1,
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 11.5,
    color: COLORS.textSecondary,
  },
  photoCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: COLORS.white,
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    padding: SPACING.md,
    ...SHADOWS.card,
  },
  avatarWrap: { width: 70, height: 70, position: 'relative' },
  avatarImg: {
    width: 70,
    height: 70,
    borderRadius: 35,
    borderWidth: 2,
    borderColor: COLORS.brandYellow,
  },
  camBadge: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: COLORS.brandYellow,
    borderWidth: 2,
    borderColor: COLORS.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoCopy: { flex: 1, gap: 2 },
  photoTitle: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 16, color: COLORS.textPrimary },
  photoSub: { fontFamily: FONT_FAMILIES.poppinsRegular, fontSize: 11.5, color: COLORS.textMuted },
  changePhotoLink: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 12.5,
    color: COLORS.brandGoldText,
    marginTop: 2,
  },
  formCard: {
    backgroundColor: COLORS.white,
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    padding: SPACING.md,
    gap: SPACING.md,
  },
  errorText: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 12.5,
    color: COLORS.dangerRed,
    textAlign: 'center',
  },
});
