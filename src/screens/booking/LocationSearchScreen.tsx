import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useState } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import {
  AppHeader,
  PrimaryButton,
  ScreenContainer,
  SectionCard,
} from '@/components';
import { RECENT_LOCATIONS } from '@/constants/rideCatalog';
import { COLORS, FONT_FAMILIES, RADII, SPACING } from '@/constants/theme';
import { useBookingState } from '@/hooks/BookingContext';
import type { RootStackParamList } from '@/types';

type Props = NativeStackScreenProps<RootStackParamList, 'LocationSearch'>;

/**
 * Pickup / Stop / Drop planner matching Figma `Location-1` (`912:105`) and `Location-2` (`912:174`).
 */
export function LocationSearchScreen({ navigation, route }: Props) {
  const {
    pickupAddress,
    dropAddress,
    stops,
    savedPlaces,
    setPickupAddress,
    setDropAddress,
    setStops,
  } = useBookingState();

  const [activeField, setActiveField] = useState<'pickup' | 'drop' | number>(
    route.params?.focusField ?? 'drop'
  );
  const [riderMode, setRiderMode] = useState<'For me' | 'Someone else'>('For me');
  const [error, setError] = useState<string | null>(null);

  const handleAddStop = () => {
    if (stops.length >= 2) return;
    const nextStops = [...stops, ''];
    setStops(nextStops);
    setActiveField(nextStops.length - 1);
  };

  const handleRemoveStop = (index: number) => {
    setStops(stops.filter((_, i) => i !== index));
    setActiveField('drop');
  };

  const handleUpdateStop = (index: number, value: string) => {
    setStops(stops.map((item, i) => (i === index ? value : item)));
  };

  const handleSelectSuggestion = (address: string) => {
    setError(null);
    if (activeField === 'pickup') {
      setPickupAddress(address);
      setActiveField('drop');
    } else if (typeof activeField === 'number') {
      handleUpdateStop(activeField, address);
      setActiveField('drop');
    } else {
      setDropAddress(address);
    }
  };

  const handleContinue = () => {
    if (!pickupAddress.trim()) {
      setError('Please enter a pickup location.');
      return;
    }
    if (!dropAddress.trim()) {
      setError('Please enter or select a drop location.');
      return;
    }
    setError(null);
    navigation.navigate('VehicleSelection', {
      pickupAddress: pickupAddress.trim(),
      dropAddress: dropAddress.trim(),
      stops: stops.map((s) => s.trim()).filter(Boolean),
    });
  };

  const suggestions = [...savedPlaces, ...RECENT_LOCATIONS];

  return (
    <ScreenContainer scrollable keyboardAvoiding backgroundColor={COLORS.canvasLight}>
      <AppHeader
        variant="back"
        title="Drop"
        onBackPress={() => navigation.goBack()}
        rightElement={
          <Pressable
            onPress={() =>
              setRiderMode((prev) =>
                prev === 'For me' ? 'Someone else' : 'For me'
              )
            }
            style={styles.forMePill}
          >
            <Text style={styles.forMeText}>{riderMode}</Text>
            <Ionicons name="chevron-down" size={14} color={COLORS.textPrimary} />
          </Pressable>
        }
      />

      <View style={styles.content}>
        <SectionCard style={styles.inputCard}>
          <View style={styles.routeRow}>
            <View style={styles.markersColumn}>
              <View style={styles.pickupDot} />
              <View style={styles.dashedConnector} />
              {stops.map((_, idx) => (
                <React.Fragment key={idx}>
                  <View style={styles.stopDiamond} />
                  <View style={styles.dashedConnector} />
                </React.Fragment>
              ))}
              <View style={styles.dropDot} />
            </View>

            <View style={styles.fieldsColumn}>
              <View style={styles.fieldLine}>
                <TextInput
                  value={pickupAddress}
                  onChangeText={setPickupAddress}
                  onFocus={() => setActiveField('pickup')}
                  placeholder="Pickup location"
                  placeholderTextColor={COLORS.textPlaceholder}
                  style={styles.textInput}
                />
              </View>

              {stops.map((stopValue, idx) => (
                <View key={idx} style={styles.fieldLine}>
                  <TextInput
                    value={stopValue}
                    onChangeText={(text) => handleUpdateStop(idx, text)}
                    onFocus={() => setActiveField(idx)}
                    placeholder={`Stop ${idx + 1}`}
                    placeholderTextColor={COLORS.textPlaceholder}
                    style={styles.textInput}
                  />
                  <Pressable
                    onPress={() => handleRemoveStop(idx)}
                    hitSlop={8}
                    accessibilityLabel={`Remove stop ${idx + 1}`}
                  >
                    <Ionicons name="close" size={18} color={COLORS.textMuted} />
                  </Pressable>
                </View>
              ))}

              <View style={[styles.fieldLine, styles.dropFieldLine]}>
                <TextInput
                  value={dropAddress}
                  onChangeText={(text) => {
                    setDropAddress(text);
                    if (error) setError(null);
                  }}
                  onFocus={() => setActiveField('drop')}
                  placeholder="Drop location"
                  placeholderTextColor={COLORS.textPlaceholder}
                  style={styles.textInput}
                  autoFocus={activeField === 'drop'}
                />
              </View>
            </View>
          </View>
        </SectionCard>

        {error ? <Text style={styles.errorText}>{error}</Text> : null}

        {/* Quick Action Pills */}
        <View style={styles.pillsRow}>
          <Pressable
            onPress={() =>
              navigation.navigate('SelectOnMap', {
                field: activeField === 'pickup' ? 'pickup' : 'drop',
                initialAddress:
                  activeField === 'pickup' ? pickupAddress : dropAddress,
              })
            }
            style={({ pressed }) => [styles.actionPill, pressed && styles.pressed]}
          >
            <Ionicons name="location-outline" size={16} color={COLORS.textPrimary} />
            <Text style={styles.actionPillText}>Select on map</Text>
          </Pressable>

          {stops.length < 2 ? (
            <Pressable
              onPress={handleAddStop}
              style={({ pressed }) => [styles.actionPill, pressed && styles.pressed]}
            >
              <Ionicons name="add" size={16} color={COLORS.textPrimary} />
              <Text style={styles.actionPillText}>Add stop</Text>
            </Pressable>
          ) : null}
        </View>

        {/* Saved & Recent Suggestions */}
        <View style={styles.suggestionsHeader}>
          <Text style={styles.suggestionsTitle}>Saved & Recent Places</Text>
          <Pressable
            onPress={() => navigation.navigate('SavedPlaces', { onSelectMode: true })}
            hitSlop={8}
          >
            <Text style={styles.manageLink}>+ Add New</Text>
          </Pressable>
        </View>

        <SectionCard padded={false}>
          {suggestions.map((item, idx) => (
            <Pressable
              key={`${item.id}-${idx}`}
              onPress={() => handleSelectSuggestion(item.address)}
              style={({ pressed }) => [
                styles.suggestionRow,
                idx < suggestions.length - 1 && styles.suggestionBorder,
                pressed && styles.pressed,
              ]}
            >
              <View style={styles.suggestionIcon}>
                <Ionicons
                  name={item.label ? 'bookmark-outline' : 'time-outline'}
                  size={18}
                  color={COLORS.textSecondary}
                />
              </View>
              <View style={styles.suggestionTextWrap}>
                <Text style={styles.suggestionTitle}>{item.title}</Text>
                <Text style={styles.suggestionSub} numberOfLines={1}>
                  {item.address}
                </Text>
              </View>
            </Pressable>
          ))}
        </SectionCard>
      </View>

      <View style={styles.footer}>
        <PrimaryButton label="Continue" onPress={handleContinue} />
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  forMePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    borderRadius: RADII.pill,
    paddingHorizontal: SPACING.md,
    paddingVertical: 5,
  },
  forMeText: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 12,
    color: COLORS.textPrimary,
  },
  content: {
    flex: 1,
    paddingHorizontal: SPACING.xl,
    paddingTop: SPACING.sm,
    gap: SPACING.lg,
  },
  inputCard: {
    padding: SPACING.lg,
  },
  routeRow: {
    flexDirection: 'row',
    gap: SPACING.md,
  },
  markersColumn: {
    width: 20,
    alignItems: 'center',
    paddingVertical: 14,
  },
  pickupDot: {
    width: 12,
    height: 12,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.successGreen,
  },
  stopDiamond: {
    width: 10,
    height: 10,
    backgroundColor: COLORS.textInk,
    transform: [{ rotate: '45deg' }],
  },
  dropDot: {
    width: 12,
    height: 12,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.brandYellow,
  },
  dashedConnector: {
    width: 2,
    flex: 1,
    minHeight: 24,
    backgroundColor: COLORS.borderDashed,
    marginVertical: 4,
  },
  fieldsColumn: {
    flex: 1,
    gap: SPACING.sm,
  },
  fieldLine: {
    minHeight: 46,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderSubtle,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  dropFieldLine: {
    borderBottomWidth: 0,
  },
  textInput: {
    flex: 1,
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 15,
    color: COLORS.textPrimary,
    paddingVertical: SPACING.xs,
  },
  errorText: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 12,
    color: COLORS.dangerRed,
    marginTop: -SPACING.sm,
  },
  pillsRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  actionPill: {
    flex: 1,
    height: 46,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  actionPillText: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 13,
    color: COLORS.textPrimary,
  },
  suggestionsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  suggestionsTitle: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 14,
    color: COLORS.textSecondary,
  },
  manageLink: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 13,
    color: COLORS.brandGoldText,
  },
  suggestionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    padding: SPACING.lg,
  },
  suggestionBorder: {
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderSubtle,
  },
  suggestionIcon: {
    width: 36,
    height: 36,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.surfaceChip,
    alignItems: 'center',
    justifyContent: 'center',
  },
  suggestionTextWrap: {
    flex: 1,
    gap: 2,
  },
  suggestionTitle: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 15,
    color: COLORS.textPrimary,
  },
  suggestionSub: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 13,
    color: COLORS.textMuted,
  },
  footer: {
    paddingHorizontal: SPACING.xl,
    paddingVertical: SPACING.lg,
    backgroundColor: COLORS.white,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderSubtle,
  },
  pressed: {
    opacity: 0.78,
  },
});
