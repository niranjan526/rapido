import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useState } from 'react';
import {
  Image,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import {
  MobileFrameModal,
  PrimaryButton,
  ScreenContainer,
  TextField,
} from '@/components';
import { COLORS, FONT_FAMILIES, RADII, SPACING } from '@/constants/theme';
import { useAppState } from '@/hooks/AppStateContext';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { SHADOWS } from '@/styles/shadows';
import type { AuthStackParamList } from '@/types';
import { validateEmail, validatePhone } from '@/utils/validation';
import { CalendarDateModal } from './CalendarDateModal';
import { formatFileSize, useRiderSignup } from './RiderSignupContext';
import { RiderStepHeader } from './RiderStepHeader';

type Props = NativeStackScreenProps<AuthStackParamList, 'RiderProfileSetup'>;

const COUNTRY_OPTIONS = [
  { code: '+91', iso: 'IN', label: 'India' },
  { code: '+1', iso: 'US', label: 'United States' },
  { code: '+44', iso: 'GB', label: 'United Kingdom' },
  { code: '+971', iso: 'AE', label: 'United Arab Emirates' },
] as const;

interface Step1Errors {
  photo?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  dob?: string | null;
  email?: string | null;
  phone?: string | null;
  notice?: string | null;
}

/**
 * Step 1 of 3: Rider Profile Setup (Photo upload, Name, Calendar DOB, Email, Mobile).
 */
export function RiderProfileSetupScreen({ navigation }: Props) {
  const { authMaxWidth, horizontalPadding } = useResponsiveLayout();
  const { setPendingCustomerSignUp } = useAppState();
  const { draft, updateProfile, registerRiderWithBackend } = useRiderSignup();
  const { profile } = draft;

  const [calendarOpen, setCalendarOpen] = useState(false);
  const [countryOpen, setCountryOpen] = useState(false);
  const [phoneFocused, setPhoneFocused] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState<Step1Errors>({});

  const pickProfilePhoto = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.85,
      });

      if (!result.canceled && result.assets[0]) {
        const asset = result.assets[0];
        updateProfile({
          profilePhoto: {
            uri: asset.uri,
            name: asset.fileName || 'rider-profile.jpg',
            sizeBytes: asset.fileSize,
            mimeType: asset.mimeType,
            uploadedAt: new Date().toLocaleTimeString(),
          },
        });
        if (errors.photo) setErrors((p) => ({ ...p, photo: null }));
      }
    } catch {
      setErrors((p) => ({
        ...p,
        photo: 'Unable to open photo library. Check permissions and try again.',
      }));
    }
  };

  const handleNext = async () => {
    if (submitting) return;
    const nextErrors: Step1Errors = {
      photo: profile.profilePhoto ? null : 'Please upload a clear profile photo.',
      firstName:
        profile.firstName.trim().length < 2
          ? 'First name must be at least 2 characters.'
          : null,
      lastName:
        profile.lastName.trim().length < 1 ? 'Last name is required.' : null,
      dob: profile.dateOfBirth ? null : 'Select your Date of Birth.',
      email: validateEmail(profile.email),
      phone: validatePhone(profile.phone),
    };

    if (Object.values(nextErrors).some(Boolean)) {
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    setSubmitting(true);
    try {
      const res = await registerRiderWithBackend();
      const formattedPhone = `${profile.countryCode} ${profile.phone.trim()}`;
      const fullName = `${profile.firstName.trim()} ${profile.lastName.trim()}`.trim();
      setPendingCustomerSignUp({
        fullName,
        email: profile.email.trim(),
        phone: formattedPhone,
        devSmsOtp: res.otpVerifications?.sms?.devOtpCode ?? res.otpVerification?.devOtpCode,
        devEmailOtp: res.otpVerifications?.email?.devOtpCode,
      });
      navigation.navigate('MobileVerification', {
        phone: formattedPhone,
        email: profile.email.trim(),
        fullName,
        scope: 'captain',
        purpose: 'signup',
        devOtpHint: res.otpVerifications?.sms?.devOtpCode ?? res.otpVerification?.devOtpCode,
        nextRoute: 'EmailVerification',
      });
    } catch (err) {
      setErrors({
        notice:
          err instanceof Error
            ? err.message
            : 'Unable to register Captain profile with backend.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const currentIso =
    COUNTRY_OPTIONS.find((c) => c.code === profile.countryCode)?.iso ?? 'IN';

  return (
    <ScreenContainer
      scrollable
      keyboardAvoiding
      maxWidth={authMaxWidth}
      backgroundColor={COLORS.white}
    >
      <RiderStepHeader
        title="Profile Setup"
        step={1}
        onBackPress={() => navigation.goBack()}
      />

      <View
        style={[
          styles.body,
          { paddingHorizontal: horizontalPadding },
        ]}
      >
        <View style={styles.introBlock}>
          <Text style={styles.sectionTitle}>Personal Details</Text>
          <Text style={styles.sectionSub}>
            Tell us about yourself. Keep details matching your government ID.
          </Text>
        </View>

        {/* Attractive Profile Photo Upload Card */}
        <Pressable
          onPress={pickProfilePhoto}
          accessibilityRole="button"
          accessibilityLabel="Upload profile photo"
          style={({ pressed }) => [
            styles.photoCard,
            Boolean(errors.photo) && styles.photoCardError,
            pressed && styles.pressed,
          ]}
        >
          <View style={styles.avatarWrap}>
            {profile.profilePhoto ? (
              <Image
                source={{ uri: profile.profilePhoto.uri }}
                style={styles.avatarImage}
                resizeMode="cover"
              />
            ) : (
              <Ionicons name="person" size={32} color={COLORS.brandGoldText} />
            )}
            <View style={styles.cameraPill}>
              <Ionicons name="camera" size={13} color={COLORS.textPrimary} />
            </View>
          </View>

          <View style={styles.photoInfoCol}>
            <Text style={styles.photoTitle}>
              {profile.profilePhoto ? 'Profile Photo Selected' : 'Upload Profile Photo'}
            </Text>
            <Text style={styles.photoSub} numberOfLines={1}>
              {profile.profilePhoto
                ? `${profile.profilePhoto.name} (${formatFileSize(profile.profilePhoto.sizeBytes)})`
                : 'Clear front-facing photo (JPG / PNG)'}
            </Text>
          </View>

          <View style={styles.photoActionPill}>
            <Text style={styles.photoActionText}>
              {profile.profilePhoto ? 'Change' : 'Upload'}
            </Text>
          </View>
        </Pressable>
        {errors.photo ? <Text style={styles.errorText}>{errors.photo}</Text> : null}

        {/* Form Inputs */}
        <View style={styles.formStack}>
          <View style={styles.nameRow}>
            <View style={styles.halfCol}>
              <TextField
                label="First Name"
                leftIconName="person-outline"
                value={profile.firstName}
                onChangeText={(text) => {
                  updateProfile({ firstName: text });
                  if (errors.firstName) setErrors((p) => ({ ...p, firstName: null }));
                }}
                placeholder="First name"
                error={errors.firstName}
              />
            </View>
            <View style={styles.halfCol}>
              <TextField
                label="Last Name"
                leftIconName="person-outline"
                value={profile.lastName}
                onChangeText={(text) => {
                  updateProfile({ lastName: text });
                  if (errors.lastName) setErrors((p) => ({ ...p, lastName: null }));
                }}
                placeholder="Last name"
                error={errors.lastName}
              />
            </View>
          </View>

          {/* Date of Birth Calendar Picker Trigger */}
          <View style={styles.fieldWrap}>
            <Text style={styles.fieldLabel}>Date of Birth</Text>
            <Pressable
              onPress={() => setCalendarOpen(true)}
              accessibilityRole="button"
              accessibilityLabel="Select Date of Birth"
              style={({ pressed }) => [
                styles.pickerBox,
                Boolean(errors.dob) && styles.pickerBoxError,
                pressed && styles.pressed,
              ]}
            >
              <Ionicons
                name="calendar-outline"
                size={18}
                color={profile.dateOfBirth ? COLORS.brandGoldText : COLORS.textPlaceholder}
              />
              <Text
                style={[
                  styles.pickerValue,
                  !profile.dateOfBirth && styles.pickerPlaceholder,
                ]}
              >
                {profile.dateOfBirth || 'DD / MM / YYYY'}
              </Text>
              <Ionicons
                name="chevron-down"
                size={16}
                color={COLORS.textPlaceholder}
              />
            </Pressable>
            {errors.dob ? <Text style={styles.errorText}>{errors.dob}</Text> : null}
          </View>

          <TextField
            label="Email Address"
            leftIconName="mail-outline"
            value={profile.email}
            onChangeText={(text) => {
              updateProfile({ email: text });
              if (errors.email) setErrors((p) => ({ ...p, email: null }));
            }}
            placeholder="rider@example.com"
            keyboardType="email-address"
            autoCapitalize="none"
            error={errors.email}
          />

          {/* Mobile Number with Country Code */}
          <View style={styles.fieldWrap}>
            <Text style={styles.fieldLabel}>Mobile Number</Text>
            <View
              style={[
                styles.phoneBox,
                phoneFocused && styles.phoneBoxFocused,
                Boolean(errors.phone) && styles.pickerBoxError,
              ]}
            >
              <Pressable
                onPress={() => setCountryOpen(true)}
                accessibilityRole="button"
                accessibilityLabel="Select country code"
                style={({ pressed }) => [
                  styles.countryBtn,
                  pressed && styles.pressed,
                ]}
              >
                <View style={styles.flagBadge}>
                  <Text style={styles.flagText}>{currentIso}</Text>
                </View>
                <Text style={styles.countryCodeText}>{profile.countryCode}</Text>
                <Ionicons name="chevron-down" size={13} color={COLORS.textMuted} />
              </Pressable>

              <View style={styles.phoneSep} />

              <Ionicons
                name="call-outline"
                size={17}
                color={phoneFocused ? COLORS.brandGoldText : COLORS.textPlaceholder}
              />
              <TextInput
                value={profile.phone}
                onChangeText={(text) => {
                  updateProfile({ phone: text });
                  if (errors.phone) setErrors((p) => ({ ...p, phone: null }));
                }}
                placeholder="10-digit mobile number"
                placeholderTextColor={COLORS.textPlaceholder}
                keyboardType="phone-pad"
                onFocus={() => setPhoneFocused(true)}
                onBlur={() => setPhoneFocused(false)}
                style={styles.phoneInput}
              />
            </View>
            {errors.phone ? <Text style={styles.errorText}>{errors.phone}</Text> : null}
            {errors.notice ? <Text style={styles.errorText}>{errors.notice}</Text> : null}
          </View>
        </View>
      </View>

      {/* Bottom Action Bar */}
      <View style={[styles.footer, { paddingHorizontal: horizontalPadding }]}>
        <PrimaryButton
          label="Back"
          variant="secondary"
          onPress={() => navigation.goBack()}
          style={styles.backActionBtn}
        />
        <PrimaryButton
          label={submitting ? 'Submitting...' : 'Next'}
          onPress={() => {
            void handleNext();
          }}
          disabled={submitting}
          rightIcon={
            <Ionicons name="arrow-forward" size={17} color={COLORS.textPrimary} />
          }
          style={styles.nextActionBtn}
          textStyle={styles.nextActionText}
        />
      </View>

      <CalendarDateModal
        visible={calendarOpen}
        initialDate={profile.dateOfBirth}
        onClose={() => setCalendarOpen(false)}
        onSelectDate={(formatted) => {
          updateProfile({ dateOfBirth: formatted });
          if (errors.dob) setErrors((p) => ({ ...p, dob: null }));
        }}
      />

      <MobileFrameModal
        visible={countryOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setCountryOpen(false)}
      >
        <Pressable style={styles.modalBackdrop} onPress={() => setCountryOpen(false)}>
          <Pressable style={styles.modalSheet} onPress={() => undefined}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Select Country Code</Text>
              <Pressable onPress={() => setCountryOpen(false)} hitSlop={8}>
                <Ionicons name="close" size={20} color={COLORS.textPrimary} />
              </Pressable>
            </View>
            {COUNTRY_OPTIONS.map((opt) => {
              const selected = opt.code === profile.countryCode;
              return (
                <Pressable
                  key={opt.code}
                  onPress={() => {
                    updateProfile({ countryCode: opt.code });
                    setCountryOpen(false);
                  }}
                  style={[
                    styles.countryRow,
                    selected && styles.countryRowActive,
                  ]}
                >
                  <View style={styles.countryLeft}>
                    <View style={styles.flagBadge}>
                      <Text style={styles.flagText}>{opt.iso}</Text>
                    </View>
                    <Text style={styles.countryName}>{opt.label}</Text>
                  </View>
                  <Text style={styles.countryDial}>{opt.code}</Text>
                </Pressable>
              );
            })}
          </Pressable>
        </Pressable>
      </MobileFrameModal>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  body: {
    flex: 1,
    paddingTop: SPACING.lg,
    paddingBottom: SPACING.xl,
    gap: SPACING.md,
  },
  introBlock: {
    gap: 2,
  },
  sectionTitle: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 20,
    color: COLORS.textPrimary,
  },
  sectionSub: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 13.5,
    color: COLORS.textMuted,
  },
  photoCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    backgroundColor: '#FFFDF5',
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#FDE68A',
    borderRadius: 16,
    padding: SPACING.md,
  },
  photoCardError: {
    borderColor: COLORS.dangerRed,
    backgroundColor: '#FEF2F2',
  },
  avatarWrap: {
    width: 62,
    height: 62,
    borderRadius: 31,
    backgroundColor: COLORS.creamTag,
    borderWidth: 1,
    borderColor: '#FDE68A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarImage: {
    width: 60,
    height: 60,
    borderRadius: 30,
  },
  cameraPill: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: COLORS.brandYellow,
    borderWidth: 2,
    borderColor: COLORS.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoInfoCol: {
    flex: 1,
    gap: 2,
  },
  photoTitle: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 14,
    color: COLORS.textPrimary,
  },
  photoSub: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 12,
    color: COLORS.textMuted,
  },
  photoActionPill: {
    backgroundColor: COLORS.brandYellow,
    borderRadius: RADII.pill,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  photoActionText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 12,
    color: COLORS.textPrimary,
  },
  formStack: {
    gap: SPACING.md,
  },
  nameRow: {
    flexDirection: 'row',
    gap: SPACING.md,
  },
  halfCol: {
    flex: 1,
  },
  fieldWrap: {
    width: '100%',
  },
  fieldLabel: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 13,
    lineHeight: 18,
    color: COLORS.textSecondary,
    marginBottom: 6,
  },
  pickerBox: {
    minHeight: 54,
    backgroundColor: COLORS.canvasLight,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    borderRadius: RADII.md,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACING.lg,
    gap: SPACING.md,
  },
  pickerBoxError: {
    borderColor: COLORS.dangerRed,
  },
  pickerValue: {
    flex: 1,
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 15,
    color: COLORS.textPrimary,
  },
  pickerPlaceholder: {
    color: COLORS.textPlaceholder,
  },
  phoneBox: {
    minHeight: 54,
    backgroundColor: COLORS.canvasLight,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    borderRadius: RADII.md,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACING.md,
    gap: 8,
  },
  phoneBoxFocused: {
    borderColor: COLORS.brandYellow,
    backgroundColor: COLORS.white,
  },
  countryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: RADII.sm,
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  flagBadge: {
    backgroundColor: COLORS.creamTag,
    borderRadius: 4,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  flagText: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 10,
    color: COLORS.brandGoldText,
  },
  countryCodeText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 13.5,
    color: COLORS.textPrimary,
  },
  phoneSep: {
    width: 1,
    height: 22,
    backgroundColor: COLORS.borderLight,
  },
  phoneInput: {
    flex: 1,
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 15,
    color: COLORS.textPrimary,
    paddingVertical: SPACING.md,
  },
  errorText: {
    marginTop: 4,
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 12,
    lineHeight: 16,
    color: COLORS.dangerRed,
  },
  footer: {
    flexDirection: 'row',
    gap: SPACING.md,
    backgroundColor: COLORS.white,
    borderTopWidth: 1,
    borderTopColor: '#ECEBE6',
    paddingTop: SPACING.md,
    paddingBottom: SPACING.xl,
  },
  backActionBtn: {
    flex: 1,
    minHeight: 52,
    borderRadius: 14,
  },
  nextActionBtn: {
    flex: 2,
    minHeight: 52,
    borderRadius: 14,
  },
  nextActionText: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 15,
    color: COLORS.textPrimary,
  },
  pressed: {
    opacity: 0.8,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: SPACING.xl,
  },
  modalSheet: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: COLORS.white,
    borderRadius: 20,
    padding: SPACING.xl,
    gap: SPACING.xs,
    ...SHADOWS.card,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.sm,
  },
  modalTitle: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 16,
    color: COLORS.textPrimary,
  },
  countryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 11,
    paddingHorizontal: SPACING.md,
    borderRadius: RADII.md,
  },
  countryRowActive: {
    backgroundColor: COLORS.creamTag,
  },
  countryLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  countryName: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 14,
    color: COLORS.textPrimary,
  },
  countryDial: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 14,
    color: COLORS.brandGoldText,
  },
});
