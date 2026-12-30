import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import * as ImagePicker from 'expo-image-picker';
import React, { useMemo, useState } from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import {
  MobileFrameModal,
  PrimaryButton,
  ScreenContainer,
  TextField,
} from '@/components';
import { COLORS, FONT_FAMILIES, RADII, SPACING } from '@/constants/theme';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { SHADOWS } from '@/styles/shadows';
import type { AuthStackParamList, VehicleId } from '@/types';
import {
  formatFileSize,
  type RiderVehicleImageKey,
  useRiderSignup,
} from './RiderSignupContext';
import { RiderStepHeader } from './RiderStepHeader';

type Props = NativeStackScreenProps<AuthStackParamList, 'RiderVehicleDetails'>;

interface RiderVehicleCategory {
  id: VehicleId;
  label: string;
  desc: string;
  icon: keyof typeof Ionicons.glyphMap;
}

// Exact 6 Ultra Rapido vehicle categories from prototype frame `Rider Signup - Vehicle Menu` (2736:1607)
const RIDER_VEHICLE_CATEGORIES: RiderVehicleCategory[] = [
  { id: 'bike', label: 'Bike', desc: 'Commuter motorcycle', icon: 'bicycle' },
  {
    id: 'bike_lite',
    label: 'Bike Lite',
    desc: 'Electric or gearless scooter',
    icon: 'flash-outline',
  },
  { id: 'auto', label: 'Auto', desc: '3-wheeler passenger auto', icon: 'car-outline' },
  { id: 'car', label: 'Car', desc: 'City sedan / hatchback', icon: 'car-sport-outline' },
  { id: 'maxi_cab', label: 'Maxi Cab', desc: 'Multi-passenger SUV / MPV', icon: 'car-sport' },
  {
    id: 'travels_van',
    label: 'Travels Van',
    desc: 'Group passenger travel van',
    icon: 'bus-outline',
  },
];

interface VehicleImageSlotSpec {
  key: RiderVehicleImageKey;
  label: string;
  hint: string;
}

const VEHICLE_IMAGE_SLOTS: VehicleImageSlotSpec[] = [
  { key: 'frontView', label: 'Front View', hint: 'With plate' },
  { key: 'sideView', label: 'Side View', hint: 'Full body' },
  { key: 'rearView', label: 'Rear View', hint: 'Back plate' },
];

const MAX_VEHICLE_IMAGE_BYTES = 10 * 1024 * 1024;

interface Step3Errors {
  vehicleType?: string | null;
  vehicleMake?: string | null;
  vehicleModel?: string | null;
  registrationNumber?: string | null;
  vehicleColor?: string | null;
  manufacturingYear?: string | null;
  vehicleImages?: string | null;
  contactVerification?: string | null;
  notice?: string | null;
}

/**
 * Step 3 of 3 (Final Registration Step): Vehicle Details aligned with Figma `Ridersignup 3` (`2736:1446`).
 */
