import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { MobileFrameModal } from '@/components';
import { COLORS, FONT_FAMILIES, RADII, SPACING } from '@/constants/theme';
import { SHADOWS } from '@/styles/shadows';

interface CalendarDateModalProps {
  visible: boolean;
  initialDate: string; // DD/MM/YYYY or ''
  onClose: () => void;
  onSelectDate: (formatted: string) => void;
}

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'] as const;

function parseDob(dob: string): { day: number; month: number; year: number } | null {
  const m = dob.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!m) return null;
  const day = parseInt(m[1], 10);
  const month = parseInt(m[2], 10) - 1;
  const year = parseInt(m[3], 10);
  if (month < 0 || month > 11 || day < 1 || day > 31) return null;
  return { day, month, year };
}

/**
 * Cross-platform calendar date picker modal with quick year & month navigation for Date of Birth.
 */
export function CalendarDateModal({
  visible,
  initialDate,
  onClose,
  onSelectDate,
}: CalendarDateModalProps) {
  const maxYear = new Date().getFullYear() - 18;
  const minYear = 1955;
  const parsed = parseDob(initialDate);

  const [viewYear, setViewYear] = useState(parsed?.year ?? Math.min(1998, maxYear));
  const [viewMonth, setViewMonth] = useState(parsed?.month ?? 0);
  const [showYearGrid, setShowYearGrid] = useState(false);

  const yearsList = useMemo(() => {
    const out: number[] = [];
    for (let y = maxYear; y >= minYear; y--) {
      out.push(y);
    }
    return out;
  }, [maxYear]);

  const calendarCells = useMemo(() => {
    const firstWeekday = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const cells: (number | null)[] = [];
    for (let i = 0; i < firstWeekday; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) cells.push(d);
    while (cells.length % 7 !== 0) cells.push(null);
    return cells;
  }, [viewYear, viewMonth]);

  const shiftMonth = (delta: number) => {
    let nextMonth = viewMonth + delta;
    let nextYear = viewYear;
    if (nextMonth < 0) {
      nextMonth = 11;
      nextYear = Math.max(minYear, viewYear - 1);
    } else if (nextMonth > 11) {
      nextMonth = 0;
      nextYear = Math.min(maxYear, viewYear + 1);
    }
    setViewMonth(nextMonth);
    setViewYear(nextYear);
  };

  const handlePickDay = (day: number) => {
    const dd = String(day).padStart(2, '0');
    const mm = String(viewMonth + 1).padStart(2, '0');
    onSelectDate(`${dd}/${mm}/${viewYear}`);
    onClose();
  };

  return (
    <MobileFrameModal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={styles.card} onPress={() => undefined}>
          <View style={styles.header}>
            <View>
              <Text style={styles.title}>Date of Birth</Text>
              <Text style={styles.sub}>Riders must be at least 18 years old</Text>
            </View>
            <Pressable onPress={onClose} hitSlop={8} accessibilityLabel="Close calendar">
              <Ionicons name="close" size={20} color={COLORS.textPrimary} />
            </Pressable>
          </View>

          <View style={styles.navBar}>
            <Pressable
              onPress={() => shiftMonth(-1)}
              hitSlop={6}
              accessibilityLabel="Previous month"
              style={({ pressed }) => [styles.navBtn, pressed && styles.pressed]}
            >
              <Ionicons name="chevron-back" size={18} color={COLORS.textPrimary} />
            </Pressable>

            <Pressable
              onPress={() => setShowYearGrid((prev) => !prev)}
              style={styles.monthYearBtn}
              accessibilityRole="button"
              accessibilityLabel="Choose year"
            >
              <Text style={styles.monthYearText}>
                {`${MONTHS[viewMonth]} ${viewYear}`}
              </Text>
              <Ionicons
                name={showYearGrid ? 'chevron-up' : 'chevron-down'}
                size={15}
                color={COLORS.brandGoldText}
              />
            </Pressable>

            <Pressable
              onPress={() => shiftMonth(1)}
              hitSlop={6}
              accessibilityLabel="Next month"
              style={({ pressed }) => [styles.navBtn, pressed && styles.pressed]}
            >
              <Ionicons name="chevron-forward" size={18} color={COLORS.textPrimary} />
            </Pressable>
          </View>

          {showYearGrid ? (
            <ScrollView
              style={styles.yearScroll}
              contentContainerStyle={styles.yearGrid}
              showsVerticalScrollIndicator={false}
            >
              {yearsList.map((yr) => {
                const active = yr === viewYear;
                return (
                  <Pressable
                    key={yr}
                    onPress={() => {
                      setViewYear(yr);
                      setShowYearGrid(false);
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
            </ScrollView>
          ) : (
            <View style={styles.gridWrap}>
              <View style={styles.weekHeader}>
                {WEEKDAYS.map((wd) => (
                  <Text key={wd} style={styles.weekLabel}>
                    {wd}
                  </Text>
                ))}
              </View>

              <View style={styles.daysGrid}>
                {calendarCells.map((day, idx) => {
                  if (!day) {
                    return <View key={`empty-${idx}`} style={styles.dayCell} />;
                  }
                  const selected =
                    parsed?.day === day &&
                    parsed?.month === viewMonth &&
                    parsed?.year === viewYear;
                  return (
                    <Pressable
                      key={day}
                      onPress={() => handlePickDay(day)}
                      style={[styles.dayCell, selected && styles.dayCellSelected]}
                    >
                      <Text
                        style={[
                          styles.dayText,
                          selected && styles.dayTextSelected,
                        ]}
                      >
                        {day}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          )}
        </Pressable>
      </Pressable>
    </MobileFrameModal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: SPACING.lg,
  },
  card: {
    width: '100%',
    maxWidth: 364,
    backgroundColor: COLORS.white,
    borderRadius: 20,
    padding: SPACING.xl,
    gap: SPACING.md,
    ...SHADOWS.card,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  title: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 16,
    color: COLORS.textPrimary,
  },
  sub: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 11.5,
    color: COLORS.textMuted,
  },
  navBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F9F9FA',
    borderRadius: RADII.md,
    padding: 6,
  },
  navBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: COLORS.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthYearBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  monthYearText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 14,
    color: COLORS.textPrimary,
  },
  yearScroll: {
    maxHeight: 220,
  },
  yearGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingVertical: 4,
  },
  yearCell: {
    width: '22%',
    flexGrow: 1,
    paddingVertical: 8,
    borderRadius: RADII.sm,
    backgroundColor: '#F9F9FA',
    alignItems: 'center',
  },
  yearCellActive: {
    backgroundColor: COLORS.brandYellow,
  },
  yearCellText: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 13,
    color: COLORS.textPrimary,
  },
  yearCellTextActive: {
    fontFamily: FONT_FAMILIES.poppinsBold,
  },
  gridWrap: {
    gap: 6,
  },
  weekHeader: {
    flexDirection: 'row',
  },
  weekLabel: {
    width: '14.28%',
    textAlign: 'center',
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 11.5,
    color: COLORS.textPlaceholder,
  },
  daysGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  dayCell: {
    width: '14.28%',
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
  },
  dayCellSelected: {
    backgroundColor: COLORS.brandYellow,
  },
  dayText: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 13,
    color: COLORS.textPrimary,
  },
  dayTextSelected: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    color: COLORS.brandDarkOnYellow,
  },
  pressed: {
    opacity: 0.75,
  },
});
