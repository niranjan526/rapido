import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { FigmaIcon, ScreenContainer } from '@/components';
import { COLORS, FONT_FAMILIES } from '@/constants/theme';
import { useAppState } from '@/hooks/AppStateContext';
import type { RootStackParamList } from '@/types';

type Props = NativeStackScreenProps<RootStackParamList, 'ContactSupport'>;

/**
 * Contact Support screen matching Figma Prototype node `1710:515`.
 */
export function ContactSupportScreen({ navigation }: Props) {
  const { submitIssueReport } = useAppState();
  const [message, setMessage] = useState('');

  const [submitting, setSubmitting] = useState(false);

  const handleAction = async () => {
    if (submitting) return;
    if (message.trim().length > 0) {
      setSubmitting(true);
      try {
        await submitIssueReport({
          topic: 'Support Request',
          description: message.trim(),
        });
        setMessage('');
        navigation.navigate('ReportSubmitted');
      } finally {
        setSubmitting(false);
      }
      return;
    }
    navigation.navigate('ChatbotSupport');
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
          accessibilityLabel="Go back"
          style={({ pressed }) => [styles.backBtn, pressed && styles.pressed]}>
          <FigmaIcon name="csup-back" width={16} height={16} />
        </Pressable>
        <Text style={styles.headerTitle}>Contact Support</Text>
      </View>

      <View style={styles.main}>
        <View style={styles.introSection}>
          <View style={styles.headsetCircle}>
            <FigmaIcon name="csup-headset" width={18} height={21} />
          </View>
          <Text style={styles.introTitle}>Need Help?</Text>
          <Text style={styles.introSub}>
            Our support team is here to help with your ride or safety concerns.
          </Text>
        </View>

        <View style={styles.cardsStack}>
          <Pressable
            onPress={() =>
              navigation.navigate('SupportIssueDetail', { topic: 'driver_issue' })
            }
            accessibilityRole="button"
            style={({ pressed }) => [styles.catCard, pressed && styles.pressed]}>
            <View style={styles.catCircle}>
              <FigmaIcon name="csup-car" width={18} height={16} />
            </View>
            <View style={styles.catTextCol}>
              <Text style={styles.catTitle}>Ride Issue</Text>
              <Text style={styles.catSub} numberOfLines={2}>
                Get help with an ongoing or completed ride.
              </Text>
            </View>
            <FigmaIcon name="csup-chev" width={5} height={8} />
          </Pressable>

          <Pressable
            onPress={() =>
              navigation.navigate('SupportIssueDetail', { topic: 'safety_concern' })
            }
            accessibilityRole="button"
            style={({ pressed }) => [styles.catCard, pressed && styles.pressed]}>
            <View style={styles.catCircle}>
              <FigmaIcon name="csup-shield" width={16} height={20} />
            </View>
            <View style={styles.catTextCol}>
              <Text style={styles.catTitle}>Safety Concern</Text>
              <Text style={styles.catSub} numberOfLines={2}>
                Report a safety concern or something that made you...
              </Text>
            </View>
            <FigmaIcon name="csup-chev" width={5} height={8} />
          </Pressable>
        </View>

        <View style={styles.messageBox}>
          <Text style={styles.messageHeading}>How can we help</Text>
          <TextInput
            value={message}
            onChangeText={setMessage}
            multiline
            textAlignVertical="top"
            placeholder="Describe your issue..."
            placeholderTextColor="#D2C5AC"
            style={styles.textarea}
          />
        </View>

        <View style={styles.ctaWrap}>
          <Pressable
            onPress={() => void handleAction()}
            disabled={submitting}
            accessibilityRole="button"
            style={({ pressed }) => [styles.ctaBtn, pressed && styles.pressed]}>
            <Text style={styles.ctaText}>
              {submitting ? 'Submitting...' : 'select your Request'}
            </Text>
          </Pressable>
          <Text style={styles.bottomMsg}>
            {"We're here to help. Our support team will review your request and get back to you."}
          </Text>
        </View>
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: {
    height: 48,
    backgroundColor: '#FCF9F8',
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.02,
    shadowRadius: 4,
    elevation: 1,
  },
  backBtn: {
    width: 32,
    height: 40,
    justifyContent: 'center',
    alignItems: 'flex-start',
  },
  headerTitle: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 22,
    lineHeight: 28,
    letterSpacing: -0.22,
    color: '#1C1B1B',
    paddingLeft: 8,
  },
  main: {
    paddingHorizontal: 20,
    paddingTop: 24,
    paddingBottom: 32,
    gap: 28,
  },
  introSection: {
    alignItems: 'center',
    gap: 4,
  },
  headsetCircle: {
    width: 45,
    height: 45,
    borderRadius: 9999,
    backgroundColor: '#EAE7E7',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 1,
    elevation: 1,
  },
  introTitle: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 22,
    lineHeight: 28,
    letterSpacing: -0.22,
    color: '#1C1B1B',
    textAlign: 'center',
  },
  introSub: {
    maxWidth: 280,
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 14,
    lineHeight: 20,
    color: '#4E4633',
    textAlign: 'center',
  },
  cardsStack: {
    gap: 12,
  },
  catCard: {
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: '#F0EDED',
    borderRadius: 12,
    padding: 17,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  catCircle: {
    width: 48,
    height: 48,
    borderRadius: 9999,
    backgroundColor: '#EAE7E7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  catTextCol: {
    flex: 1,
    gap: 4,
  },
  catTitle: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 16,
    lineHeight: 24,
    color: '#1C1B1B',
  },
  catSub: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 14,
    lineHeight: 20,
    color: '#4E4633',
  },
  messageBox: {
    backgroundColor: '#F6F3F2',
    borderRadius: 12,
    padding: 16,
    gap: 12,
  },
  messageHeading: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 16,
    lineHeight: 24,
    color: '#1C1B1B',
  },
  textarea: {
    height: 80,
    backgroundColor: COLORS.white,
    borderRadius: 8,
    padding: 12,
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 16,
    lineHeight: 24,
    color: '#1C1B1B',
  },
  ctaWrap: {
    gap: 20,
  },
  ctaBtn: {
    height: 56,
    borderRadius: 9999,
    backgroundColor: COLORS.brandYellow,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  ctaText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 22,
    lineHeight: 28,
    letterSpacing: -0.22,
    color: '#241A00',
  },
  bottomMsg: {
    paddingHorizontal: 16,
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 14,
    lineHeight: 20,
    color: '#4E4633',
    textAlign: 'center',
  },
  pressed: {
    opacity: 0.85,
  },
});