export function RiderVehicleDetailsScreen({ navigation }: Props) {
  const { authMaxWidth, horizontalPadding } = useResponsiveLayout();
  const { draft, updateVehicle, setVehicleImage, submitApplication } =
    useRiderSignup();
  const { vehicle } = draft;

  const [typeModalOpen, setTypeModalOpen] = useState(false);
  const [yearModalOpen, setYearModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState<Step3Errors>({});

  const uploadedVehiclePhotoCount = VEHICLE_IMAGE_SLOTS.filter(
    (slot) => Boolean(vehicle.vehicleImages[slot.key])
  ).length;
  const allVehiclePhotosUploaded =
    uploadedVehiclePhotoCount === VEHICLE_IMAGE_SLOTS.length;

  const handlePickVehicleImage = async (slot: VehicleImageSlotSpec) => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [4, 3],
        quality: 0.85,
      });

      if (!result.canceled && result.assets[0]) {
        const asset = result.assets[0];
        if (asset.fileSize && asset.fileSize > MAX_VEHICLE_IMAGE_BYTES) {
          setErrors((p) => ({
            ...p,
            vehicleImages: `${slot.label} photo must be 10 MB or smaller.`,
          }));
          return;
        }
        setVehicleImage(slot.key, {
          uri: asset.uri,
          name: asset.fileName || `vehicle-${slot.key}.jpg`,
          sizeBytes: asset.fileSize,
          mimeType: asset.mimeType,
          webFile: (asset as { file?: Blob }).file ?? null,
          uploadedAt: new Date().toLocaleTimeString(),
        });
        if (errors.vehicleImages) {
          setErrors((p) => ({ ...p, vehicleImages: null }));
        }
      }
    } catch {
      setErrors((p) => ({
        ...p,
        vehicleImages:
          'Unable to open photo library. Check permissions and try again.',
      }));
    }
  };

  const years = useMemo(() => {
    const current = new Date().getFullYear();
    const list: string[] = [];
    for (let y = current; y >= 2008; y--) list.push(String(y));
    return list;
  }, []);

  const selectedCategory =
    RIDER_VEHICLE_CATEGORIES.find((c) => c.id === vehicle.vehicleType) ??
    RIDER_VEHICLE_CATEGORIES[0];

  const handleSubmit = async () => {
    if (submitting) return;
    const contactVerified =
      draft.verification.phone.verified && draft.verification.email.verified;
    const regClean = vehicle.registrationNumber.replace(/[\s-]/g, '').toUpperCase();
    const nextErrors: Step3Errors = {
      vehicleType: vehicle.vehicleType ? null : 'Select a vehicle type.',
      vehicleMake:
        vehicle.vehicleMake.trim().length < 2
          ? 'Enter the vehicle make (e.g. Honda, Bajaj).'
          : null,
      vehicleModel:
        vehicle.vehicleModel.trim().length < 2
          ? 'Enter the vehicle model (e.g. Activa 6G).'
          : null,
      registrationNumber:
        regClean.length < 6 || !/^[A-Z0-9]+$/.test(regClean)
          ? 'Enter a valid registration plate number.'
          : null,
      vehicleColor:
        vehicle.vehicleColor.trim().length < 2
          ? 'Enter the vehicle color.'
          : null,
      manufacturingYear: vehicle.manufacturingYear
        ? null
        : 'Select manufacturing year.',
      vehicleImages: allVehiclePhotosUploaded
        ? null
        : `Upload all ${VEHICLE_IMAGE_SLOTS.length} vehicle photos (${VEHICLE_IMAGE_SLOTS.length - uploadedVehiclePhotoCount} remaining).`,
      contactVerification: contactVerified
        ? null
        : 'Phone and email OTP verification must be completed in Step 1 before submitting.',
    };

    if (Object.values(nextErrors).some(Boolean)) {
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    setSubmitting(true);
    try {
      await submitApplication();
      navigation.navigate('RiderVerificationStatus');
    } catch (err) {
      setErrors({
        notice:
          err instanceof Error
            ? err.message
            : 'Unable to submit Rider application. Please try again.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ScreenContainer
      scrollable
      keyboardAvoiding
      maxWidth={authMaxWidth}
      backgroundColor={COLORS.white}
    >
      <RiderStepHeader
        title="Vehicle Details"
        step={3}
        finalStepBadge
        onBackPress={() => navigation.goBack()}
      />

      <View style={[styles.body, { paddingHorizontal: horizontalPadding }]}>
        <View style={styles.finalNoticeBanner}>
          <Ionicons name="flag-outline" size={16} color={COLORS.brandGoldText} />
          <Text style={styles.finalNoticeText}>
            Final Registration Step — verify vehicle specs match your RC document.
          </Text>
        </View>

        <View style={styles.formStack}>
          {/* Vehicle Type Dropdown */}
          <View style={styles.fieldGroup}>
            <Text style={styles.fieldLabel}>Vehicle Type</Text>
            <Pressable
              onPress={() => setTypeModalOpen(true)}
              accessibilityRole="button"
              accessibilityLabel="Select Vehicle Type"
              style={({ pressed }) => [
                styles.dropdownBox,
                Boolean(errors.vehicleType) && styles.dropdownError,
                pressed && styles.pressed,
              ]}
            >
              <Ionicons
                name={selectedCategory.icon}
                size={19}
                color={COLORS.brandGoldText}
              />
              <View style={styles.dropdownValueWrap}>
                <Text style={styles.dropdownValue}>{selectedCategory.label}</Text>
                <Text style={styles.dropdownSub}>{selectedCategory.desc}</Text>
              </View>
              <Ionicons
                name="chevron-down"
                size={18}
                color={COLORS.textMuted}
              />
            </Pressable>
            {errors.vehicleType ? (
              <Text style={styles.errorText}>{errors.vehicleType}</Text>
            ) : null}
          </View>

          <View style={styles.splitRow}>
            <View style={styles.halfCol}>
              <TextField
                label="Vehicle Make"
                leftIconName="car-outline"
                value={vehicle.vehicleMake}
                onChangeText={(text) => {
                  updateVehicle({ vehicleMake: text });
                  if (errors.vehicleMake) {
                    setErrors((p) => ({ ...p, vehicleMake: null }));
                  }
                }}
                placeholder="e.g. Honda"
                error={errors.vehicleMake}
              />
            </View>
            <View style={styles.halfCol}>
              <TextField
                label="Vehicle Model"
                leftIconName="speedometer-outline"
                value={vehicle.vehicleModel}
                onChangeText={(text) => {
                  updateVehicle({ vehicleModel: text });
                  if (errors.vehicleModel) {
                    setErrors((p) => ({ ...p, vehicleModel: null }));
                  }
                }}
                placeholder="e.g. Activa 6G"
                error={errors.vehicleModel}
              />
            </View>
          </View>

          <TextField
            label="Vehicle Registration Number"
            leftIconName="reader-outline"
            value={vehicle.registrationNumber}
            onChangeText={(text) => {
              updateVehicle({ registrationNumber: text.toUpperCase() });
              if (errors.registrationNumber) {
                setErrors((p) => ({ ...p, registrationNumber: null }));
              }
            }}
            placeholder="e.g. AP 09 AB 1234"
            autoCapitalize="characters"
            maxLength={14}
            error={errors.registrationNumber}
          />

          <View style={styles.splitRow}>
            <View style={styles.halfCol}>
              <TextField
                label="Vehicle Color"
                leftIconName="color-palette-outline"
                value={vehicle.vehicleColor}
                onChangeText={(text) => {
                  updateVehicle({ vehicleColor: text });
                  if (errors.vehicleColor) {
                    setErrors((p) => ({ ...p, vehicleColor: null }));
                  }
                }}
                placeholder="e.g. Black"
                error={errors.vehicleColor}
              />
            </View>

            {/* Manufacturing Year Dropdown */}
            <View style={styles.halfCol}>
              <Text style={styles.fieldLabel}>Manufacturing Year</Text>
              <Pressable
                onPress={() => setYearModalOpen(true)}
                accessibilityRole="button"
                accessibilityLabel="Select Manufacturing Year"
                style={({ pressed }) => [
                  styles.yearDropdownBox,
                  Boolean(errors.manufacturingYear) && styles.dropdownError,
                  pressed && styles.pressed,
                ]}
              >
                <Ionicons
                  name="calendar-outline"
                  size={17}
                  color={COLORS.brandGoldText}
                />
                <Text style={styles.yearValue}>
                  {vehicle.manufacturingYear || 'Select'}
                </Text>
                <Ionicons name="chevron-down" size={16} color={COLORS.textMuted} />
              </Pressable>
              {errors.manufacturingYear ? (
                <Text style={styles.errorText}>{errors.manufacturingYear}</Text>
              ) : null}
            </View>
          </View>

          {/* Vehicle Images Upload Section */}
          <View style={styles.fieldGroup}>
            <View style={styles.vehicleImagesHeader}>
              <Text style={styles.fieldLabel}>Vehicle Images</Text>
              <View
                style={[
                  styles.imagesCountPill,
                  allVehiclePhotosUploaded && styles.imagesCountPillDone,
                ]}
              >
                <Ionicons
                  name={
                    allVehiclePhotosUploaded
                      ? 'checkmark-circle'
                      : 'images-outline'
                  }
                  size={13}
                  color={
                    allVehiclePhotosUploaded
                      ? COLORS.successGreen
                      : COLORS.brandGoldText
                  }
                />
                <Text
                  style={[
                    styles.imagesCountText,
                    allVehiclePhotosUploaded && styles.imagesCountTextDone,
                  ]}
                >
                  {`${uploadedVehiclePhotoCount}/${VEHICLE_IMAGE_SLOTS.length} Uploaded`}
                </Text>
              </View>
            </View>
            <Text style={styles.vehicleImagesSub}>
              Upload clear photos of Front, Side, and Rear views (JPG / PNG, max 10 MB).
            </Text>

            <View style={styles.vehicleImagesGrid}>
              {VEHICLE_IMAGE_SLOTS.map((slot) => {
                const uploaded = vehicle.vehicleImages[slot.key];
                const showMissing = Boolean(errors.vehicleImages) && !uploaded;
                return (
                  <View
                    key={slot.key}
                    style={[
                      styles.vehiclePhotoTile,
                      uploaded && styles.vehiclePhotoTileUploaded,
                      showMissing && styles.vehiclePhotoTileError,
                    ]}
                  >
                    <Pressable
                      onPress={() => handlePickVehicleImage(slot)}
                      accessibilityRole="button"
                      accessibilityLabel={
                        uploaded
                          ? `Replace ${slot.label} vehicle image`
                          : `Upload ${slot.label} vehicle image`
                      }
                      style={({ pressed }) => [
                        styles.vehiclePhotoTilePress,
                        pressed && styles.pressed,
                      ]}
                    >
                      {uploaded ? (
                        <View style={styles.vehiclePreviewWrap}>
                          <Image
                            source={{ uri: uploaded.uri }}
                            style={styles.vehiclePreviewImage}
                            resizeMode="cover"
                          />
                          <View style={styles.vehicleDoneBadge}>
                            <Ionicons
                              name="checkmark"
                              size={11}
                              color={COLORS.white}
                            />
                          </View>
                        </View>
                      ) : (
                        <View
                          style={[
                            styles.vehicleCameraBox,
                            showMissing && styles.vehicleCameraBoxError,
                          ]}
                        >
                          <Ionicons
                            name="camera-outline"
                            size={20}
                            color={
                              showMissing
                                ? COLORS.dangerRed
                                : COLORS.brandGoldText
                            }
                          />
                        </View>
                      )}

                      <Text style={styles.vehiclePhotoLabel} numberOfLines={1}>
                        {slot.label}
                      </Text>
                      <Text
                        style={[
                          styles.vehiclePhotoHint,
                          uploaded && styles.vehiclePhotoHintUploaded,
                          showMissing && styles.vehiclePhotoHintError,
                        ]}
                        numberOfLines={1}
                      >
                        {uploaded
                          ? formatFileSize(uploaded.sizeBytes)
                          : slot.hint}
                      </Text>
                      <View
                        style={[
                          styles.vehicleActionChip,
                          uploaded && styles.vehicleActionChipReplace,
                        ]}
                      >
                        <Text
                          style={[
                            styles.vehicleActionChipText,
                            uploaded && styles.vehicleActionChipReplaceText,
                          ]}
                        >
                          {uploaded ? 'Replace' : 'Upload'}
                        </Text>
                      </View>
                    </Pressable>

                    {uploaded ? (
                      <Pressable
                        onPress={() => setVehicleImage(slot.key, null)}
                        hitSlop={8}
                        accessibilityRole="button"
                        accessibilityLabel={`Remove ${slot.label} vehicle image`}
                        style={styles.removePhotoBtn}
                      >
                        <Ionicons
                          name="close"
                          size={12}
                          color={COLORS.textMuted}
                        />
                      </Pressable>
                    ) : null}
                  </View>
                );
              })}
            </View>

            {errors.vehicleImages ? (
              <Text style={styles.errorText}>{errors.vehicleImages}</Text>
            ) : null}
          </View>
        </View>

        {errors.contactVerification ? (
          <View style={styles.verificationErrBox}>
            <Ionicons name="alert-circle-outline" size={16} color={COLORS.dangerRed} />
            <Text style={styles.verificationErrText}>{errors.contactVerification}</Text>
            <Pressable
              onPress={() => navigation.navigate('RiderProfileSetup')}
              hitSlop={6}
            >
              <Text style={styles.verificationErrLink}>Verify Now</Text>
            </Pressable>
          </View>
        ) : null}

        <View style={styles.assuranceCard}>
          <Ionicons name="shield-checkmark" size={18} color={COLORS.successGreen} />
          <Text style={styles.assuranceText}>
            Your application enters manual verification after submission. All IDs & registration numbers are masked in status views.
          </Text>
        </View>
        {errors.notice ? <Text style={styles.errorText}>{errors.notice}</Text> : null}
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
          label={submitting ? 'Submitting...' : 'Submit Application'}
          onPress={() => {
            void handleSubmit();
          }}
          disabled={submitting}
          rightIcon={
            <Ionicons name="checkmark-circle" size={18} color={COLORS.textPrimary} />
          }
          style={styles.submitActionBtn}
          textStyle={styles.submitActionText}
        />
      </View>

      {/* Vehicle Type Picker Modal */}
      <MobileFrameModal
        visible={typeModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setTypeModalOpen(false)}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setTypeModalOpen(false)}
        >
          <Pressable style={styles.modalSheet} onPress={() => undefined}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Select Vehicle Category</Text>
              <Pressable onPress={() => setTypeModalOpen(false)} hitSlop={8}>
                <Ionicons name="close" size={20} color={COLORS.textPrimary} />
              </Pressable>
            </View>
            {RIDER_VEHICLE_CATEGORIES.map((item) => {
              const active = item.id === vehicle.vehicleType;
              return (
                <Pressable
                  key={item.id}
                  onPress={() => {
                    updateVehicle({ vehicleType: item.id });
                    if (errors.vehicleType) {
                      setErrors((p) => ({ ...p, vehicleType: null }));
                    }
                    setTypeModalOpen(false);
                  }}
                  style={[styles.modalRow, active && styles.modalRowActive]}
                >
                  <View style={styles.modalIconBox}>
                    <Ionicons
                      name={item.icon}
                      size={18}
                      color={COLORS.brandGoldText}
                    />
                  </View>
                  <View style={styles.modalTextCol}>
                    <Text style={styles.modalRowTitle}>{item.label}</Text>
                    <Text style={styles.modalRowSub}>{item.desc}</Text>
                  </View>
                  {active ? (
                    <Ionicons
                      name="checkmark-circle"
                      size={19}
                      color={COLORS.brandGoldText}
                    />
                  ) : null}
                </Pressable>
              );
            })}
          </Pressable>
        </Pressable>
      </MobileFrameModal>

      {/* Manufacturing Year Picker Modal */}
      <MobileFrameModal
        visible={yearModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setYearModalOpen(false)}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setYearModalOpen(false)}
        >
          <Pressable style={styles.modalSheet} onPress={() => undefined}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Manufacturing Year</Text>
              <Pressable onPress={() => setYearModalOpen(false)} hitSlop={8}>
                <Ionicons name="close" size={20} color={COLORS.textPrimary} />
              </Pressable>
            </View>
            <ScrollView style={styles.yearScroll} showsVerticalScrollIndicator={false}>
              <View style={styles.yearGrid}>
                {years.map((yr) => {
                  const active = yr === vehicle.manufacturingYear;
                  return (
                    <Pressable
                      key={yr}
                      onPress={() => {
                        updateVehicle({ manufacturingYear: yr });
                        if (errors.manufacturingYear) {
                          setErrors((p) => ({ ...p, manufacturingYear: null }));
                        }
                        setYearModalOpen(false);
                      }}
                      style={[styles.yearCell, active && styles.yearCellActive]}
                    >
                      <Text
                        style={[
                          styles.yearCellText,
                          active && styles.yearCellTextActive,
                        ]}
                      >
                        {yr}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </ScrollView>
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
  finalNoticeBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.creamTag,
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: RADII.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: 10,
  },
  finalNoticeText: {
    flex: 1,
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 12.5,
    lineHeight: 18,
    color: COLORS.brandGoldText,
  },
  formStack: {
    gap: SPACING.md,
  },
  fieldGroup: {
    width: '100%',
  },
  fieldLabel: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 13,
    lineHeight: 18,
    color: COLORS.textSecondary,
    marginBottom: 6,
  },
  dropdownBox: {
    minHeight: 58,
    backgroundColor: COLORS.canvasLight,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    borderRadius: RADII.md,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACING.lg,
    gap: SPACING.md,
  },
  dropdownError: {
    borderColor: COLORS.dangerRed,
  },
  dropdownValueWrap: {
    flex: 1,
    gap: 1,
  },
  dropdownValue: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 15,
    color: COLORS.textPrimary,
  },
  dropdownSub: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 11.5,
    color: COLORS.textMuted,
  },
  splitRow: {
    flexDirection: 'row',
    gap: SPACING.md,
  },
  halfCol: {
    flex: 1,
  },
  yearDropdownBox: {
    minHeight: 54,
    backgroundColor: COLORS.canvasLight,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    borderRadius: RADII.md,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACING.md,
    gap: SPACING.sm,
  },
  yearValue: {
    flex: 1,
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 15,
    color: COLORS.textPrimary,
  },
  vehicleImagesHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  imagesCountPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: RADII.pill,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  imagesCountPillDone: {
    backgroundColor: '#F0FDF4',
    borderColor: '#BBF7D0',
  },
  imagesCountText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 11,
    color: COLORS.brandGoldText,
  },
  imagesCountTextDone: {
    color: COLORS.successGreen,
  },
  vehicleImagesSub: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 12,
    lineHeight: 17,
    color: COLORS.textMuted,
  },
  vehicleImagesGrid: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginTop: 4,
  },
  vehiclePhotoTile: {
    flex: 1,
    position: 'relative',
    backgroundColor: '#FFFDF5',
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#E5D399',
    borderRadius: 14,
  },
  vehiclePhotoTileUploaded: {
    backgroundColor: '#F0FDF4',
    borderStyle: 'solid',
    borderColor: '#86EFAC',
  },
  vehiclePhotoTileError: {
    backgroundColor: '#FEF2F2',
    borderColor: COLORS.dangerRed,
  },
  vehiclePhotoTilePress: {
    alignItems: 'center',
    paddingVertical: SPACING.md,
    paddingHorizontal: SPACING.xs,
    gap: 5,
  },
  vehiclePreviewWrap: {
    width: 56,
    height: 44,
    borderRadius: 10,
    overflow: 'hidden',
    position: 'relative',
    borderWidth: 1,
    borderColor: '#86EFAC',
    backgroundColor: COLORS.white,
  },
  vehiclePreviewImage: {
    width: '100%',
    height: '100%',
  },
  vehicleDoneBadge: {
    position: 'absolute',
    right: 3,
    bottom: 3,
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: COLORS.successGreen,
    alignItems: 'center',
    justifyContent: 'center',
  },
  vehicleCameraBox: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#FEF3C7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  vehicleCameraBoxError: {
    backgroundColor: '#FEE2E2',
  },
  vehiclePhotoLabel: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 11.5,
    color: COLORS.textPrimary,
    textAlign: 'center',
  },
  vehiclePhotoHint: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 10,
    color: COLORS.textMuted,
    textAlign: 'center',
  },
  vehiclePhotoHintUploaded: {
    color: '#166534',
  },
  vehiclePhotoHintError: {
    color: COLORS.dangerRed,
  },
  vehicleActionChip: {
    backgroundColor: COLORS.brandYellow,
    borderRadius: RADII.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
    marginTop: 2,
  },
  vehicleActionChipReplace: {
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: '#BBF7D0',
  },
  vehicleActionChipText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 10.5,
    color: COLORS.textPrimary,
  },
  vehicleActionChipReplaceText: {
    color: '#166534',
  },
  removePhotoBtn: {
    position: 'absolute',
    top: 5,
    right: 5,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorText: {
    marginTop: 4,
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 12,
    lineHeight: 16,
    color: COLORS.dangerRed,
  },
  assuranceCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: '#F0FDF4',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    borderRadius: RADII.md,
    padding: SPACING.md,
    marginTop: 4,
  },
  assuranceText: {
    flex: 1,
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 12,
    lineHeight: 18,
    color: '#166534',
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
  submitActionBtn: {
    flex: 2,
    minHeight: 52,
    borderRadius: 14,
  },
  submitActionText: {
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
    maxWidth: 380,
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
  modalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    paddingVertical: 10,
    paddingHorizontal: SPACING.md,
    borderRadius: RADII.md,
  },
  modalRowActive: {
    backgroundColor: COLORS.creamTag,
  },
  modalIconBox: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: '#FFFDF5',
    borderWidth: 1,
    borderColor: '#FDE68A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalTextCol: {
    flex: 1,
    gap: 1,
  },
  modalRowTitle: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 14,
    color: COLORS.textPrimary,
  },
  modalRowSub: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 11.5,
    color: COLORS.textMuted,
  },
  yearScroll: {
    maxHeight: 240,
  },
  yearGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  yearCell: {
    width: '30%',
    flexGrow: 1,
    paddingVertical: 10,
    borderRadius: RADII.sm,
    backgroundColor: '#F9F9FA',
    alignItems: 'center',
  },
  yearCellActive: {
    backgroundColor: COLORS.brandYellow,
  },
  yearCellText: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 14,
    color: COLORS.textPrimary,
  },
  yearCellTextActive: {
    fontFamily: FONT_FAMILIES.poppinsBold,
  },
  verificationErrBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: RADII.md,
    padding: SPACING.md,
  },
  verificationErrText: {
    flex: 1,
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 12,
    lineHeight: 17,
    color: COLORS.dangerRed,
  },
  verificationErrLink: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 12,
    color: COLORS.brandGoldText,
  },
});
