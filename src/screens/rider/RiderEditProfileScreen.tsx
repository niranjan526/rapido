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
  const { profile, updateProfile, updateProfilePhoto } = useRiderProfile();

  const [fullName, setFullName] = useState(profile.fullName);
  const [phone, setPhone] = useState(profile.phone);
  const [email, setEmail] = useState(profile.email);
  const [gender, setGender] = useState(profile.gender);
  const [dob, setDob] = useState(profile.dob);
  const [languagesSpoken, setLanguagesSpoken] = useState(profile.languagesSpoken);
  const [emergencyContact, setEmergencyContact] = useState(profile.emergencyContact);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  const handlePickPhoto = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.8,
      });
      if (!result.canceled && result.assets[0]?.uri) {
        updateProfilePhoto(result.assets[0].uri);
      }
    } catch {
      setError('Unable to open image library on this device.');
    }
  };

  const handleSave = () => {
    if (!fullName.trim() || !phone.trim() || !email.trim()) {
      setError('Name, phone number, and email are required.');
      return;
    }
    setError(null);
    updateProfile({
      fullName: fullName.trim(),
      phone: phone.trim(),
      email: email.trim(),
      gender: gender.trim() || 'Male',
      dob: dob.trim() || profile.dob,
      languagesSpoken: languagesSpoken.trim() || 'English',
      emergencyContact: emergencyContact.trim() || profile.emergencyContact,
    });
    setSavedNotice(true);
    setTimeout(() => {
      setSavedNotice(false);
      navigation.goBack();
    }, 350);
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
            <Text style={styles.photoTitle}>{profile.fullName}</Text>
            <Text style={styles.photoSub}>{`Captain ID • ${profile.captainId}`}</Text>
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
            label="Registered Mobile Number"
            value={phone}
            onChangeText={setPhone}
            placeholder="+91 98765 43210"
            leftIconName="call-outline"
            keyboardType="phone-pad"
          />
          <TextField
            label="Email Address"
            value={email}
            onChangeText={setEmail}
            placeholder="captain@ultrarapido.in"
            leftIconName="mail-outline"
            keyboardType="email-address"
            autoCapitalize="none"
          />
          <TextField
            label="Gender"
            value={gender}
            onChangeText={setGender}
            placeholder="Male / Female / Other"
            leftIconName="accessibility-outline"
          />
          <TextField
            label="Date of Birth"
            value={dob}
            onChangeText={setDob}
            placeholder="12 May, 1996"
            leftIconName="calendar-outline"
          />
          <TextField
            label="Languages Spoken"
            value={languagesSpoken}
            onChangeText={setLanguagesSpoken}
            placeholder="English, Telugu, Hindi"
            leftIconName="language-outline"
          />
          <TextField
            label="Emergency Contact"
            value={emergencyContact}
            onChangeText={setEmergencyContact}
            placeholder="+91 98480 11223"
            leftIconName="medkit-outline"
            keyboardType="phone-pad"
          />
        </View>

        {error ? <Text style={styles.errorText}>{error}</Text> : null}
        {savedNotice ? <Text style={styles.savedText}>Profile updated successfully.</Text> : null}

        <PrimaryButton label="Save Profile Changes" onPress={handleSave} />
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: SPACING.lg, paddingBottom: SPACING.xxl, gap: SPACING.md },
  photoCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: COLORS.white,
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    padding: SPACING.lg,
    ...SHADOWS.cardSoft,
  },
  avatarWrap: { width: 72, height: 72, borderRadius: 36, position: 'relative' },
  avatarImg: {
    width: '100%',
    height: '100%',
    borderRadius: 36,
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
  photoSub: { fontFamily: FONT_FAMILIES.poppinsRegular, fontSize: 12, color: COLORS.textMuted },
  changePhotoLink: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 12.5,
    color: COLORS.brandGoldText,
    marginTop: 4,
  },
  formCard: {
    backgroundColor: COLORS.white,
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    padding: SPACING.lg,
    gap: SPACING.md,
    ...SHADOWS.cardSoft,
  },
  errorText: { fontFamily: FONT_FAMILIES.poppinsMedium, fontSize: 12.5, color: COLORS.dangerRed },
  savedText: { fontFamily: FONT_FAMILIES.poppinsMedium, fontSize: 12.5, color: COLORS.successGreen },
});
