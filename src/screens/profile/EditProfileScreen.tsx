import * as ImagePicker from 'expo-image-picker';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import {
  FigmaIcon,
  ScreenContainer,
  showMobileAlert,
  showMobileToast,
} from '@/components';
import { SUPPORTED_LANGUAGES } from '@/constants/appCatalog';
import { COLORS, FONT_FAMILIES } from '@/constants/theme';
import { useAppState } from '@/hooks/AppStateContext';
import type { RootStackParamList } from '@/types';
import { validateEmail, validateFullName } from '@/utils/validation';

type Props = NativeStackScreenProps<RootStackParamList, 'EditProfile'>;

const PROFILE_PHOTO = require('../../../assets/images/edit-profile-avatar.png');
const GENDERS = ['Male', 'Female', 'Other'] as const;
const MAX_AVATAR_BYTES = 10 * 1024 * 1024;

/**
 * Edit Profile screen matching Figma Prototype node `1475:448`.
 */
export function EditProfileScreen({ navigation }: Props) {
  const {
    user,
    updateUserProfile,
    updateCustomerProfilePhoto,
    selectedLanguageCode,
  } = useAppState();

  const [fullName, setFullName] = useState(user.fullName);
  const [email, setEmail] = useState(user.email);
  const [dob, setDob] = useState('15 Aug 2000');
  const [genderIndex, setGenderIndex] = useState(0);
  const [emergencyContact, setEmergencyContact] = useState(
    user.emergencyContactPhone || '+91 91234 56789'
  );
  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [errors, setErrors] = useState<{
    fullName?: string | null;
    email?: string | null;
  }>({});

  const languageLabel =
    SUPPORTED_LANGUAGES.find((lang) => lang.code === selectedLanguageCode)
      ?.nativeName ?? 'English';

  const handlePickPhoto = async () => {
    if (uploadingPhoto) return;
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.85,
      });
      if (result.canceled || !result.assets[0]?.uri) {
        return;
      }
      const asset = result.assets[0];
      if (asset.fileSize && asset.fileSize > MAX_AVATAR_BYTES) {
        showMobileAlert('Profile Photo', 'Profile photo must be 10 MB or smaller.');
        return;
      }
      setUploadingPhoto(true);
      const res = await updateCustomerProfilePhoto({
        uri: asset.uri,
        name: asset.fileName || 'customer-avatar.jpg',
        mimeType: asset.mimeType,
        webFile: (asset as { file?: Blob }).file ?? null,
      });
      showMobileToast({
        title: res.ok ? 'Profile Photo Updated' : 'Photo Upload Failed',
        message: res.ok
          ? 'Your new profile photo has been saved.'
          : res.error ?? 'Unable to upload profile photo right now.',
        tone: res.ok ? 'success' : 'warning',
      });
    } catch {
      showMobileAlert('Profile Photo', 'Unable to open photo library on this device.');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleSave = async () => {
    if (saving) return;
    const nameError = validateFullName(fullName);
    const emailError = validateEmail(email);

    if (nameError || emailError) {
      setErrors({ fullName: nameError, email: emailError });
      return;
    }

    setSaving(true);
    try {
      const res = await updateUserProfile({
        fullName: fullName.trim(),
        email: email.trim(),
        phone: user.phone,
        emergencyContactPhone: emergencyContact.trim() || undefined,
      });
      if (!res.ok && res.error) {
        showMobileAlert('Profile Update', res.error);
        return;
      }
      navigation.goBack();
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScreenContainer
      scrollable
      keyboardAvoiding
      backgroundColor="#F9F9F9"
      edges={['top', 'bottom']}>
      <View style={styles.header}>
        <Pressable
          onPress={() => navigation.goBack()}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Back"
          style={({ pressed }) => [styles.backBtn, pressed && styles.pressed]}>
          <FigmaIcon name="edit-back" width={16} height={16} />
        </Pressable>
        <Text style={styles.headerTitle}>Edit Profile</Text>
        <View style={styles.headerSpacer} />
      </View>

      <View style={styles.main}>
        <View style={styles.photoSection}>
          <Pressable
            onPress={() => void handlePickPhoto()}
            disabled={uploadingPhoto}
            accessibilityRole="button"
            style={styles.avatarContainer}>
            <View style={styles.avatarRing}>
              <Image
                source={user.avatarUri ? { uri: user.avatarUri } : PROFILE_PHOTO}
                style={styles.avatarImg}
                resizeMode="cover"
              />
            </View>
            <View style={styles.cameraBadge}>
              {uploadingPhoto ? (
                <ActivityIndicator size="small" color="#0F172A" />
              ) : (
                <FigmaIcon name="edit-camera" width={28} height={27} />
              )}
            </View>
          </Pressable>
          <Pressable
            onPress={() => void handlePickPhoto()}
            disabled={uploadingPhoto}>
            <Text style={styles.changePhotoText}>
              {uploadingPhoto ? 'Uploading Photo...' : 'Change Profile Photo'}
            </Text>
          </Pressable>
        </View>

        <View style={styles.sectionBlock}>
          <Text style={styles.sectionTitle}>Personal Details</Text>
          <View style={styles.fieldsGap}>
            <View style={styles.fieldBox}>
              <View style={styles.fieldInner}>
                <Text style={styles.fieldLabel}>Full Name</Text>
                <TextInput
                  value={fullName}
                  onChangeText={(text) => {
                    setFullName(text);
                    setErrors((prev) => ({ ...prev, fullName: null }));
                  }}
                  placeholder="Enter full name"
                  placeholderTextColor="#9CA3AF"
                  style={styles.fieldInput}
                />
              </View>
              <FigmaIcon name="edit-pencil" width={18} height={18} />
            </View>
            {errors.fullName ? (
              <Text style={styles.errorText}>{errors.fullName}</Text>
            ) : null}

            <View style={styles.lockedFieldBox}>
              <View style={styles.fieldInner}>
                <Text style={styles.fieldLabel}>Mobile Number</Text>
                <Text style={styles.lockedValue}>{user.phone}</Text>
              </View>
              <FigmaIcon name="edit-lock" width={16} height={21} />
            </View>

            <View style={styles.fieldBox}>
              <View style={styles.fieldInner}>
                <Text style={styles.fieldLabel}>Email Address</Text>
                <TextInput
                  value={email}
                  onChangeText={(text) => {
                    setEmail(text);
                    setErrors((prev) => ({ ...prev, email: null }));
                  }}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  placeholder="you@example.com"
                  placeholderTextColor="#9CA3AF"
                  style={styles.fieldInput}
                />
              </View>
            </View>
            {errors.email ? (
              <Text style={styles.errorText}>{errors.email}</Text>
            ) : null}

            <View style={styles.fieldBox}>
              <View style={styles.fieldInner}>
                <Text style={styles.fieldLabel}>Date of Birth</Text>
                <TextInput
                  value={dob}
                  onChangeText={setDob}
                  placeholder="15 Aug 2000"
                  placeholderTextColor="#9CA3AF"
                  style={styles.fieldInput}
                />
              </View>
              <FigmaIcon name="edit-cal" width={18} height={20} />
            </View>

            <Pressable
              onPress={() => setGenderIndex((prev) => (prev + 1) % GENDERS.length)}
              accessibilityRole="button"
              style={({ pressed }) => [styles.fieldBox, pressed && styles.pressed]}>
              <View style={styles.fieldInner}>
                <Text style={styles.fieldLabel}>Gender</Text>
                <Text style={styles.fieldStaticValue}>
                  {GENDERS[genderIndex]}
                </Text>
              </View>
              <FigmaIcon name="edit-chev" width={10} height={5} />
            </Pressable>
          </View>
        </View>

        <View style={styles.sectionBlock}>
          <Text style={styles.sectionTitle}>Other Details</Text>
          <View style={styles.fieldsGap}>
            <View style={styles.fieldBox}>
              <View style={styles.fieldInner}>
                <Text style={styles.fieldLabel}>Emergency Contact</Text>
                <TextInput
                  value={emergencyContact}
                  onChangeText={setEmergencyContact}
                  keyboardType="phone-pad"
                  placeholder="+91 91234 56789"
                  placeholderTextColor="#9CA3AF"
                  style={styles.fieldInput}
                />
              </View>
            </View>

            <Pressable
              onPress={() => navigation.navigate('LanguageSettings')}
              accessibilityRole="button"
              style={({ pressed }) => [styles.fieldBox, pressed && styles.pressed]}>
              <View style={styles.fieldInner}>
                <Text style={styles.fieldLabel}>Preferred Language</Text>
                <Text style={styles.fieldStaticValue}>{languageLabel}</Text>
              </View>
              <FigmaIcon name="edit-chev" width={10} height={5} />
            </Pressable>
          </View>
        </View>

        <Pressable
          onPress={() => void handleSave()}
          disabled={saving}
          accessibilityRole="button"
          style={({ pressed }) => [styles.saveBtn, pressed && styles.pressed]}>
          <Text style={styles.saveBtnText}>
            {saving ? 'Saving...' : 'Save Changes'}
          </Text>
        </Pressable>
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: {
    height: 56,
    backgroundColor: '#F9F9F9',
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  backBtn: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 24,
    lineHeight: 32,
    color: '#1A1C1C',
  },
  headerSpacer: {
    width: 32,
  },
  main: {
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 32,
    gap: 24,
  },
  photoSection: {
    alignItems: 'center',
    gap: 12,
  },
  avatarContainer: {
    position: 'relative',
    width: 80,
    height: 80,
  },
  avatarRing: {
    width: 80,
    height: 80,
    borderRadius: 9999,
    borderWidth: 4,
    borderColor: '#F9F9F9',
    overflow: 'hidden',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 16,
    elevation: 4,
  },
  avatarImg: {
    width: '100%',
    height: '100%',
  },
  cameraBadge: {
    position: 'absolute',
    right: -2,
    bottom: -2,
  },
  changePhotoText: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 13,
    lineHeight: 18,
    color: '#755B00',
  },
  sectionBlock: {
    gap: 12,
  },
  sectionTitle: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 18,
    lineHeight: 24,
    color: '#1A1C1C',
  },
  fieldsGap: {
    gap: 12,
  },
  fieldBox: {
    minHeight: 52,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: '#DADADA',
    borderRadius: 12,
    paddingHorizontal: 17,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  lockedFieldBox: {
    minHeight: 52,
    backgroundColor: '#F3F3F3',
    borderRadius: 12,
    paddingHorizontal: 17,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  fieldInner: {
    flex: 1,
    gap: 2,
  },
  fieldLabel: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 11,
    lineHeight: 16,
    letterSpacing: 0.44,
    color: '#5F5E5E',
  },
  fieldInput: {
    padding: 0,
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 16,
    lineHeight: 24,
    color: '#1A1C1C',
  },
  fieldStaticValue: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 16,
    lineHeight: 24,
    color: '#1A1C1C',
  },
  lockedValue: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 16,
    lineHeight: 24,
    color: '#4E4633',
  },
  errorText: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 12,
    color: COLORS.dangerRed,
    paddingHorizontal: 4,
  },
  saveBtn: {
    height: 52,
    borderRadius: 12,
    backgroundColor: COLORS.brandYellow,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#FDCB2D',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 6,
    elevation: 2,
  },
  saveBtnText: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 14,
    lineHeight: 21,
    color: '#1A1A1A',
  },
  pressed: {
    opacity: 0.85,
  },
});
