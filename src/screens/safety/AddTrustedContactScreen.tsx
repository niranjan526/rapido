import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { FigmaIcon, ScreenContainer, showMobileAlert } from '@/components';
import { COLORS, FONT_FAMILIES } from '@/constants/theme';
import { useAppState } from '@/hooks/AppStateContext';
import type { RootStackParamList } from '@/types';
import { validateFullName, validatePhone } from '@/utils/validation';

type Props = NativeStackScreenProps<RootStackParamList, 'AddTrustedContact'>;

const RELATIONSHIPS = ['Family', 'Friend', 'Colleague'] as const;

/**
 * Add New Contact screen matching Figma Prototype node `1574:255`.
 */
export function AddTrustedContactScreen({ navigation }: Props) {
  const { addTrustedContact } = useAppState();

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [relationship, setRelationship] = useState<string | null>(null);
  const [showRelPicker, setShowRelPicker] = useState(false);
  const [errors, setErrors] = useState<{
    name?: string | null;
    phone?: string | null;
  }>({});

  const [saving, setSaving] = useState(false);

  const handleAdd = async () => {
    if (saving) return;
    const formattedPhone =
      phone.trim().startsWith('+') ? phone.trim() : `+91 ${phone.trim()}`;
    const nameError = validateFullName(name);
    const phoneError = validatePhone(formattedPhone);

    if (nameError || phoneError) {
      setErrors({ name: nameError, phone: phoneError });
      return;
    }

    setSaving(true);
    try {
      const res = await addTrustedContact({
        name: name.trim(),
        phone: formattedPhone,
        relationship: relationship ?? 'Family',
      });
      if (!res.ok && res.error) {
        showMobileAlert('Could Not Add Contact', res.error);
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
      backgroundColor={COLORS.white}
      edges={['top', 'bottom']}>
      <View style={styles.header}>
        <Pressable
          onPress={() => navigation.goBack()}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Back"
          style={({ pressed }) => [styles.backBtn, pressed && styles.pressed]}>
          <FigmaIcon name="addc-back" width={16} height={16} />
        </Pressable>
        <Text style={styles.headerTitle}>Add New Contact</Text>
      </View>

      <View style={styles.main}>
        <View style={styles.headingBlock}>
          <Text style={styles.title}>Add a trusted contact</Text>
          <Text style={styles.subtitle}>
            {"They'll get a text message to confirm when you share your ride status."}
          </Text>
        </View>

        <View style={styles.photoWrap}>
          <View style={styles.photoCircle}>
            <FigmaIcon name="addc-avatar" width={27} height={27} />
            <View style={styles.photoPlusBadge}>
              <FigmaIcon name="addc-plus" width={11} height={11} />
            </View>
          </View>
          <Text style={styles.photoLabel}>Profile Photo (optional)</Text>
        </View>

        <View style={styles.formGap}>
          <View style={styles.inputBox}>
            <FigmaIcon name="addc-user" width={16} height={16} />
            <TextInput
              value={name}
              onChangeText={(text) => {
                setName(text);
                setErrors((prev) => ({ ...prev, name: null }));
              }}
              placeholder="Full Name"
              placeholderTextColor="#4E4633"
              style={styles.inputField}
            />
          </View>
          {errors.name ? <Text style={styles.errorText}>{errors.name}</Text> : null}

          <View style={styles.phoneRow}>
            <View style={styles.countryBox}>
              <Text style={styles.countryText}>+91 (IN)</Text>
              <FigmaIcon name="addc-chev" width={12} height={7} />
            </View>
            <View style={[styles.inputBox, styles.phoneInputFlex]}>
              <FigmaIcon name="addc-phone" width={18} height={18} />
              <TextInput
                value={phone}
                onChangeText={(text) => {
                  setPhone(text);
                  setErrors((prev) => ({ ...prev, phone: null }));
                }}
                keyboardType="phone-pad"
                placeholder="Phone Number"
                placeholderTextColor="#4E4633"
                style={styles.inputField}
              />
            </View>
          </View>
          {errors.phone ? <Text style={styles.errorText}>{errors.phone}</Text> : null}

          <Pressable
            onPress={() => setShowRelPicker((prev) => !prev)}
            accessibilityRole="button"
            style={({ pressed }) => [styles.inputBox, pressed && styles.pressed]}>
            <FigmaIcon name="addc-rel" width={22} height={16} />
            <Text style={styles.selectValue}>
              {relationship ?? 'Select Relationship'}
            </Text>
            <FigmaIcon name="addc-chev" width={12} height={7} />
          </Pressable>

          {showRelPicker ? (
            <View style={styles.relDropdown}>
              {RELATIONSHIPS.map((rel) => (
                <Pressable
                  key={rel}
                  onPress={() => {
                    setRelationship(rel);
                    setShowRelPicker(false);
                  }}
                  style={styles.relOption}>
                  <Text
                    style={[
                      styles.relOptionText,
                      relationship === rel && styles.relOptionActive,
                    ]}>
                    {rel}
                  </Text>
                </Pressable>
              ))}
            </View>
          ) : null}
        </View>

        <View style={styles.infoBox}>
          <FigmaIcon name="addc-shield" width={16} height={24} />
          <Text style={styles.infoBoxText}>
            This contact will only receive your ride information when you choose to share a ride with them.
          </Text>
        </View>
      </View>

      <View style={styles.footer}>
        <View style={styles.privacyRow}>
          <FigmaIcon name="addc-lock" width={11} height={14} />
          <Text style={styles.privacyText}>
            Your contact information is kept secure and private.
          </Text>
        </View>
        <Pressable
          onPress={() => void handleAdd()}
          disabled={saving}
          accessibilityRole="button"
          style={({ pressed }) => [styles.submitBtn, pressed && styles.pressed]}>
          <Text style={styles.submitBtnText}>
            {saving ? 'SAVING...' : 'ADD CONTACT'}
          </Text>
        </Pressable>
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: {
    height: 56,
    backgroundColor: COLORS.white,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E2E2',
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  backBtn: {
    width: 32,
    height: 40,
    justifyContent: 'center',
    alignItems: 'flex-start',
  },
  headerTitle: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 16,
    lineHeight: 24,
    color: '#1A1C1C',
  },
  main: {
    paddingHorizontal: 20,
    paddingTop: 24,
    paddingBottom: 148,
    gap: 24,
  },
  headingBlock: {
    gap: 12,
  },
  title: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 28,
    lineHeight: 36,
    color: '#1A1C1C',
  },
  subtitle: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 16,
    lineHeight: 24,
    color: '#4E4633',
  },
  photoWrap: {
    alignItems: 'center',
    paddingVertical: 8,
    gap: 12,
  },
  photoCircle: {
    width: 96,
    height: 96,
    borderRadius: 9999,
    backgroundColor: '#EEEEEE',
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: '#C7C6C6',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  photoPlusBadge: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: 32,
    height: 32,
    borderRadius: 9999,
    backgroundColor: COLORS.brandYellow,
    borderWidth: 2,
    borderColor: COLORS.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoLabel: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 13,
    lineHeight: 18,
    color: '#4E4633',
  },
  formGap: {
    gap: 16,
  },
  inputBox: {
    minHeight: 56,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: '#D2C5AC',
    borderRadius: 12,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  inputField: {
    flex: 1,
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 16,
    color: '#1A1C1C',
  },
  phoneRow: {
    flexDirection: 'row',
    gap: 12,
  },
  countryBox: {
    width: 116,
    minHeight: 56,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: '#D2C5AC',
    borderRadius: 12,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  countryText: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 16,
    lineHeight: 24,
    color: '#1A1C1C',
  },
  phoneInputFlex: {
    flex: 1,
  },
  selectValue: {
    flex: 1,
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 16,
    lineHeight: 24,
    color: '#1A1C1C',
  },
  relDropdown: {
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: '#D2C5AC',
    borderRadius: 12,
    overflow: 'hidden',
  },
  relOption: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F3F3',
  },
  relOptionText: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 15,
    color: '#1A1C1C',
  },
  relOptionActive: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    color: '#755B00',
  },
  errorText: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 12,
    color: COLORS.dangerRed,
    paddingHorizontal: 4,
  },
  infoBox: {
    backgroundColor: 'rgba(255, 223, 144, 0.2)',
    borderWidth: 1,
    borderColor: '#FFDF90',
    borderRadius: 12,
    padding: 17,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  infoBoxText: {
    flex: 1,
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 13,
    lineHeight: 21.13,
    color: '#4E4633',
  },
  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: COLORS.white,
    borderTopWidth: 1,
    borderTopColor: '#E2E2E2',
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 24,
    gap: 16,
  },
  privacyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  privacyText: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 11,
    lineHeight: 16,
    letterSpacing: 0.44,
    color: '#4E4633',
  },
  submitBtn: {
    height: 56,
    borderRadius: 12,
    backgroundColor: COLORS.brandYellow,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 3,
  },
  submitBtnText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 16,
    lineHeight: 24,
    color: '#6F5600',
  },
  pressed: {
    opacity: 0.85,
  },
});
