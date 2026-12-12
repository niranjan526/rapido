import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { type AnyFigmaIconName, FigmaIcon, ScreenContainer } from '@/components';
import { COLORS, FONT_FAMILIES, SPACING } from '@/constants/theme';
import { useAppState } from '@/hooks/AppStateContext';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import type { AppNotification, RootStackParamList } from '@/types';

type Props = NativeStackScreenProps<RootStackParamList, 'Notifications'>;

type NotifFilter = 'all' | 'unread' | 'ride' | 'payment' | 'promo';

const FILTER_PILLS: { key: NotifFilter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'unread', label: 'Unread' },
  { key: 'ride', label: 'Rides' },
  { key: 'payment', label: 'Payments' },
  { key: 'promo', label: 'Offers' },
];

const GROUPS: ('TODAY' | 'YESTERDAY' | 'EARLIER')[] = ['TODAY', 'YESTERDAY', 'EARLIER'];

function resolveNotificationIcon(item: AppNotification): {
  icon: AnyFigmaIconName;
  w: number;
  h: number;
} {
  if (item.id === 'notif-2' || item.title.toLowerCase().includes('payment')) {
    return { icon: 'notif-pay', w: 19, h: 18 };
  }
  if (item.category === 'payment') {
    return { icon: 'notif-wallet', w: 19, h: 18 };
  }
  if (item.category === 'promo') {
    return { icon: 'notif-offer', w: 20, h: 20 };
  }
  if (item.title.toLowerCase().includes('upcoming')) {
    return { icon: 'notif-cal', w: 18, h: 20 };
  }
  return { icon: 'notif-car', w: 18, h: 16 };
}

/**
 * Notifications screen matching Figma Prototype node `348:9`.
 */
