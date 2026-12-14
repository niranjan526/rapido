import { Ionicons } from '@expo/vector-icons';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useState,
} from 'react';
import {
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { COLORS, FONT_FAMILIES, RADII, SPACING } from '@/constants/theme';
import { SHADOWS } from '@/styles/shadows';

export interface MobileAlertButton {
  text: string;
  style?: 'default' | 'cancel' | 'destructive';
  onPress?: () => void;
}

export interface MobileAlertOptions {
  title: string;
  message?: string;
  buttons?: MobileAlertButton[];
  cancelable?: boolean;
}

export interface MobileToastOptions {
  title: string;
  message?: string;
  tone?: 'info' | 'success' | 'warning' | 'danger';
  durationMs?: number;
}

interface PortalEntry {
  id: string;
  node: React.ReactNode;
}

interface MobileFramePortalContextValue {
  setEntry: (id: string, node: React.ReactNode | null) => void;
  showAlert: (options: MobileAlertOptions) => void;
  showToast: (options: MobileToastOptions) => void;
}

const MobileFramePortalContext =
  createContext<MobileFramePortalContextValue | null>(null);

let globalAlertHandler: ((options: MobileAlertOptions) => void) | null = null;
let globalToastHandler: ((options: MobileToastOptions) => void) | null = null;

/**
 * Imperative in-frame alert helper that renders inside the mobile app frame
 * rather than invoking browser window.alert/confirm outside the frame.
 */
export function showMobileAlert(
  title: string,
  message?: string,
  buttons?: MobileAlertButton[],
  cancelable = true
) {
  globalAlertHandler?.({ title, message, buttons, cancelable });
}

/**
 * Imperative in-frame toast notification constrained to the mobile app frame.
 */
export function showMobileToast(options: MobileToastOptions) {
  globalToastHandler?.(options);
}

export function useMobileFrameAlert() {
  const ctx = useContext(MobileFramePortalContext);
  return {
    showAlert: ctx?.showAlert ?? ((opts: MobileAlertOptions) => globalAlertHandler?.(opts)),
    showToast: ctx?.showToast ?? ((opts: MobileToastOptions) => globalToastHandler?.(opts)),
  };
}

/**
 * Hosts all web modals, bottom sheets, alerts, and notification banners
 * directly inside the MobileFrameShell boundaries instead of document.body portals.
 */
export function MobileFramePortalProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const [entries, setEntries] = useState<PortalEntry[]>([]);
  const [alertState, setAlertState] = useState<MobileAlertOptions | null>(null);
  const [toastState, setToastState] = useState<MobileToastOptions | null>(null);

  const setEntry = useCallback((id: string, node: React.ReactNode | null) => {
    setEntries((prev) => {
      const idx = prev.findIndex((item) => item.id === id);
      if (node === null) {
        if (idx === -1) return prev;
        return prev.filter((item) => item.id !== id);
      }
      if (idx === -1) {
        return [...prev, { id, node }];
      }
      const next = [...prev];
      next[idx] = { id, node };
      return next;
    });
  }, []);

  const showAlert = useCallback((options: MobileAlertOptions) => {
    setAlertState(options);
  }, []);

  const showToast = useCallback((options: MobileToastOptions) => {
    setToastState(options);
  }, []);

  useEffect(() => {
    globalAlertHandler = showAlert;
    globalToastHandler = showToast;
    return () => {
      if (globalAlertHandler === showAlert) globalAlertHandler = null;
      if (globalToastHandler === showToast) globalToastHandler = null;
    };
  }, [showAlert, showToast]);

  useEffect(() => {
    if (!toastState) return;
    const timer = setTimeout(() => {
      setToastState(null);
    }, toastState.durationMs ?? 3200);
    return () => clearTimeout(timer);
  }, [toastState]);

  const contextValue = useMemo<MobileFramePortalContextValue>(
    () => ({ setEntry, showAlert, showToast }),
    [setEntry, showAlert, showToast]
  );

  const alertButtons: MobileAlertButton[] =
    alertState?.buttons && alertState.buttons.length > 0
      ? alertState.buttons
      : [{ text: 'OK', style: 'default' }];

  const dismissAlert = () => {
    if (alertState?.cancelable !== false) {
      setAlertState(null);
    }
  };

  const toastToneColor =
    toastState?.tone === 'success'
      ? COLORS.successGreen
      : toastState?.tone === 'danger'
        ? COLORS.dangerRed
        : toastState?.tone === 'warning'
          ? COLORS.brandGoldText
          : COLORS.textPrimary;

  return (
    <MobileFramePortalContext.Provider value={contextValue}>
      <View style={styles.hostRoot}>
        {children}

        <View pointerEvents="box-none" style={styles.portalOverlay}>
          {entries.map((entry) => (
            <View
              key={entry.id}
              pointerEvents="box-none"
              style={styles.entryWrap}
            >
              {entry.node}
            </View>
          ))}

          {toastState ? (
            <View
              pointerEvents="box-none"
              style={[
                styles.toastAnchor,
                { top: Math.max(insets.top, SPACING.sm) + SPACING.xs },
              ]}
            >
              <Pressable
                onPress={() => setToastState(null)}
                style={styles.toastBanner}
              >
                <View
                  style={[styles.toastAccent, { backgroundColor: toastToneColor }]}
                />
                <View style={styles.toastCopy}>
                  <Text style={styles.toastTitle} numberOfLines={1}>
                    {toastState.title}
                  </Text>
                  {toastState.message ? (
                    <Text style={styles.toastMessage} numberOfLines={2}>
                      {toastState.message}
                    </Text>
                  ) : null}
                </View>
                <Ionicons name="close" size={16} color={COLORS.textMuted} />
              </Pressable>
            </View>
          ) : null}

          {alertState ? (
            <View style={styles.alertBackdrop}>
              <Pressable style={styles.backdropPress} onPress={dismissAlert} />
              <View style={styles.alertCard}>
                <Text style={styles.alertTitle}>{alertState.title}</Text>
                {alertState.message ? (
                  <Text style={styles.alertMessage}>{alertState.message}</Text>
                ) : null}
                <View style={styles.alertButtonRow}>
                  {alertButtons.map((btn, index) => {
                    const isCancel = btn.style === 'cancel';
                    const isDestructive = btn.style === 'destructive';
                    return (
                      <Pressable
                        key={`${btn.text}-${index}`}
                        onPress={() => {
                          setAlertState(null);
                          btn.onPress?.();
                        }}
                        style={({ pressed }) => [
                          styles.alertBtn,
                          isCancel
                            ? styles.alertBtnCancel
                            : isDestructive
                              ? styles.alertBtnDestructive
                              : styles.alertBtnPrimary,
                          pressed && styles.pressed,
                        ]}
                      >
                        <Text
                          style={[
                            styles.alertBtnText,
                            isCancel
                              ? styles.alertBtnTextCancel
                              : isDestructive
                                ? styles.alertBtnTextDestructive
                                : styles.alertBtnTextPrimary,
                          ]}
                        >
                          {btn.text}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            </View>
          ) : null}
        </View>
      </View>
    </MobileFramePortalContext.Provider>
  );
}

interface MobileFrameModalProps {
  visible: boolean;
  onRequestClose?: () => void;
  transparent?: boolean;
  animationType?: 'none' | 'slide' | 'fade';
  statusBarTranslucent?: boolean;
  children: React.ReactNode;
}

/**
 * Drop-in replacement for React Native's Modal that portals into MobileFramePortalProvider
 * on web so backdrops, bottom sheets, and dialogs stay strictly inside the mobile frame.
 */
export function MobileFrameModal({
  visible,
  onRequestClose,
  transparent = true,
  animationType = 'fade',
  statusBarTranslucent = true,
  children,
}: MobileFrameModalProps) {
  const id = useId();
  const portal = useContext(MobileFramePortalContext);
  const shouldPortal = Platform.OS === 'web' && portal !== null;

  useEffect(() => {
    if (!shouldPortal || !portal) return;
    portal.setEntry(id, visible ? children : null);
  }, [shouldPortal, portal, id, visible, children]);

  useEffect(() => {
    if (!shouldPortal || !portal) return;
    return () => {
      portal.setEntry(id, null);
    };
  }, [shouldPortal, portal, id]);

  useEffect(() => {
    if (
      !shouldPortal ||
      !visible ||
      !onRequestClose ||
      typeof window === 'undefined'
    ) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onRequestClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [shouldPortal, visible, onRequestClose]);

  if (Platform.OS !== 'web') {
    return (
      <Modal
        visible={visible}
        transparent={transparent}
        animationType={animationType}
        statusBarTranslucent={statusBarTranslucent}
        onRequestClose={onRequestClose}
      >
        {children}
      </Modal>
    );
  }

  if (!shouldPortal) {
    if (!visible) return null;
    return (
      <View pointerEvents="box-none" style={styles.entryWrap}>
        {children}
      </View>
    );
  }

  return null;
}

const styles = StyleSheet.create({
  hostRoot: {
    flex: 1,
    width: '100%',
    height: '100%',
    position: 'relative',
  },
  portalOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 9999,
  },
  entryWrap: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  toastAnchor: {
    position: 'absolute',
    left: SPACING.md,
    right: SPACING.md,
    zIndex: 10000,
  },
  toastBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    backgroundColor: COLORS.white,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    paddingVertical: SPACING.sm,
    paddingHorizontal: SPACING.md,
    ...SHADOWS.card,
  },
  toastAccent: {
    width: 4,
    alignSelf: 'stretch',
    borderRadius: 2,
  },
  toastCopy: {
    flex: 1,
    gap: 1,
  },
  toastTitle: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 12.5,
    color: COLORS.textPrimary,
  },
  toastMessage: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 11,
    color: COLORS.textMuted,
  },
  alertBackdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: SPACING.xl,
    zIndex: 10001,
  },
  backdropPress: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  alertCard: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: COLORS.white,
    borderRadius: RADII.xl,
    padding: SPACING.xl,
    gap: SPACING.md,
    ...SHADOWS.card,
  },
  alertTitle: {
    fontFamily: FONT_FAMILIES.poppinsBold,
    fontSize: 17,
    color: COLORS.textPrimary,
  },
  alertMessage: {
    fontFamily: FONT_FAMILIES.poppinsRegular,
    fontSize: 13,
    lineHeight: 19,
    color: COLORS.textSecondary,
  },
  alertButtonRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginTop: SPACING.xs,
  },
  alertBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: RADII.md,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.md,
  },
  alertBtnPrimary: {
    backgroundColor: COLORS.brandYellow,
  },
  alertBtnCancel: {
    backgroundColor: COLORS.surfaceMuted,
  },
  alertBtnDestructive: {
    backgroundColor: COLORS.dangerRed,
  },
  alertBtnText: {
    fontFamily: FONT_FAMILIES.poppinsSemiBold,
    fontSize: 13,
  },
  alertBtnTextPrimary: {
    color: COLORS.brandDarkOnYellow,
  },
  alertBtnTextCancel: {
    color: COLORS.textPrimary,
  },
  alertBtnTextDestructive: {
    color: COLORS.white,
  },
  pressed: {
    opacity: 0.84,
  },
});
