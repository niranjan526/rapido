import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';

import { useAppState } from '@/hooks/AppStateContext';
import {
  BackendNotConfiguredError,
  backendConfig,
  riderProfileService,
  type PayoutAccountDto,
  type RiderDocumentDto,
  type RiderEarningsBreakdownDto,
  type RiderOrderEarningDto,
  type RiderProfileDetailsDto,
  type RiderVehicleDto,
  type RiderWalletTxDto,
} from '@/services/backendContract';

export type RiderDocStatus = RiderDocumentDto['status'];
export type RiderProfileDetails = RiderProfileDetailsDto;
export type RiderVehicleDetails = RiderVehicleDto;
export type RiderDocumentRecord = RiderDocumentDto;
export type RiderOrderEarning = RiderOrderEarningDto;
export type RiderWalletTx = RiderWalletTxDto;

export interface RiderEarningsHistoryEntry {
  id: string;
  title: string;
  subtitle: string;
  amountInr: number;
  isDeduction?: boolean;
}

export interface RiderServiceToggle {
  id: string;
  name: string;
  description: string;
  enabled: boolean;
  locked?: boolean;
}

export interface RiderSupportTicket {
  id: string;
  issueType: string;
  txnId: string;
  amountInr: string;
  description: string;
  attachmentName?: string;
  createdAtLabel: string;
}

export interface RiderProfileActionResult<T = unknown> {
  ok: boolean;
  data?: T;
  error?: string;
}

export const REQUIRED_KYC_DOCUMENTS: {
  key: RiderDocumentDto['key'];
  title: string;
  subtitle: string;
}[] = [
  {
    key: 'aadhaarCard',
    title: 'Aadhaar Verification',
    subtitle: 'Government identity & address KYC',
  },
  {
    key: 'drivingLicence',
    title: 'Driving Licence',
    subtitle: 'Valid commercial / two-wheeler licence',
  },
  {
    key: 'selfieId',
    title: 'Selfie & Captain ID Verification',
    subtitle: 'Live selfie & captain verification badge',
  },
  {
    key: 'vehicleRc',
    title: 'Vehicle Registration (RC)',
    subtitle: 'Active registration certificate linked to plate',
  },
  {
    key: 'insurance',
    title: 'Vehicle Insurance',
    subtitle: 'Valid third-party or comprehensive cover',
  },
];

interface RiderProfileContextValue {
  isLoading: boolean;
  isSyncing: boolean;
  isBackendConfigured: boolean;
  backendError: string | null;
  profile: RiderProfileDetails;
  vehicle: RiderVehicleDetails | null;
  documents: RiderDocumentRecord[];
  orders: RiderOrderEarning[];
  earningsHistory: RiderEarningsHistoryEntry[];
  walletTransactions: RiderWalletTx[];
  services: RiderServiceToggle[];
  tickets: RiderSupportTicket[];

  todayEarningsInr: number | null;
  weeklyEarningsInr: number | null;
  monthlyEarningsInr: number | null;
  totalEarningsInr: number | null;
  completedRidesToday: number | null;
  completedRidesTotal: number | null;
  incentivesEarnedInr: number | null;
  commissionTotalInr: number | null;
  walletBalanceInr: number | null;
  transfersRemaining: number | null;
  payoutAccountLabel: string;
  payoutAccounts: PayoutAccountDto[];
  appLanguage: string;
  notificationLanguage: string;

