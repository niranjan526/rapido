import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';

import {
  AppHeader,
  PrimaryButton,
  ScreenContainer,
  StatusBadge,
  TextField,
} from '@/components';
import { COLORS, FONT_FAMILIES, RADII, SPACING } from '@/constants/theme';
import { useRiderProfile } from '@/hooks/RiderProfileContext';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { SHADOWS } from '@/styles/shadows';
import type { RootStackParamList, VehicleId } from '@/types';

type Props = NativeStackScreenProps<RootStackParamList, 'RiderVehicleInfo'>;

const VEHICLE_TYPES: { id: VehicleId; label: string }[] = [
  { id: 'bike', label: 'Bike' },
  { id: 'bike_lite', label: 'Bike Lite' },
  { id: 'auto', label: 'Auto' },
  { id: 'car', label: 'Cab' },
];

export function RiderVehicleInfoScreen({ navigation }: Props) {
  const { horizontalPadding } = useResponsiveLayout();
  const { vehicle, services, toggleService, updateVehicle } = useRiderProfile();

  const [vehicleType, setVehicleType] = useState<VehicleId>(vehicle.vehicleType);
  const [vehicleMake, setVehicleMake] = useState(vehicle.vehicleMake);
  const [vehicleModel, setVehicleModel] = useState(vehicle.vehicleModel);
  const [vehicleNumber, setVehicleNumber] = useState(vehicle.vehicleNumber);
  const [vehicleColor, setVehicleColor] = useState(vehicle.vehicleColor);
  const [vehicleYear, setVehicleYear] = useState(vehicle.vehicleYear);
  const [operatingZone, setOperatingZone] = useState(vehicle.operatingZone);
  const [saved, setSaved] = useState(false);

  const handleSave = () => {
    const typeLabel =
      VEHICLE_TYPES.find((v) => v.id === vehicleType)?.label ?? vehicle.vehicleLabel;
    updateVehicle({
      vehicleType,
      vehicleLabel: typeLabel,
      vehicleMake: vehicleMake.trim() || vehicle.vehicleMake,
      vehicleModel: vehicleModel.trim() || vehicle.vehicleModel,
      vehicleNumber: vehicleNumber.trim().toUpperCase() || vehicle.vehicleNumber,
      vehicleColor: vehicleColor.trim() || vehicle.vehicleColor,
      vehicleYear: vehicleYear.trim() || vehicle.vehicleYear,
      operatingZone: operatingZone.trim() || vehicle.operatingZone,
    });
    setSaved(true);
    setTimeout(() => setSaved(false), 1800);
  };

  return (
    <ScreenContainer
      scrollable
      keyboardAvoiding
      backgroundColor="#F7F7F5"
      edges={['top', 'bottom']}
    >
      <AppHeader
        title="Vehicle & Services"
        onBackPress={() => navigation.goBack()}
        backgroundColor={COLORS.white}
        showBottomBorder
      />

      <View style={[styles.content, { paddingHorizontal: horizontalPadding }]}>
        <View style={styles.summaryCard}>
          <View style={styles.iconCircle}>
            <Ionicons name="bicycle" size={26} color={COLORS.textPrimary} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.vehTitle}>{`${vehicle.vehicleMake} ${vehicle.vehicleModel}`}</Text>
            <Text style={styles.vehSub}>{`${vehicle.vehicleNumber} • ${vehicle.vehicleColor}`}</Text>
          </View>
          <StatusBadge label={`RC ${vehicle.rcStatus}`} variant="promo" />
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Vehicle Category</Text>
          <View style={styles.typeRow}>
            {VEHICLE_TYPES.map((item) => {
              const active = vehicleType === item.id;
              return (
                <Pressable
                  key={item.id}
                  onPress={() => setVehicleType(item.id)}
                  style={[styles.typeChip, active && styles.typeChipActive]}
                >
                  <Text style={[styles.typeText, active && styles.typeTextActive]}>
                    {item.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <TextField
            label="Make"
            value={vehicleMake}
            onChangeText={setVehicleMake}
            placeholder="Honda"
          />
          <TextField
            label="Model"
            value={vehicleModel}
            onChangeText={setVehicleModel}
            placeholder="Activa 6G"
          />
          <TextField
            label="Registration Plate Number"
            value={vehicleNumber}
            onChangeText={setVehicleNumber}
            autoCapitalize="characters"
            placeholder="TS 09 AB 1234"
          />
          <TextField
            label="Color"
            value={vehicleColor}
            onChangeText={setVehicleColor}
            placeholder="Matte Black"
          />
          <TextField
            label="Manufacturing Year"
            value={vehicleYear}
            onChangeText={setVehicleYear}
            keyboardType="number-pad"
            placeholder="2024"
          />
          <TextField
            label="Operating Zone"
            value={operatingZone}
            onChangeText={setOperatingZone}
            placeholder="Hyderabad • Hitech City Hub"
          />

          <View style={styles.metaStrip}>
            <Text style={styles.metaKey}>Insurance Policy</Text>
            <Text style={styles.metaVal}>
              {`${vehicle.insurancePolicy} • Valid till ${vehicle.insuranceValidUntil}`}
            </Text>
          </View>

          {saved ? <Text style={styles.savedNote}>Vehicle details updated.</Text> : null}

          <PrimaryButton label="Save Vehicle Info" onPress={handleSave} />
        </View>

        {/* Active Service Categories */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Service Activation</Text>
          {services.map((svc) => (
            <View key={svc.id} style={styles.svcRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.svcName}>{svc.name}</Text>
                <Text style={styles.svcDesc}>{svc.description}</Text>
              </View>
              <Switch
                value={svc.enabled}
                disabled={svc.locked}
                onValueChange={() => toggleService(svc.id)}
                trackColor={{ false: '#CBD5E1', true: COLORS.brandYellow }}
                thumbColor={COLORS.textPrimary}
              />
            </View>
          ))}
        </View>
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: SPACING.lg, paddingBottom: SPACING.xxl, gap: SPACING.md },
  summaryCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: COLORS.textPrimary,
    borderRadius: RADII.lg,
    padding: SPACING.lg,
  },
  iconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: COLORS.brandYellow,
    alignItems: 'center',
    justifyContent: 'center',
  },
  vehTitle: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 16, color: COLORS.white },
  vehSub: { fontFamily: FONT_FAMILIES.poppinsRegular, fontSize: 12, color: '#D1D5DB', marginTop: 2 },
  card: {
    backgroundColor: COLORS.white,
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    padding: SPACING.lg,
    gap: SPACING.md,
    ...SHADOWS.cardSoft,
  },
  sectionTitle: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 15, color: COLORS.textPrimary },
  typeRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  typeChip: {
    backgroundColor: COLORS.surfaceMuted,
    borderRadius: RADII.pill,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  typeChipActive: { backgroundColor: COLORS.brandYellow },
  typeText: { fontFamily: FONT_FAMILIES.poppinsSemiBold, fontSize: 12, color: COLORS.textMuted },
  typeTextActive: { color: COLORS.textPrimary },
  metaStrip: {
    backgroundColor: COLORS.creamTag,
    borderRadius: RADII.md,
    padding: SPACING.md,
    gap: 2,
  },
  metaKey: { fontFamily: FONT_FAMILIES.poppinsBold, fontSize: 11, color: COLORS.brandGoldText },
  metaVal: { fontFamily: FONT_FAMILIES.poppinsMedium, fontSize: 12, color: COLORS.textPrimary },
  savedNote: { fontFamily: FONT_FAMILIES.poppinsMedium, fontSize: 12.5, color: COLORS.successGreen },
  svcRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderSubtle,
  },
  svcName: { fontFamily: FONT_FAMILIES.poppinsSemiBold, fontSize: 13.5, color: COLORS.textPrimary },
  svcDesc: { fontFamily: FONT_FAMILIES.poppinsRegular, fontSize: 11.5, color: COLORS.textMuted },
});
