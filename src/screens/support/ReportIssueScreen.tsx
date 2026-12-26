import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { type ExtraFigmaIconName, FigmaIcon, ScreenContainer } from '@/components';
import { COLORS, FONT_FAMILIES } from '@/constants/theme';
import { useAppState } from '@/hooks/AppStateContext';
import type { RootStackParamList } from '@/types';

type Props = NativeStackScreenProps<RootStackParamList, 'ReportIssue'>;

interface IncidentOption {
  id: string;
  title: string;
  description: string;
  icon: ExtraFigmaIconName;
  w: number;
  h: number;
}

const INCIDENT_OPTIONS: IncidentOption[] = [
  {
    id: 'unsafe_driving',
    title: 'Unsafe driving',
    description: 'Driver was driving dangerously or recklessly.',
    icon: 'rep-opt1',
    w: 20,
    h: 20,
  },
  {
    id: 'driver_behavior',
    title: 'Driver behavior',
    description: 'Inappropriate, threatening, or uncomfortable behavior.',
    icon: 'rep-opt2',
    w: 22,
    h: 23,
  },
  {
    id: 'vehicle_safety',
    title: 'Vehicle safety',
    description: 'Vehicle condition or safety concern.',
    icon: 'rep-opt3',
    w: 20,
    h: 24,
  },
  {
    id: 'harassment',
    title: 'Harassment or inappropriate conduct',
    description: 'Any unwanted or inappropriate behavior.',
    icon: 'rep-opt4',
    w: 17,
    h: 26,
  },
  {
    id: 'other_safety',
    title: 'Other safety concern',
    description: 'Something else that made you feel unsafe.',
    icon: 'rep-opt5',
    w: 16,
    h: 8,
  },
];

/**
 * Report Incident screen matching Figma Prototype node `1680:240`.
 */
