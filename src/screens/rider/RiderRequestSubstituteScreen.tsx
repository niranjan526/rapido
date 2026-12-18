import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import {
  AppHeader,
  BottomSheetModal,
  PrimaryButton,
  ScreenContainer,
  StatusBadge,
} from '@/components';
import { COLORS, FONT_FAMILIES, RADII, SPACING } from '@/constants/theme';
import {
  type EligibleColleagueRider,
  type RiderRideItem,
  useRiderState,
} from '@/hooks/RiderContext';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { SHADOWS } from '@/styles/shadows';
import type { RootStackParamList } from '@/types';

type Props = NativeStackScreenProps<RootStackParamList, 'RiderRequestSubstitute'>;

const UNAVAILABLE_DATES = [
  'Today — Remaining Shift',
  'Tomorrow — Full Day',
  'Next 2 Days',
] as const;

const REASONS = [
  { key: 'Vehicle Issue', sub: 'Breakdown or maintenance', icon: 'bicycle' as const },
  { key: 'Health Issue', sub: 'Unwell or emergency', icon: 'medkit-outline' as const },
  { key: 'Personal Work', sub: 'Prior commitment', icon: 'briefcase-outline' as const },
  { key: 'Other', sub: 'Custom circumstance', icon: 'ellipsis-horizontal' as const },
] as const;

