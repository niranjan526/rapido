import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import {
  type ExtraFigmaIconName,
  FigmaIcon,
  ScreenContainer,
  showMobileAlert,
} from '@/components';
import { COLORS, FONT_FAMILIES } from '@/constants/theme';
import { useAppState } from '@/hooks/AppStateContext';
import type { RootStackParamList } from '@/types';

type Props = NativeStackScreenProps<RootStackParamList, 'ChatbotSupport'>;

interface TopicCardSpec {
  id: string;
  title: string;
  subtitle: string;
  bg: string;
  icon: ExtraFigmaIconName;
  w: number;
  h: number;
  highlighted?: boolean;
  query: string;
}

const SUPPORT_TOPICS: TopicCardSpec[] = [
  {
    id: 'track',
    title: 'Track My Ride',
    subtitle: 'Live Captain\nstatus',
    bg: '#FEF3C7',
    icon: 'cb-pin',
    w: 14,
    h: 16,
    highlighted: true,
    query: 'Track my current ride status',
  },
  {
    id: 'booking',
    title: 'Booking Issue',
    subtitle: 'Schedule & Delay',
    bg: '#DBEAFE',
    icon: 'cb-cal',
    w: 15,
    h: 17,
    query: 'I need help with a booking or delay',
  },
  {
    id: 'payment',
    title: 'Payment\nIssue',
    subtitle: 'Refund & UPI\ncharge',
    bg: '#D1FAE5',
    icon: 'cb-wallet',
    w: 16,
    h: 15,
    query: 'Payment or wallet refund question',
  },
  {
    id: 'safety',
    title: 'Safety &\nSecurity',
    subtitle: 'SOS & ride alert',
    bg: '#F3E8FF',
    icon: 'cb-shield',
    w: 14,
    h: 17,
    query: 'Safety and SOS help',
  },
  {
    id: 'account',
    title: 'Account Help',
    subtitle: 'Pass & Profile',
    bg: '#FCE7F3',
    icon: 'cb-user',
    w: 14,
    h: 14,
    query: 'Help with my pass and profile',
  },
  {
    id: 'other',
    title: 'Other Queries',
    subtitle: 'Talk to an agent',
    bg: '#CFFAFE',
    icon: 'cb-help',
    w: 17,
    h: 17,
    query: 'Other support queries',
  },
];

/**
 * Chatbot Support screen matching Figma Prototype node `3104:482`.
 */
