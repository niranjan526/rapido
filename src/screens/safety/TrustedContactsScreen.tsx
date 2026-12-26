import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import {
  BottomSheetModal,
  FigmaIcon,
  PrimaryButton,
  ScreenContainer,
} from '@/components';
import { COLORS, FONT_FAMILIES } from '@/constants/theme';
import { useAppState } from '@/hooks/AppStateContext';
import type { RootStackParamList } from '@/types';

type Props = NativeStackScreenProps<RootStackParamList, 'TrustedContacts'>;

/**
 * Trusted Contacts screen matching Figma Prototype node `1626:1032`.
 */
export function TrustedContactsScreen({ navigation }: Props) {
  const { trustedContacts, removeTrustedContact } = useAppState();
  const [pendingRemove, setPendingRemove] = useState<{
    id: string;
    name: string;
  } | null>(null);

  return (
    <ScreenContainer scrollable backgroundColor="#F7F7F7" edges={['top', 'bottom']}>
      <View style={styles.header}>
        <Pressable
          onPress={() => navigation.goBack()}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Back"
          style={({ pressed }) => [styles.backBtn, pressed && styles.pressed]}>
          <FigmaIcon name="tc-back" width={16} height={16} />
        </Pressable>
        <Text style={styles.headerTitle}>Trusted Contacts</Text>
        <View style={styles.headerSpacer} />
      </View>

      <View style={styles.main}>
        <View style={styles.introCard}>
          <View style={styles.heroCircle}>
            <FigmaIcon name="tc-hero" width={28} height={20} />
          </View>
          <Text style={styles.introTitle}>Your trusted contacts</Text>
          <Text style={styles.introBody}>
            Add people you trust to contact quickly during your ride or an emergency.
          </Text>
        </View>

        <View style={styles.sectionBlock}>
          <Text style={styles.sectionLabel}>SAVED CONTACTS</Text>
          {trustedContacts.length > 0 ? (
            <View style={styles.contactsCard}>
              {trustedContacts.map((contact, index) => (
                <View
                  key={contact.id}
                  style={[
                    styles.contactRow,
                    index < trustedContacts.length - 1 && styles.rowDivider,
                  ]}>
                  <View style={styles.contactLeft}>
                    <View style={styles.personCircle}>
                      <FigmaIcon name="tc-person" width={16} height={16} />
                    </View>
                    <View style={styles.contactInfo}>
                      <Text style={styles.contactName}>{contact.name}</Text>
                      <Text style={styles.contactPhone}>{contact.phone}</Text>
                    </View>
                  </View>
                  <Pressable
                    onPress={() =>
                      setPendingRemove({ id: contact.id, name: contact.name })
                    }
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel={`More options for ${contact.name}`}
                    style={({ pressed }) => [styles.dotsBtn, pressed && styles.pressed]}>
                    <FigmaIcon name="tc-dots" width={4} height={16} />
                  </Pressable>
                </View>
              ))}
            </View>
          ) : (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyTitle}>No Trusted Contacts Yet</Text>
              <Text style={styles.emptySub}>
                Add someone you trust so safety ride details are ready when needed.
              </Text>
            </View>
          )}
        </View>

        <Pressable
          onPress={() => navigation.navigate('AddTrustedContact')}
          accessibilityRole="button"
          style={({ pressed }) => [styles.addBtn, pressed && styles.pressed]}>
          <FigmaIcon name="tc-plus" width={15} height={15} />
          <Text style={styles.addBtnText}>ADD TRUSTED CONTACT</Text>
        </Pressable>

        <View style={styles.infoCardWrap}>
          <View style={styles.infoCard}>
            <FigmaIcon name="tc-shield" width={16} height={27} />
            <View style={styles.infoTextCol}>
              <Text style={styles.infoTitle}>How trusted contacts help</Text>
              <Text style={styles.infoBody}>
                Your trusted contacts can be notified when you share a ride or activate Emergency SOS.
              </Text>
            </View>
          </View>
        </View>
      </View>

      <BottomSheetModal
        visible={Boolean(pendingRemove)}
        onClose={() => setPendingRemove(null)}
        title="Remove Trusted Contact">
        <View style={styles.modalBody}>
          <Text style={styles.modalText}>
            {`Remove ${pendingRemove?.name ?? 'this contact'} from your saved trusted contacts?`}
          </Text>
          <PrimaryButton
            label="Remove Contact"
            variant="danger"
            onPress={() => {
              if (pendingRemove) {
                void removeTrustedContact(pendingRemove.id);
              }
              setPendingRemove(null);
            }}
          />
          <PrimaryButton
            label="Keep Contact"
            variant="secondary"
            onPress={() => setPendingRemove(null)}
          />
        </View>
      </BottomSheetModal>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: {
    height: 56,
    backgroundColor: '#FCF9F8',
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
  },
  backBtn: {
    width: 36,
    height: 48,
    justifyContent: 'center',
    alignItems: 'flex-start',
  },
  headerTitle: {
    flex: 1,
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 22,
    lineHeight: 28,
    letterSpacing: -0.22,
    color: '#1C1B1B',
  },
  headerSpacer: {
    width: 36,
  },
  main: {
    flex: 1,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 32,
    gap: 24,
  },
  introCard: {
    backgroundColor: COLORS.white,
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
    gap: 12,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  heroCircle: {
    width: 48,
    height: 48,
    borderRadius: 9999,
    backgroundColor: '#FFDF90',
    alignItems: 'center',
    justifyContent: 'center',
  },
  introTitle: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 16,
    lineHeight: 24,
    color: '#1C1B1B',
    textAlign: 'center',
  },
  introBody: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 14,
    lineHeight: 20,
    color: '#4E4633',
    textAlign: 'center',
  },
  sectionBlock: {
    gap: 12,
  },
  sectionLabel: {
    paddingHorizontal: 8,
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 0.6,
    color: '#4E4633',
    textTransform: 'uppercase',
  },
  contactsCard: {
    backgroundColor: COLORS.white,
    borderRadius: 12,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 12,
    elevation: 2,
    overflow: 'hidden',
  },
  contactRow: {
    height: 64,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  rowDivider: {
    borderBottomWidth: 1,
    borderBottomColor: '#F3F3F3',
  },
  contactLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  personCircle: {
    width: 40,
    height: 40,
    borderRadius: 9999,
    backgroundColor: '#E5E2E1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  contactInfo: {
    gap: 2,
  },
  contactName: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 16,
    lineHeight: 24,
    color: '#1C1B1B',
  },
  contactPhone: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 14,
    lineHeight: 20,
    color: '#4E4633',
  },
  dotsBtn: {
    width: 40,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyCard: {
    backgroundColor: COLORS.white,
    borderRadius: 12,
    padding: 20,
    alignItems: 'center',
    gap: 4,
  },
  emptyTitle: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 16,
    color: '#1C1B1B',
  },
  emptySub: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 14,
    color: '#4E4633',
    textAlign: 'center',
  },
  addBtn: {
    height: 56,
    borderRadius: 8,
    backgroundColor: COLORS.brandYellow,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    shadowColor: '#FDCB2D',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 2,
  },
  addBtnText: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 16,
    lineHeight: 24,
    color: '#1A1A1A',
  },
  infoCardWrap: {
    paddingTop: 24,
  },
  infoCard: {
    backgroundColor: COLORS.white,
    borderRadius: 12,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 16,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  infoTextCol: {
    flex: 1,
    gap: 4,
  },
  infoTitle: {
    fontFamily: FONT_FAMILIES.poppinsMedium,
    fontSize: 16,
    lineHeight: 24,
    color: '#1C1B1B',
  },
  infoBody: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 14,
    lineHeight: 19.25,
    color: '#4E4633',
  },
  modalBody: {
    gap: 12,
  },
  modalText: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 14,
    lineHeight: 20,
    color: '#4E4633',
  },
  pressed: {
    opacity: 0.85,
  },
});