export function RiderRequestSubstituteScreen({ navigation, route }: Props) {
  const { horizontalPadding } = useResponsiveLayout();
  const {
    rides,
    eligibleColleagues,
    isSyncing,
    requestPassReassignment,
  } = useRiderState();
  const ride = rides.find((item) => item.id === route.params.rideId);

  const [unavailableDate, setUnavailableDate] = useState<string>(UNAVAILABLE_DATES[0]);
  const [reason, setReason] = useState<string>(REASONS[0].key);
  const [mode, setMode] = useState<'dispatcher' | 'colleague'>('dispatcher');
  const [selectedColleague, setSelectedColleague] =
    useState<EligibleColleagueRider | null>(eligibleColleagues[0] ?? null);
  const [colleagueModalOpen, setColleagueModalOpen] = useState(false);
  const [note, setNote] = useState('');
  const [reassignedRide, setReassignedRide] = useState<RiderRideItem | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  if (!ride) {
    return (
      <ScreenContainer backgroundColor="#F7F7F5" edges={['top', 'bottom']}>
        <AppHeader
          title="Report Unavailable"
          onBackPress={() => navigation.goBack()}
          backgroundColor={COLORS.white}
          showBottomBorder
        />
        <View style={[styles.emptyWrap, { paddingHorizontal: horizontalPadding }]}>
          <Text style={styles.emptyTitle}>Pass booking not found</Text>
          <PrimaryButton label="Go Back" onPress={() => navigation.goBack()} />
        </View>
      </ScreenContainer>
    );
  }

  const handleSubmit = async () => {
    if (mode === 'colleague' && !selectedColleague) {
      setSubmitError('Select an eligible colleague or use dispatcher reassignment.');
      return;
    }
    const res = await requestPassReassignment({
      rideId: ride.id,
      unavailableDate,
      reason,
      mode,
      targetRiderId: mode === 'colleague' ? selectedColleague?.id : undefined,
      targetRiderName:
        mode === 'colleague' && selectedColleague
          ? `${selectedColleague.name} (${selectedColleague.vehicle})`
          : undefined,
      note,
    });

    if (!res.ok || !res.data) {
      setSubmitError(
        res.error ?? 'Unable to reassign booking. Live dispatch backend required.'
      );
      return;
    }

    setSubmitError(null);
    setReassignedRide(res.data);
  };

  if (reassignedRide) {
    return (
      <ScreenContainer scrollable backgroundColor="#F7F7F5" edges={['top', 'bottom']}>
        <AppHeader
          title="Reassignment Confirmed"
          onBackPress={() => navigation.goBack()}
          backgroundColor={COLORS.white}
          showBottomBorder
        />

        <View style={[styles.content, { paddingHorizontal: horizontalPadding }]}>
          <View style={styles.confirmCard}>
            <View style={styles.successCircle}>
              <Ionicons name="checkmark-circle" size={44} color={COLORS.successGreen} />
            </View>
            <Text style={styles.confirmTitle}>Driver Reassigned</Text>
            <StatusBadge label="Single Active Rider Enforced" variant="promo" />
            <Text style={styles.confirmSub}>
              {`Booking ${reassignedRide.id} has been reassigned. Customer ${reassignedRide.customerName} and the new rider have been notified (local simulation; live dispatch pending Stage 6).`}
            </Text>

            <View style={styles.detailBox}>
              <View style={styles.detailRow}>
                <Text style={styles.detailKey}>Newly Assigned Rider</Text>
                <Text style={styles.detailVal}>{reassignedRide.assignedRiderName}</Text>
              </View>
              <View style={styles.detailRow}>
                <Text style={styles.detailKey}>Unavailability Window</Text>
                <Text style={styles.detailVal}>{unavailableDate}</Text>
              </View>
              <View style={styles.detailRow}>
                <Text style={styles.detailKey}>Pass Validity Preserved</Text>
                <Text style={styles.detailVal}>
                  {`${reassignedRide.passValidUntilIso ?? 'Active'} • ${reassignedRide.passRidesRemaining ?? '—'} rides left`}
                </Text>
              </View>
            </View>

            <PrimaryButton
              label="View Updated Booking"
              onPress={() =>
                navigation.replace('RiderRideDetail', { rideId: reassignedRide.id })
              }
              style={{ width: '100%' }}
            />
            <PrimaryButton
              label="Back to Dashboard"
              variant="secondary"
              onPress={() => navigation.popToTop()}
              style={{ width: '100%' }}
            />
          </View>
        </View>
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer
      scrollable
      keyboardAvoiding
      backgroundColor="#F7F7F5"
      edges={['top', 'bottom']}
    >
      <AppHeader
        title="Report Unavailable"
        onBackPress={() => navigation.goBack()}
        backgroundColor={COLORS.white}
        showBottomBorder
      />

      <View style={[styles.content, { paddingHorizontal: horizontalPadding }]}>
        {/* Pass Preservation Notice */}
        <View style={styles.passBanner}>
          <Ionicons name="shield-checkmark-outline" size={20} color={COLORS.brandGoldText} />
          <View style={{ flex: 1 }}>
            <Text style={styles.passBannerTitle}>
              {`${ride.passTitle || 'Ultra Pass'} • ${ride.id}`}
            </Text>
            <Text style={styles.passBannerSub}>
              {`Customer ${ride.customerName}'s pass validity (${ride.passValidUntilIso ?? 'Active'}) and remaining rides (${ride.passRidesRemaining ?? '—'}) stay preserved during reassignment.`}
            </Text>
          </View>
        </View>

        {/* Unavailable Window */}
        <Text style={styles.sectionTitle}>Unavailable Window</Text>
        <View style={styles.chipCol}>
          {UNAVAILABLE_DATES.map((item) => {
            const active = unavailableDate === item;
            return (
              <Pressable
                key={item}
                onPress={() => setUnavailableDate(item)}
                style={[styles.dateOption, active && styles.dateOptionActive]}
              >
                <Ionicons
                  name="calendar-outline"
                  size={16}
                  color={active ? COLORS.textPrimary : COLORS.textMuted}
                />
                <Text style={[styles.dateOptionText, active && styles.dateOptionTextActive]}>
                  {item}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Reason */}
        <Text style={styles.sectionTitle}>Reason for Unavailability</Text>
        <View style={styles.reasonGrid}>
          {REASONS.map((item) => {
            const active = reason === item.key;
            return (
              <Pressable
                key={item.key}
                onPress={() => setReason(item.key)}
                style={[styles.reasonCard, active && styles.reasonCardActive]}
              >
                <View style={[styles.reasonIcon, active && { backgroundColor: COLORS.brandYellow }]}>
                  <Ionicons name={item.icon} size={18} color={COLORS.textPrimary} />
                </View>
                <Text style={styles.reasonTitle}>{item.key}</Text>
                <Text style={styles.reasonSub}>{item.sub}</Text>
              </Pressable>
            );
          })}
        </View>

        {/* Reassignment Mode */}
        <Text style={styles.sectionTitle}>Reassignment Method</Text>
        <Pressable
          onPress={() => setMode('dispatcher')}
          style={[styles.modeCard, mode === 'dispatcher' && styles.modeCardActive]}
        >
          <View style={styles.modeHead}>
            <Ionicons name="headset-outline" size={20} color={COLORS.textPrimary} />
            <View style={{ flex: 1 }}>
              <Text style={styles.modeTitle}>Request Dispatcher Reassignment</Text>
              <Text style={styles.modeSub}>
                Ultra Rapido dispatcher assigns the closest eligible Captain and notifies the customer.
              </Text>
            </View>
            <StatusBadge label="Recommended" variant="upcoming" />
          </View>
        </Pressable>

        <Pressable
          onPress={() => {
            if (eligibleColleagues.length > 0) setMode('colleague');
          }}
          style={[
            styles.modeCard,
            mode === 'colleague' && styles.modeCardActive,
            eligibleColleagues.length === 0 && { opacity: 0.6 },
          ]}
        >
          <View style={styles.modeHead}>
            <Ionicons name="swap-horizontal-outline" size={20} color={COLORS.textPrimary} />
            <View style={{ flex: 1 }}>
              <Text style={styles.modeTitle}>Handover to Eligible Colleague</Text>
              <Text style={styles.modeSub}>
                Select an eligible verified rider for dispatcher-approved handover.
              </Text>
            </View>
          </View>

          {selectedColleague ? (
            <View style={styles.colleagueRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.colName}>{selectedColleague.name}</Text>
                <Text style={styles.colMeta}>
                  {`${selectedColleague.vehicle}${selectedColleague.distanceKm !== null ? ` • ${selectedColleague.distanceKm} km away` : ''}${selectedColleague.rating !== null ? ` • ${selectedColleague.rating} ★` : ''}`}
                </Text>
              </View>
              <Pressable
                onPress={() => setColleagueModalOpen(true)}
                style={styles.changeBtn}
              >
                <Text style={styles.changeBtnText}>Change</Text>
              </Pressable>
            </View>
          ) : (
            <Text style={styles.colMeta}>
              No nearby colleague list synced from backend dispatch. Use dispatcher reassignment above.
            </Text>
          )}
        </Pressable>

        {/* Note */}
        <Text style={styles.sectionTitle}>Optional Note</Text>
        <TextInput
          value={note}
          onChangeText={setNote}
          placeholder="Add pickup handover notes for the replacement rider..."
          placeholderTextColor={COLORS.textPlaceholder}
          maxLength={140}
          multiline
          style={styles.noteInput}
        />

        {submitError ? <Text style={styles.errorText}>{submitError}</Text> : null}

        <PrimaryButton
          label="Submit Reassignment Request"
          loading={isSyncing}
          onPress={() => void handleSubmit()}
        />
      </View>

      <BottomSheetModal
        visible={colleagueModalOpen}
        onClose={() => setColleagueModalOpen(false)}
        title="Select Eligible Rider"
      >
        <View style={styles.colList}>
          {eligibleColleagues.map((col) => {
            const active = col.id === selectedColleague?.id;
            return (
              <Pressable
                key={col.id}
                onPress={() => {
                  setSelectedColleague(col);
                  setMode('colleague');
                  setColleagueModalOpen(false);
                }}
                style={[styles.colOption, active && styles.colOptionActive]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.colName}>{col.name}</Text>
                  <Text style={styles.colMeta}>
                    {`${col.vehicle}${col.distanceKm !== null ? ` • ${col.distanceKm} km away` : ''} • ${col.status}`}
                  </Text>
                </View>
                <Ionicons
                  name={active ? 'checkmark-circle' : 'ellipse-outline'}
                  size={20}
                  color={active ? COLORS.successGreen : COLORS.textMuted}
                />
              </Pressable>
            );
          })}
        </View>
      </BottomSheetModal>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: SPACING.lg, paddingBottom: SPACING.xxl, gap: SPACING.md },
  emptyWrap: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: SPACING.md },
  emptyTitle: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 16, color: COLORS.textPrimary },
  passBanner: {
    flexDirection: 'row',
    gap: 10,
    backgroundColor: COLORS.creamTag,
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: RADII.md,
    padding: SPACING.md,
  },
  passBannerTitle: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 13.5, color: COLORS.textPrimary },
  passBannerSub: { fontFamily: FONT_FAMILIES.poppinsRegular, fontSize: 11.5, color: COLORS.textSecondary, marginTop: 2 },
  sectionTitle: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 14.5, color: COLORS.textPrimary, marginTop: 4 },
  chipCol: { gap: 8 },
  dateOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    borderRadius: RADII.md,
    padding: SPACING.md,
  },
  dateOptionActive: { backgroundColor: COLORS.creamTag, borderColor: COLORS.brandYellow },
  dateOptionText: { fontFamily: FONT_FAMILIES.poppinsMedium, fontSize: 13, color: COLORS.textMuted },
  dateOptionTextActive: { fontFamily: FONT_FAMILIES.poppinsBold, color: COLORS.textPrimary },
  reasonGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  reasonCard: {
    width: '48%',
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    borderRadius: RADII.md,
    padding: SPACING.md,
    gap: 4,
  },
  reasonCardActive: { backgroundColor: COLORS.creamTag, borderColor: COLORS.brandYellow },
  reasonIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: COLORS.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reasonTitle: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 13, color: COLORS.textPrimary, marginTop: 4 },
  reasonSub: { fontFamily: FONT_FAMILIES.poppinsRegular, fontSize: 11, color: COLORS.textMuted },
  modeCard: {
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    borderRadius: RADII.md,
    padding: SPACING.md,
    gap: 10,
  },
  modeCardActive: { backgroundColor: COLORS.creamTag, borderColor: COLORS.brandYellow },
  modeHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  modeTitle: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 13.5, color: COLORS.textPrimary },
  modeSub: { fontFamily: FONT_FAMILIES.poppinsRegular, fontSize: 11.5, color: COLORS.textMuted, marginTop: 2 },
  colleagueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.white,
    borderRadius: RADII.sm,
    padding: SPACING.sm,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
  },
  colName: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 13, color: COLORS.textPrimary },
  colMeta: { fontFamily: FONT_FAMILIES.poppinsRegular, fontSize: 11, color: COLORS.textMuted },
  changeBtn: {
    backgroundColor: COLORS.surfaceMuted,
    borderRadius: RADII.sm,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  changeBtnText: { fontFamily: FONT_FAMILIES.poppinsSemiBold, fontSize: 11.5, color: COLORS.textPrimary },
  noteInput: {
    minHeight: 80,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    borderRadius: RADII.md,
    padding: SPACING.md,
    textAlignVertical: 'top',
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 13,
    color: COLORS.textPrimary,
  },
  errorText: { fontFamily: FONT_FAMILIES.poppinsMedium, fontSize: 12.5, color: COLORS.dangerRed },
  confirmCard: {
    alignItems: 'center',
    backgroundColor: COLORS.white,
    borderRadius: RADII.xl,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    padding: SPACING.xl,
    gap: SPACING.md,
    ...SHADOWS.card,
  },
  successCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: '#ECFDF5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmTitle: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 20, color: COLORS.textPrimary },
  confirmSub: { fontFamily: FONT_FAMILIES.poppinsRegular, fontSize: 12.5, color: COLORS.textMuted, textAlign: 'center', lineHeight: 18 },
  detailBox: {
    width: '100%',
    backgroundColor: COLORS.canvasSoft,
    borderRadius: RADII.md,
    padding: SPACING.md,
    gap: 8,
  },
  detailRow: { gap: 2 },
  detailKey: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 10.5, color: COLORS.textMuted },
  detailVal: { fontFamily: FONT_FAMILIES.poppinsSemiBold, fontSize: 13, color: COLORS.textPrimary },
  colList: { gap: SPACING.sm },
  colOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: SPACING.md,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
  },
  colOptionActive: { backgroundColor: COLORS.creamTag, borderColor: COLORS.brandYellow },
});