  reloadProfile: () => Promise<void>;
  updateProfile: (
    patch: Partial<RiderProfileDetails>
  ) => Promise<RiderProfileActionResult<RiderProfileDetails>>;
  updateProfilePhoto: (
    uri: string,
    fileName?: string,
    mimeType?: string | null,
    webFile?: Blob | null
  ) => Promise<RiderProfileActionResult<{ avatarUri: string }>>;
  uploadDocumentUpdate: (
    key: RiderDocumentRecord['key'],
    fileName: string,
    fileUri?: string,
    mimeType?: string,
    webFile?: Blob | null
  ) => Promise<RiderProfileActionResult<RiderDocumentRecord>>;
  withdrawFromWallet: (
    amountInr: number,
    destination: string,
    payoutAccountId?: string
  ) => Promise<RiderProfileActionResult<RiderWalletTx>>;
  addPayoutAccount: (payload: {
    accountType: 'bank' | 'upi';
    holderName?: string;
    accountNumber?: string;
    ifscCode?: string;
    upiId?: string;
    isPrimary?: boolean;
  }) => Promise<RiderProfileActionResult<PayoutAccountDto>>;
  syncPayoutStatus: (
    payoutId: string
  ) => Promise<RiderProfileActionResult<{ synced: boolean; status: string; gatewayUtr?: string | null }>>;
  setAppLanguage: (lang: string) => void;
  setNotificationLanguage: (lang: string) => void;
  submitSupportTicket: (
    payload: Omit<RiderSupportTicket, 'id' | 'createdAtLabel'>
  ) => Promise<RiderProfileActionResult<RiderSupportTicket>>;
}

const RiderProfileContext = createContext<RiderProfileContextValue | null>(null);

function extractError(err: unknown, fallback: string): string {
  if (err instanceof BackendNotConfiguredError) {
    return `${err.message}. Configure EXPO_PUBLIC_API_BASE_URL to load live rider profile, KYC, and earnings data.`;
  }
  if (err instanceof Error && err.message.trim()) {
    return err.message;
  }
  return fallback;
}

const DEFAULT_SERVICES: RiderServiceToggle[] = [
  {
    id: 'svc-bike',
    name: 'Bike Taxi',
    description: 'Standard commuter rides in your zone',
    enabled: false,
    locked: true,
  },
  {
    id: 'svc-pass',
    name: 'Ultra Pass Commutes',
    description: 'Route Pass & Distance Pass bookings',
    enabled: false,
    locked: true,
  },
];