export function ChatbotSupportScreen({ navigation }: Props) {
  const { chatMessages, sendChatMessage } = useAppState();
  const [draft, setDraft] = useState('');

  const handleSend = (text?: string) => {
    const content = (text ?? draft).trim();
    if (!content) {
      return;
    }
    sendChatMessage(content);
    if (!text) {
      setDraft('');
    }
  };

  return (
    <ScreenContainer
      keyboardAvoiding
      backgroundColor={COLORS.white}
      edges={['top', 'bottom']}>
      <View style={styles.header}>
        <Pressable
          onPress={() => navigation.goBack()}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Back"
          style={({ pressed }) => [styles.headerCircle, pressed && styles.pressed]}>
          <FigmaIcon name="cb-back" width={13} height={13} />
        </Pressable>
        <Text style={styles.headerTitle}>Ultra Rapido</Text>
        <Pressable
          onPress={() => navigation.navigate('Notifications')}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Notifications"
          style={({ pressed }) => [styles.headerCircle, pressed && styles.pressed]}>
          <FigmaIcon name="cb-bell" width={14} height={17} />
        </Pressable>
      </View>

      <ScrollView
        style={styles.scrollBody}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}>
        <View style={styles.datePillRow}>
          <View style={styles.datePill}>
            <Text style={styles.datePillText}>Today, 24 Oct</Text>
          </View>
        </View>

        <View style={styles.messagesList}>
          {chatMessages.map((msg, index) => {
            const isUser = msg.sender === 'user';
            if (isUser) {
              return (
                <View key={msg.id} style={styles.userMsgBlock}>
                  <View style={styles.userBubble}>
                    <Text style={styles.userBubbleText}>{msg.text}</Text>
                  </View>
                  <View style={styles.userMetaRow}>
                    <Text style={styles.msgTime}>{msg.timestampLabel}</Text>
                    <Text style={styles.doubleCheck}>✓✓</Text>
                  </View>
                </View>
              );
            }

            return (
              <View key={msg.id} style={styles.botMsgRow}>
                <View style={styles.botAvatarWrap}>
                  <FigmaIcon name="cb-robot" width={24} height={24} />
                  {index === 0 ? <View style={styles.botOnlineDot} /> : null}
                </View>
                <View style={styles.botBubbleCol}>
                  <View style={styles.botBubble}>
                    <Text style={styles.botBubbleText}>{msg.text}</Text>
                  </View>
                  <Text style={styles.msgTime}>{msg.timestampLabel}</Text>
                </View>
              </View>
            );
          })}
        </View>

        <View style={styles.passPerksBlock}>
          <View style={styles.perksRow}>
            <Pressable
              onPress={() => handleSend('I want to cancel a pass ride')}
              accessibilityRole="button"
              style={({ pressed }) => [styles.cancelPill, pressed && styles.pressed]}>
              <View style={styles.cancelIconBg}>
                <FigmaIcon name="cb-cancel" width={15} height={15} />
              </View>
              <View style={styles.perkTextCol}>
                <View style={styles.perkTitleRow}>
                  <Text style={styles.perkTitle}>Cancel Ride</Text>
                  <View style={styles.passTag}>
                    <Text style={styles.passTagText}>PASS</Text>
                  </View>
                </View>
                <Text style={styles.cancelSub}>Zero fee</Text>
              </View>
            </Pressable>

            <Pressable
              onPress={() => handleSend('I want to reschedule my pass ride time')}
              accessibilityRole="button"
              style={({ pressed }) => [styles.changeTimePill, pressed && styles.pressed]}>
              <View style={styles.changeIconBg}>
                <FigmaIcon name="cb-clock" width={15} height={15} />
              </View>
              <View style={styles.perkTextCol}>
                <View style={styles.perkTitleRow}>
                  <Text style={styles.perkTitle}>Change Time</Text>
                  <View style={styles.passTag}>
                    <Text style={styles.passTagText}>PASS</Text>
                  </View>
                </View>
                <Text style={styles.changeSub}>Reschedule</Text>
              </View>
            </Pressable>
          </View>

          <View style={styles.footnoteBanner}>
            <FigmaIcon name="cb-flash" width={9} height={12} />
            <Text style={styles.footnoteText}>
              {'Cancel & Reschedule are exclusive perks for '}
              <Text style={styles.footnoteBold}>Route Pass</Text>
              {' holders.'}
            </Text>
          </View>
        </View>

        <View style={styles.topicsSection}>
          <View style={styles.topicsHeaderRow}>
            <Text style={styles.topicsHeading}>QUICK SUPPORT TOPICS</Text>
            <Text style={styles.topicsTapHint}>Tap to select</Text>
          </View>

          <View style={styles.topicsGrid}>
            {SUPPORT_TOPICS.map((topic) => (
              <Pressable
                key={topic.id}
                onPress={() => handleSend(topic.query)}
                accessibilityRole="button"
                style={({ pressed }) => [
                  styles.topicCard,
                  topic.highlighted && styles.topicCardHighlight,
                  pressed && styles.pressed,
                ]}>
                <View style={styles.topicLeft}>
                  <View
                    style={[styles.topicIconBox, { backgroundColor: topic.bg }]}>
                    <FigmaIcon name={topic.icon} width={topic.w} height={topic.h} />
                  </View>
                  <View style={styles.topicTextCol}>
                    <Text style={styles.topicTitle}>{topic.title}</Text>
                    <Text style={styles.topicSub}>{topic.subtitle}</Text>
                  </View>
                </View>
                <FigmaIcon name="cb-chev" width={12} height={12} />
              </Pressable>
            ))}
          </View>
        </View>
      </ScrollView>

      <View style={styles.composerArea}>
        <View style={styles.composerRow}>
          <Pressable
            onPress={() =>
              showMobileAlert(
                'Attach Screenshot',
                'Media attachments connect in Stage 6 storage configuration.'
              )
            }
            accessibilityRole="button"
            style={({ pressed }) => [styles.attachBtn, pressed && styles.pressed]}>
            <FigmaIcon name="cb-attach" width={11} height={17} />
          </Pressable>

          <TextInput
            value={draft}
            onChangeText={setDraft}
            placeholder="Type your message…"
            placeholderTextColor="rgba(102, 117, 154, 0.8)"
            returnKeyType="send"
            onSubmitEditing={() => handleSend()}
            style={styles.inputBox}
          />

          <Pressable
            onPress={() => handleSend()}
            accessibilityRole="button"
            accessibilityLabel="Send"
            style={({ pressed }) => [styles.sendBtn, pressed && styles.pressed]}>
            <FigmaIcon name="cb-send" width={15} height={15} />
          </Pressable>
        </View>

        <View style={styles.footerRow}>
          <View style={styles.footerLine} />
          <View style={styles.footerCenter}>
            <FigmaIcon name="cb-verified" width={10} height={12} />
            <Text style={styles.footerText}>We’re here to help 24/7</Text>
          </View>
          <View style={styles.footerLine} />
        </View>
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: {
    minHeight: 64,
    backgroundColor: COLORS.brandYellow,
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 1,
    elevation: 2,
  },
  headerCircle: {
    width: 40,
    height: 40,
    borderRadius: 9999,
    backgroundColor: COLORS.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontFamily: FONT_FAMILIES.poppinsExtraBold,
    fontSize: 18,
    lineHeight: 27,
    letterSpacing: -0.45,
    color: '#17233C',
  },
  scrollBody: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 18,
    paddingBottom: 24,
    gap: 18,
  },
  datePillRow: {
    alignItems: 'center',
  },
  datePill: {
    backgroundColor: '#F1F5F9',
    borderRadius: 9999,
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  datePillText: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 11,
    lineHeight: 16.5,
    color: 'rgba(102, 117, 154, 0.8)',
  },
  messagesList: {
    gap: 16,
  },
  botMsgRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    paddingRight: 28,
  },
  botAvatarWrap: {
    width: 40,
    height: 40,
    borderRadius: 9999,
    backgroundColor: COLORS.brandYellow,
    borderWidth: 1,
    borderColor: '#FDE047',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  botOnlineDot: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: 10,
    height: 10,
    borderRadius: 9999,
    backgroundColor: '#10B981',
    borderWidth: 1,
    borderColor: COLORS.white,
  },
  botBubbleCol: {
    flex: 1,
    gap: 4,
  },
  botBubble: {
    backgroundColor: '#F1F4F9',
    borderWidth: 1,
    borderColor: 'rgba(226, 232, 240, 0.8)',
    borderTopLeftRadius: 2,
    borderTopRightRadius: 16,
    borderBottomLeftRadius: 16,
    borderBottomRightRadius: 16,
    paddingHorizontal: 15,
    paddingVertical: 14,
  },
  botBubbleText: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 13.5,
    lineHeight: 21.94,
    color: '#17233C',
  },
  userMsgBlock: {
    alignItems: 'flex-end',
    paddingLeft: 48,
    gap: 4,
  },
  userBubble: {
    backgroundColor: COLORS.brandYellow,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 2,
    borderBottomLeftRadius: 16,
    borderBottomRightRadius: 16,
    padding: 14,
  },
  userBubbleText: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 13.5,
    lineHeight: 18.56,
    color: '#17233C',
  },
  userMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingRight: 4,
  },
  msgTime: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 10.5,
    lineHeight: 15.75,
    color: '#66759A',
  },
  doubleCheck: {
    fontSize: 11,
    color: '#0284C7',
    fontWeight: '700',
  },
  passPerksBlock: {
    gap: 8,
  },
  perksRow: {
    flexDirection: 'row',
    gap: 8,
  },
  cancelPill: {
    flex: 1,
    backgroundColor: '#FFF1F2',
    borderWidth: 1,
    borderColor: '#FECDD3',
    borderRadius: 16,
    padding: 11,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  cancelIconBg: {
    width: 32,
    height: 32,
    borderRadius: 12,
    backgroundColor: '#FFE4E6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  changeTimePill: {
    flex: 1,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FCD34D',
    borderRadius: 16,
    padding: 11,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  changeIconBg: {
    width: 32,
    height: 32,
    borderRadius: 12,
    backgroundColor: '#FEF3C7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  perkTextCol: {
    flex: 1,
    gap: 2,
  },
  perkTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  perkTitle: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 11.5,
    lineHeight: 14.38,
    color: '#17233C',
  },
  passTag: {
    backgroundColor: COLORS.brandYellow,
    borderRadius: 4,
    paddingHorizontal: 4,
    paddingVertical: 2,
  },
  passTagText: {
    fontFamily: FONT_FAMILIES.poppinsExtraBold,
    fontSize: 8.5,
    lineHeight: 8.5,
    color: '#17233C',
  },
  cancelSub: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 9.5,
    lineHeight: 11.88,
    color: '#BE123C',
  },
  changeSub: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 9.5,
    lineHeight: 11.88,
    color: '#B45309',
  },
  footnoteBanner: {
    backgroundColor: 'rgba(255, 251, 235, 0.8)',
    borderWidth: 1,
    borderColor: 'rgba(253, 230, 138, 0.8)',
    borderRadius: 12,
    paddingHorizontal: 11,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  footnoteText: {
    flex: 1,
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 10.5,
    lineHeight: 15.75,
    color: '#B45309',
    textAlign: 'center',
  },
  footnoteBold: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    color: '#17233C',
  },
  topicsSection: {
    gap: 10,
    paddingTop: 4,
  },
  topicsHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
  },
  topicsHeading: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 12.5,
    lineHeight: 18.75,
    letterSpacing: 0.625,
    color: '#17233C',
  },
  topicsTapHint: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 11,
    lineHeight: 16.5,
    color: '#66759A',
  },
  topicsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  topicCard: {
    width: '48%',
    flexGrow: 1,
    minHeight: 68,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 16,
    padding: 11,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  topicCardHighlight: {
    borderWidth: 2,
    borderColor: 'rgba(253, 203, 45, 0.7)',
  },
  topicLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  topicIconBox: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topicTextCol: {
    flex: 1,
  },
  topicTitle: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 12,
    lineHeight: 15,
    color: '#17233C',
  },
  topicSub: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 10,
    lineHeight: 12.5,
    color: '#66759A',
  },
  composerArea: {
    backgroundColor: COLORS.white,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    paddingHorizontal: 16,
    paddingTop: 11,
    paddingBottom: 14,
    gap: 10,
  },
  composerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  attachBtn: {
    width: 44,
    height: 44,
    borderRadius: 9999,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  inputBox: {
    flex: 1,
    height: 44,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: 'rgba(226, 232, 240, 0.8)',
    borderRadius: 9999,
    paddingHorizontal: 17,
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 13,
    color: '#17233C',
  },
  sendBtn: {
    width: 44,
    height: 44,
    borderRadius: 9999,
    backgroundColor: COLORS.brandYellow,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  footerLine: {
    width: 64,
    height: 1,
    backgroundColor: '#E2E8F0',
  },
  footerCenter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  footerText: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 11,
    lineHeight: 16.5,
    letterSpacing: -0.275,
    color: '#66759A',
  },
  pressed: {
    opacity: 0.85,
  },
});
