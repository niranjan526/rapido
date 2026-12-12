import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import {
  AppHeader,
  PrimaryButton,
  ScreenContainer,
  SectionCard,
  StatusBadge,
} from '@/components';
import { SUPPORT_TOPICS_META } from '@/constants/appCatalog';
import { COLORS, FONT_FAMILIES, SPACING } from '@/constants/theme';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import type { RootStackParamList } from '@/types';

type Props = NativeStackScreenProps<RootStackParamList, 'SupportIssueDetail'>;

export function SupportIssueDetailScreen({ navigation, route }: Props) {
  const { horizontalPadding } = useResponsiveLayout();
  const { topic } = route.params;
  const meta = SUPPORT_TOPICS_META[topic];

  return (
    <ScreenContainer scrollable backgroundColor={COLORS.canvasLight}>
      <AppHeader
        variant="back"
        title="Support Topic"
        onBackPress={() => navigation.goBack()}
      />

      <View style={[styles.content, { paddingHorizontal: horizontalPadding }]}>
        <SectionCard variant="cream" style={styles.headerCard}>
          <StatusBadge
            label={topic === 'safety_concern' ? 'Priority Safety' : 'Rider Help'}
            variant={topic === 'safety_concern' ? 'cancelled' : 'upcoming'}
          />
          <Text style={styles.title}>{meta.title}</Text>
          <Text style={styles.summary}>{meta.summary}</Text>
        </SectionCard>

        <SectionCard style={styles.checklistCard}>
          <Text style={styles.cardHeading}>Recommended Steps</Text>
          {meta.checklist.map((step) => (
            <View key={step} style={styles.stepRow}>
              <Ionicons
                name="checkmark-circle-outline"
                size={18}
                color={COLORS.successGreen}
              />
              <Text style={styles.stepText}>{step}</Text>
            </View>
          ))}
        </SectionCard>
      </View>

      <View style={[styles.footer, { paddingHorizontal: horizontalPadding }]}>
        <PrimaryButton
          label="Report This Issue"
          onPress={() => navigation.navigate('ReportIssue', {})}
        />
        {topic === 'safety_concern' ? (
          <PrimaryButton
            label="Open Emergency Alert"
            variant="danger"
            onPress={() =>
              navigation.navigate('EmergencyAlert', { mode: 'standard' })
            }
          />
        ) : (
          <PrimaryButton
            label="Chat with Assistant"
            variant="secondary"
            onPress={() => navigation.navigate('ChatbotSupport')}
          />
        )}
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  content: {
    flex: 1,
    paddingTop: SPACING.md,
    paddingBottom: SPACING.xl,
    gap: SPACING.lg,
  },
  headerCard: {
    gap: 6,
  },
  title: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 19,
    color: COLORS.textInk,
  },
  summary: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 13.5,
    lineHeight: 20,
    color: COLORS.textSecondary,
  },
  checklistCard: {
    gap: SPACING.md,
  },
  cardHeading: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 15.5,
    color: COLORS.textPrimary,
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.sm,
  },
  stepText: {
    flex: 1,
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 13.5,
    lineHeight: 20,
    color: COLORS.textPrimary,
  },
  footer: {
    paddingVertical: SPACING.lg,
    backgroundColor: COLORS.white,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderSubtle,
    gap: SPACING.sm,
  },
});