export function RiderProfileProvider({ children }: { children: React.ReactNode }) {
  const { user, appRole, updateUserProfile } = useAppState();

  const [isLoading, setIsLoading] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [backendError, setBackendError] = useState<string | null>(
    backendConfig.isConfigured
      ? null
      : 'Rider profile & earnings backend is not configured (EXPO_PUBLIC_API_BASE_URL missing).'
  );

  const [remoteProfile, setRemoteProfile] = useState<RiderProfileDetails | null>(null);
  const [localAvatarUri, setLocalAvatarUri] = useState<string | undefined>(undefined);
  const [vehicle, setVehicle] = useState<RiderVehicleDetails | null>(null);
  const [documents, setDocuments] = useState<RiderDocumentRecord[]>([]);
  const [orders, setOrders] = useState<RiderOrderEarning[]>([]);
  const [walletTransactions, setWalletTransactions] = useState<RiderWalletTx[]>([]);
  const [payoutAccounts, setPayoutAccounts] = useState<PayoutAccountDto[]>([]);
  const [earnings, setEarnings] = useState<RiderEarningsBreakdownDto | null>(null);
  const [tickets, setTickets] = useState<RiderSupportTicket[]>([]);
  const [appLanguage, setAppLanguage] = useState('English');
  const [notificationLanguage, setNotificationLanguage] = useState('English');

  const profile = useMemo<RiderProfileDetails>(
    () => ({
      fullName: remoteProfile?.fullName || user.fullName || '',
      phone: remoteProfile?.phone || user.phone || '',
      email: remoteProfile?.email || user.email || '',
      gender: remoteProfile?.gender || '',
      dob: remoteProfile?.dob || '',
      languagesSpoken: remoteProfile?.languagesSpoken || '',
      emergencyContact: remoteProfile?.emergencyContact || '',
      captainId: remoteProfile?.captainId || '',
      accountStatus:
        remoteProfile?.accountStatus ||
        (backendError ? 'Sync pending' : 'Unverified'),
      rating: remoteProfile?.rating ?? null,
      ordersCount: remoteProfile?.ordersCount ?? null,
      yearsActive: remoteProfile?.yearsActive || '',
      bloodGroup: remoteProfile?.bloodGroup || '',
      validUpto: remoteProfile?.validUpto || '',
      avatarUri: localAvatarUri ?? remoteProfile?.avatarUri ?? user.avatarUri,
      autoAcceptRides: remoteProfile?.autoAcceptRides ?? false,
    }),
    [remoteProfile, user.avatarUri, user.email, user.fullName, user.phone, localAvatarUri, backendError]
  );

  const earningsHistory = useMemo<RiderEarningsHistoryEntry[]>(
    () =>
      orders.map((ord) => ({
        id: ord.id,
        title: `${ord.orderCode} • ${ord.pickup} → ${ord.drop}`,
        subtitle: `${ord.dateTime} • Fare ₹${ord.baseFareInr} • Fee -₹${ord.platformFeeInr}`,
        amountInr: ord.netEarningInr,
        isDeduction: ord.netEarningInr < 0,
      })),
    [orders]
  );

  const reloadProfile = useCallback(async () => {
    if (!backendConfig.isConfigured) {
      setIsLoading(false);
      setIsSyncing(false);
      setRemoteProfile(null);
      setVehicle(null);
      setDocuments([]);
      setOrders([]);
      setWalletTransactions([]);
      setEarnings(null);
      setBackendError(
        'Rider profile & earnings backend is not configured (EXPO_PUBLIC_API_BASE_URL missing).'
      );
      return;
    }

    setIsLoading(true);
    setBackendError(null);
    try {
      const [snapshot, accounts] = await Promise.all([
        riderProfileService.fetchProfileSnapshot(user.id || undefined),
        riderProfileService.listPayoutAccounts().catch(() => []),
      ]);
      setRemoteProfile(snapshot.profile);
      setVehicle(snapshot.vehicle);
      setDocuments(snapshot.documents);
      setOrders(snapshot.orders);
      setWalletTransactions(snapshot.walletTransactions);
      setEarnings(snapshot.earnings);
      setPayoutAccounts(accounts);
    } catch (err) {
      setBackendError(
        extractError(err, 'Unable to load rider profile and earnings data.')
      );
    } finally {
      setIsLoading(false);
    }
  }, [user.id]);

  useEffect(() => {
    if (appRole !== 'captain' || !backendConfig.isConfigured) {
      return;
    }
    let active = true;
    riderProfileService
      .fetchProfileSnapshot(user.id || undefined)
      .then((snapshot) => {
        if (!active) return;
        setRemoteProfile(snapshot.profile);
        setVehicle(snapshot.vehicle);
        setDocuments(snapshot.documents);
        setOrders(snapshot.orders);
        setWalletTransactions(snapshot.walletTransactions);
        setEarnings(snapshot.earnings);
        setBackendError(null);
      })
      .catch((err) => {
        if (!active) return;
        setBackendError(
          extractError(err, 'Unable to load rider profile and earnings data.')
        );
      });
    return () => {
      active = false;
    };
  }, [appRole, user.id]);

  const updateProfile = useCallback(
    async (
      patch: Partial<RiderProfileDetails>
    ): Promise<RiderProfileActionResult<RiderProfileDetails>> => {
      setIsSyncing(true);
      try {
        const updated = await riderProfileService.updateProfile({
          fullName: patch.fullName,
          email: patch.email,
          emergencyContact: patch.emergencyContact,
          languagesSpoken: patch.languagesSpoken,
          bloodGroup: patch.bloodGroup,
          autoAcceptRides: patch.autoAcceptRides,
        });
        setRemoteProfile(updated);
        updateUserProfile({
          fullName: updated.fullName,
          email: updated.email,
          phone: updated.phone,
        });
        return { ok: true, data: updated };
      } catch (err) {
        return {
          ok: false,
          error: extractError(
            err,
            'Profile update failed: backend integration pending.'
          ),
        };
      } finally {
        setIsSyncing(false);
      }
    },
    [updateUserProfile]
  );

  const updateProfilePhoto = useCallback(
    async (
      uri: string,
      fileName?: string,
      mimeType?: string | null,
      webFile?: Blob | null
    ): Promise<RiderProfileActionResult<{ avatarUri: string }>> => {
      setLocalAvatarUri(uri);
      if (!backendConfig.isConfigured) {
        return {
          ok: false,
          error: 'Profile photo upload requires a configured rider backend.',
        };
      }
      setIsSyncing(true);
      try {
        const uploaded = await riderProfileService.uploadProfilePhoto({
          fileUri: uri,
          fileName: fileName || 'rider-profile.jpg',
          mimeType: mimeType ?? undefined,
          webFile: webFile ?? undefined,
        });
        const resolvedUrl = uploaded.avatarUri || uri;
        setLocalAvatarUri(resolvedUrl);
        setRemoteProfile((prev) =>
          prev ? { ...prev, avatarUri: resolvedUrl } : prev
        );
        updateUserProfile({ avatarUri: resolvedUrl });
        return { ok: true, data: { avatarUri: resolvedUrl } };
      } catch (err) {
        return {
          ok: false,
          error: extractError(
            err,
            'Unable to upload profile photo right now.'
          ),
        };
      } finally {
        setIsSyncing(false);
      }
    },
    [updateUserProfile]
  );

  const uploadDocumentUpdate = useCallback(
    async (
      key: RiderDocumentRecord['key'],
      fileName: string,
      fileUri?: string,
      mimeType?: string,
      webFile?: Blob | null
    ): Promise<RiderProfileActionResult<RiderDocumentRecord>> => {
      setIsSyncing(true);
      try {
        const updated = await riderProfileService.uploadDocument({
          key,
          fileName,
          fileUri,
          mimeType,
          webFile,
        });
        setDocuments((prev) => {
          const exists = prev.some((d) => d.key === key);
          return exists
            ? prev.map((d) => (d.key === key ? updated : d))
            : [...prev, updated];
        });
        return { ok: true, data: updated };
      } catch (err) {
        return {
          ok: false,
          error: extractError(
            err,
            'KYC upload requires a configured rider backend.'
          ),
        };
      } finally {
        setIsSyncing(false);
      }
    },
    []
  );

  const withdrawFromWallet = useCallback(
    async (
      amountInr: number,
      destination: string,
      payoutAccountId?: string
    ): Promise<RiderProfileActionResult<RiderWalletTx>> => {
      if (Number.isNaN(amountInr) || amountInr < 100) {
        return { ok: false, error: 'Minimum withdrawal amount is ₹100.' };
      }
      if (
        earnings?.walletBalanceInr !== null &&
        earnings?.walletBalanceInr !== undefined &&
        amountInr > earnings.walletBalanceInr
      ) {
        return { ok: false, error: 'Amount exceeds your available wallet balance.' };
      }
      setIsSyncing(true);
      try {
        const res = await riderProfileService.requestWithdrawal({
          amountInr,
          destinationLabel: destination,
          payoutAccountId,
        });
        setWalletTransactions((prev) => [res.transaction, ...prev]);
        setEarnings((prev) =>
          prev ? { ...prev, walletBalanceInr: res.walletBalanceInr } : prev
        );
        return { ok: true, data: res.transaction };
      } catch (err) {
        return {
          ok: false,
          error: extractError(
            err,
            'Withdrawal failed: payout backend is not configured.'
          ),
        };
      } finally {
        setIsSyncing(false);
      }
    },
    [earnings]
  );

  const addPayoutAccount = useCallback<RiderProfileContextValue['addPayoutAccount']>(
    async (payload) => {
      setIsSyncing(true);
      try {
        const created = await riderProfileService.addPayoutAccount(payload);
        const accounts = await riderProfileService.listPayoutAccounts().catch(() => [created]);
        setPayoutAccounts(accounts);
        setEarnings((prev) =>
          prev ? { ...prev, payoutAccountLabel: created.accountLabel } : prev
        );
        return { ok: true, data: created };
      } catch (err) {
        return {
          ok: false,
          error: extractError(err, 'Unable to save bank / UPI payout account.'),
        };
      } finally {
        setIsSyncing(false);
      }
    },
    []
  );

  const syncPayoutStatus = useCallback<RiderProfileContextValue['syncPayoutStatus']>(
    async (payoutId) => {
      setIsSyncing(true);
      try {
        const res = await riderProfileService.syncPayoutStatus(payoutId);
        await reloadProfile();
        return { ok: true, data: res };
      } catch (err) {
        return {
          ok: false,
          error: extractError(err, 'Unable to sync payout status.'),
        };
      } finally {
        setIsSyncing(false);
      }
    },
    [reloadProfile]
  );

  const submitSupportTicket = useCallback(
    async (
      payload: Omit<RiderSupportTicket, 'id' | 'createdAtLabel'>
    ): Promise<RiderProfileActionResult<RiderSupportTicket>> => {
      setIsSyncing(true);
      try {
        const res = await riderProfileService.submitSupportTicket(payload);
        const ticket: RiderSupportTicket = {
          ...payload,
          id: res.ticketId,
          createdAtLabel: res.createdAtLabel,
        };
        setTickets((prev) => [ticket, ...prev]);
        return { ok: true, data: ticket };
      } catch (err) {
        return {
          ok: false,
          error: extractError(
            err,
            'Support ticket submission requires backend connectivity.'
          ),
        };
      } finally {
        setIsSyncing(false);
      }
    },
    []
  );

  const value = useMemo<RiderProfileContextValue>(
    () => ({
      isLoading,
      isSyncing,
      isBackendConfigured: backendConfig.isConfigured,
      backendError,
      profile,
      vehicle,
      documents,
      orders,
      earningsHistory,
      walletTransactions,
      services: DEFAULT_SERVICES,
      tickets,
      todayEarningsInr: earnings?.todayEarningsInr ?? null,
      weeklyEarningsInr: earnings?.weeklyEarningsInr ?? null,
      monthlyEarningsInr: earnings?.monthlyEarningsInr ?? null,
      totalEarningsInr: earnings?.totalEarningsInr ?? null,
      completedRidesToday: earnings?.completedRidesToday ?? null,
      completedRidesTotal: earnings?.completedRidesTotal ?? null,
      incentivesEarnedInr: earnings?.incentivesEarnedInr ?? null,
      commissionTotalInr: earnings?.commissionTotalInr ?? null,
      walletBalanceInr: earnings?.walletBalanceInr ?? null,
      transfersRemaining: earnings?.transfersRemaining ?? null,
      payoutAccountLabel: earnings?.payoutAccountLabel || '',
      payoutAccounts,
      appLanguage,
      notificationLanguage,
      reloadProfile,
      updateProfile,
      updateProfilePhoto,
      uploadDocumentUpdate,
      withdrawFromWallet,
      addPayoutAccount,
      syncPayoutStatus,
      setAppLanguage,
      setNotificationLanguage,
      submitSupportTicket,
    }),
    [
      appLanguage,
      backendError,
      documents,
      earnings,
      earningsHistory,
      isLoading,
      isSyncing,
      notificationLanguage,
      orders,
      payoutAccounts,
      profile,
      reloadProfile,
      submitSupportTicket,
      syncPayoutStatus,
      tickets,
      updateProfile,
      updateProfilePhoto,
      uploadDocumentUpdate,
      vehicle,
      walletTransactions,
      withdrawFromWallet,
      addPayoutAccount,
    ]
  );

  return (
    <RiderProfileContext.Provider value={value}>
      {children}
    </RiderProfileContext.Provider>
  );
}

export function useRiderProfile(): RiderProfileContextValue {
  const ctx = useContext(RiderProfileContext);
  if (!ctx) {
    throw new Error('useRiderProfile must be used within RiderProfileProvider');
  }
  return ctx;
}