export function ReportIssueScreen({ navigation, route }: Props) {
  const { submitIssueReport } = useAppState();
  const { tripId, vehicleId } = route.params ?? {};

  const [selectedId, setSelectedId] = useState<string>('unsafe_driving');
  const [description, setDescription] = useState('');

  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async () => {
    if (submitting) return;
    const selectedOption =
      INCIDENT_OPTIONS.find((item) => item.id === selectedId) ?? INCIDENT_OPTIONS[0];
    setSubmitting(true);
    try {
      await submitIssueReport({
        topic: selectedOption.title,
        description: description.trim() || selectedOption.description,
        tripId,
        vehicleId,
      });
      navigation.replace('ReportSubmitted');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ScreenContainer
      scrollable
      keyboardAvoiding
      backgroundColor="#FBF9F9"
      edges={['top', 'bottom']}>
      <View style={styles.header}>
        <Pressable
          onPress={() => navigation.goBack()}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Back"
          style={({ pressed }) => [styles.backBtn, pressed && styles.pressed]}>
          <FigmaIcon name="rep-back" width={16} height={16} />
        </Pressable>
        <Text style={styles.headerTitle}>Report Incident</Text>
        <View style={styles.headerSpacer} />
      </View>

      <View style={styles.main}>
        <View style={styles.introSection}>
          <View style={styles.heroCircle}>
            <FigmaIcon name="rep-hero" width={28} height={24} />
          </View>
          <Text style={styles.introTitle}>Tell us what happened</Text>
          <Text style={styles.introSubtitle}>
            Your safety is important to us. Report any safety concern or incident you experienced during your ride.
          </Text>
        </View>

        <View style={styles.selectionCard}>
          <Text style={styles.cardHeading}>What would you like to report?</Text>
          <View style={styles.optionsList}>
            {INCIDENT_OPTIONS.map((option, index) => {
              const selected = selectedId === option.id;
              return (
                <Pressable
                  key={option.id}
                  onPress={() => setSelectedId(option.id)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  style={({ pressed }) => [
                    styles.optionRow,
                    index > 0 && styles.optionTopBorder,
                    pressed && styles.pressed,
                  ]}>
                  <View style={styles.optionIconWrap}>
                    <FigmaIcon
                      name={option.icon}
                      width={option.w}
                      height={option.h}
                    />
                  </View>
                  <View style={styles.optionTextWrap}>
                    <Text style={styles.optionTitle}>{option.title}</Text>
                    <Text style={styles.optionDesc}>{option.description}</Text>
                  </View>
                  <View style={styles.radioSlot}>
                    {selected ? (
                      <View style={styles.radioSelected}>
                        <FigmaIcon name="rep-check" width={12} height={9} />
                      </View>
                    ) : (
                      <View style={styles.radioUnselected} />
                    )}
                  </View>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View style={styles.detailsSection}>
          <Text style={styles.cardHeading}>Tell us more (Optional)</Text>
          <TextInput
            value={description}
            onChangeText={setDescription}
            multiline
            textAlignVertical="top"
            placeholder="Describe what happened..."
            placeholderTextColor="#4D4732"
            style={styles.textArea}
          />
        </View>

        <View style={styles.submitSection}>
          <Pressable
            onPress={() => void handleSubmit()}
            disabled={submitting}
            accessibilityRole="button"
            style={({ pressed }) => [styles.submitBtn, pressed && styles.pressed]}>
            <FigmaIcon name="rep-send" width={19} height={16} />
            <Text style={styles.submitBtnText}>
              {submitting ? 'SUBMITTING...' : 'SUBMIT REPORT'}
            </Text>
          </Pressable>
          <Text style={styles.footerNote}>
            Your report will be reviewed by our safety team.
          </Text>
        </View>
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: {
    height: 56,
    backgroundColor: '#FBF9F9',
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  backBtn: {
    width: 32,
    height: 40,
    justifyContent: 'center',
    alignItems: 'flex-start',
  },
  headerTitle: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 20,
    lineHeight: 28,
    color: '#1B1C1C',
  },
  headerSpacer: {
    width: 32,
  },
  main: {
    paddingHorizontal: 20,
    paddingTop: 24,
    paddingBottom: 32,
    gap: 32,
  },
  introSection: {
    alignItems: 'center',
  },
  heroCircle: {
    width: 64,
    height: 64,
    borderRadius: 9999,
    backgroundColor: '#E9E8E7',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  introTitle: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 28,
    lineHeight: 36,
    letterSpacing: -0.56,
    color: '#1B1C1C',
    textAlign: 'center',
    marginBottom: 8,
  },
  introSubtitle: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 16,
    lineHeight: 24,
    color: '#4D4732',
    textAlign: 'center',
    paddingHorizontal: 8,
  },
  selectionCard: {
    backgroundColor: COLORS.white,
    borderRadius: 12,
    padding: 16,
    gap: 16,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  cardHeading: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 20,
    lineHeight: 28,
    color: '#1B1C1C',
  },
  optionsList: {
    gap: 8,
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 16,
    paddingHorizontal: 12,
    paddingVertical: 14,
    borderRadius: 8,
  },
  optionTopBorder: {
    borderTopWidth: 1,
    borderTopColor: '#E3E2E2',
  },
  optionIconWrap: {
    width: 22,
    paddingTop: 2,
    alignItems: 'center',
  },
  optionTextWrap: {
    flex: 1,
    gap: 4,
  },
  optionTitle: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 0.6,
    color: '#1B1C1C',
  },
  optionDesc: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 14,
    lineHeight: 20,
    color: '#4D4732',
  },
  radioSlot: {
    paddingTop: 4,
  },
  radioSelected: {
    width: 20,
    height: 20,
    borderRadius: 9999,
    backgroundColor: '#FFD700',
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioUnselected: {
    width: 20,
    height: 20,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#D0C6AB',
    backgroundColor: COLORS.white,
  },
  detailsSection: {
    gap: 16,
  },
  textArea: {
    height: 128,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: '#E3E2E2',
    borderRadius: 8,
    padding: 17,
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 14,
    lineHeight: 20,
    color: '#1B1C1C',
  },
  submitSection: {
    alignItems: 'center',
    gap: 16,
  },
  submitBtn: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#FFD700',
    paddingVertical: 16,
    borderRadius: 9999,
  },
  submitBtnText: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 0.6,
    color: '#705E00',
  },
  footerNote: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 12,
    lineHeight: 16,
    color: '#4D4732',
    textAlign: 'center',
  },
  pressed: {
    opacity: 0.85,
  },
});