export function NotificationsScreen({ navigation }: Props) {
  const { horizontalPadding } = useResponsiveLayout();
  const { notifications, markNotificationRead } = useAppState();
  const [filter, setFilter] = useState<NotifFilter>('all');

  const filtered = notifications.filter((item) => {
    if (filter === 'all') return true;
    if (filter === 'unread') return !item.read;
    return item.category === filter;
  });

  const sections = GROUPS.map((group) => ({
    group,
    items: filtered.filter((item) => (item.groupLabel ?? 'TODAY') === group),
  })).filter((s) => s.items.length > 0);

  return (
    <ScreenContainer scrollable backgroundColor="#FFFFFF" edges={['top', 'bottom']}>
      <View style={[styles.header, { paddingHorizontal: horizontalPadding }]}>
        <View style={styles.headerRow}>
          <Pressable
            onPress={() => navigation.goBack()}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Back"
            style={({ pressed }) => [styles.backCircle, pressed && styles.pressed]}>
            <FigmaIcon name="notif-back" width={16} height={16} />
          </Pressable>
          <Text style={styles.headerTitle}>Notifications</Text>
          <Pressable
            onPress={() => navigation.navigate('NotificationSettings')}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Notification Settings"
            style={({ pressed }) => [styles.settingsBtn, pressed && styles.pressed]}>
            <FigmaIcon name="notif-settings" width={24} height={24} />
          </Pressable>
        </View>
        <Text style={styles.headerSub}>
          Stay updated with your rides and account
        </Text>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={[
          styles.filtersContent,
          { paddingHorizontal: horizontalPadding },
        ]}
        style={styles.filtersRow}>
        {FILTER_PILLS.map((pill) => {
          const active = filter === pill.key;
          return (
            <Pressable
              key={pill.key}
              onPress={() => setFilter(pill.key)}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.filterPill,
                active && styles.filterPillActive,
                pressed && styles.pressed,
              ]}>
              <Text style={[styles.filterText, active && styles.filterTextActive]}>
                {pill.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <View style={[styles.listWrap, { paddingHorizontal: horizontalPadding }]}>
        {sections.length === 0 ? (
          <View style={styles.emptyBox}>
            <Text style={styles.emptyTitle}>No notifications</Text>
            <Text style={styles.emptySub}>
              No notifications match the selected filter right now.
            </Text>
          </View>
        ) : (
          sections.map((section) => (
            <View key={section.group} style={styles.sectionBlock}>
              <Text style={styles.sectionLabel}>{section.group}</Text>
              <View style={styles.sectionList}>
                {section.items.map((item) => {
                  const iconSpec = resolveNotificationIcon(item);
                  return (
                    <Pressable
                      key={item.id}
                      onPress={() => markNotificationRead(item.id)}
                      accessibilityRole="button"
                      style={({ pressed }) => [
                        styles.notifCard,
                        pressed && styles.pressed,
                      ]}>
                      <View style={styles.notifInner}>
                        <View style={styles.iconCircle}>
                          <FigmaIcon
                            name={iconSpec.icon}
                            width={iconSpec.w}
                            height={iconSpec.h}
                          />
                        </View>
                        <View style={styles.notifBody}>
                          <Text style={styles.notifTitle}>{item.title}</Text>
                          <Text style={styles.notifDesc}>{item.body}</Text>
                          <Text style={styles.notifTime}>
                            {item.timestampLabel}
                          </Text>
                        </View>
                      </View>
                      {!item.read ? <View style={styles.unreadDot} /> : null}
                    </Pressable>
                  );
                })}
              </View>
            </View>
          ))
        )}
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: {
    backgroundColor: COLORS.white,
    paddingTop: 16,
    paddingBottom: 14,
    gap: 16,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  backCircle: {
    width: 40,
    height: 40,
    borderRadius: 9999,
    backgroundColor: '#F8F8F8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    flex: 1,
    marginLeft: 16,
    fontFamily: FONT_FAMILIES.plusJakartaBold,
    fontSize: 16,
    lineHeight: 24,
    color: '#1F1B11',
  },
  settingsBtn: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerSub: {
    fontFamily: FONT_FAMILIES.interRegular,
    fontSize: 16,
    lineHeight: 24,
    color: '#5F5E5E',
  },
  filtersRow: {
    maxHeight: 44,
    marginBottom: 20,
  },
  filtersContent: {
    gap: 8,
    alignItems: 'center',
  },
  filterPill: {
    backgroundColor: '#F8F8F8',
    borderRadius: 9999,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  filterPillActive: {
    backgroundColor: COLORS.brandYellow,
  },
  filterText: {
    fontFamily: FONT_FAMILIES.interMedium,
    fontSize: 14,
    lineHeight: 20,
    letterSpacing: 0.14,
    color: '#5F5E5E',
  },
  filterTextActive: {
    color: '#6F5600',
  },
  listWrap: {
    gap: 24,
    paddingBottom: 32,
  },
  sectionBlock: {
    gap: 12,
  },
  sectionLabel: {
    fontFamily: FONT_FAMILIES.interMedium,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 0.6,
    color: '#5F5E5E',
    textTransform: 'uppercase',
  },
  sectionList: {
    gap: 12,
  },
  notifCard: {
    backgroundColor: '#F8F8F8',
    borderRadius: 12,
    padding: 16,
    position: 'relative',
  },
  notifInner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 16,
  },
  iconCircle: {
    width: 48,
    height: 48,
    borderRadius: 9999,
    backgroundColor: '#EBE1D1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  notifBody: {
    flex: 1,
    gap: 4,
    paddingRight: 16,
  },
  notifTitle: {
    fontFamily: FONT_FAMILIES.interSemiBold,
    fontSize: 20,
    lineHeight: 28,
    color: '#1F1B11',
  },
  notifDesc: {
    fontFamily: FONT_FAMILIES.interRegular,
    fontSize: 14,
    lineHeight: 20,
    color: '#5F5E5E',
    paddingBottom: 6,
  },
  notifTime: {
    fontFamily: FONT_FAMILIES.interMedium,
    fontSize: 12,
    lineHeight: 16,
    color: '#C8C6C6',
  },
  unreadDot: {
    position: 'absolute',
    right: 16,
    top: 16,
    width: 8,
    height: 8,
    borderRadius: 9999,
    backgroundColor: COLORS.brandYellow,
  },
  emptyBox: {
    paddingVertical: SPACING.xl,
    alignItems: 'center',
    gap: 6,
  },
  emptyTitle: {
    fontFamily: FONT_FAMILIES.interSemiBold,
    fontSize: 16,
    color: '#1F1B11',
  },
  emptySub: {
    fontFamily: FONT_FAMILIES.interRegular,
    fontSize: 14,
    color: '#5F5E5E',
    textAlign: 'center',
  },
  pressed: {
    opacity: 0.82,
  },
});
