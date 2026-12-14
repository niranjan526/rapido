import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';

import { useAppState } from '@/hooks/AppStateContext';
import type { VehicleId } from '@/types';

export type RiderDocStatus = 'verified' | 'pending_review' | 'action_required';

export interface RiderProfileDetails {
  fullName: string;
  phone: string;
  email: string;
  gender: string;
  dob: string;
  languagesSpoken: string;
  emergencyContact: string;
  captainId: string;
  rating: number;
  ordersCount: number;
  yearsActive: string;
  bloodGroup: string;
  validUpto: string;
  avatarUri?: string;
  autoAcceptRides: boolean;
}

export interface RiderVehicleDetails {
  vehicleType: VehicleId;
  vehicleLabel: string;
  vehicleMake: string;
  vehicleModel: string;
  vehicleNumber: string;
  vehicleColor: string;
  vehicleYear: string;
  seatingCapacity: string;
  operatingZone: string;
  rcStatus: 'Verified' | 'Pending';
  insurancePolicy: string;
  insuranceValidUntil: string;
}

export interface RiderDocumentRecord {
  key: 'drivingLicence' | 'vehicleRc' | 'insurance' | 'aadhaarCard' | 'panCard';
  title: string;
  maskedNumber: string;
  subtitle: string;
  expiryLabel: string;
  status: RiderDocStatus;
  fileName?: string;
}

export interface RiderOrderEarning {
  id: string;
  orderCode: string;
  vehicle: 'Bike' | 'Auto' | 'Cab';
  dateGroup: 'Today' | 'This Week' | 'This Month';
  dateTime: string;
  pickup: string;
  drop: string;
  distanceKm: number;
  durationMins: number;
  baseFareInr: number;
  bonusInr: number;
  platformFeeInr: number;
  netEarningInr: number;
  paymentMode: 'UPI' | 'Cash' | 'Ultra Pass' | 'Wallet';
  status: 'Done' | 'Cancelled';
  cancelNote?: string;
}

export interface RiderEarningsHistoryEntry {
  id: string;
  title: string;
  subtitle: string;
  amountInr: number;
  isDeduction?: boolean;
}

export interface RiderWalletTx {
  id: string;
  title: string;
  subtitle: string;
  dateGroup: 'TODAY' | 'YESTERDAY' | 'EARLIER';
  amountInr: number;
  type: 'credit' | 'debit';
  status: 'Completed' | 'Pending';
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

const INITIAL_ORDERS: RiderOrderEarning[] = [
  {
    id: 'ord-1',
    orderCode: 'URT-4821',
    vehicle: 'Bike',
    dateGroup: 'Today',
    dateTime: 'Today • 10:42 AM',
    pickup: 'Hitech City Metro Station',
    drop: 'Gachibowli Circle',
    distanceKm: 6.4,
    durationMins: 18,
    baseFareInr: 220,
    bonusInr: 28,
    platformFeeInr: 22,
    netEarningInr: 226,
    paymentMode: 'UPI',
    status: 'Done',
  },
  {
    id: 'ord-2',
    orderCode: 'URT-4819',
    vehicle: 'Bike',
    dateGroup: 'Today',
    dateTime: 'Today • 09:58 AM',
    pickup: 'Kondapur Botanical Garden',
    drop: 'Madhapur Police Station',
    distanceKm: 4.9,
    durationMins: 15,
    baseFareInr: 171,
    bonusInr: 15,
    platformFeeInr: 17,
    netEarningInr: 169,
    paymentMode: 'Ultra Pass',
    status: 'Done',
  },
  {
    id: 'ord-3',
    orderCode: 'URT-4812',
    vehicle: 'Bike',
    dateGroup: 'Today',
    dateTime: 'Today • 08:36 AM',
    pickup: 'Jubilee Hills Checkpost',
    drop: 'Banjara Hills Road No. 12',
    distanceKm: 8.1,
    durationMins: 24,
    baseFareInr: 285,
    bonusInr: 30,
    platformFeeInr: 28,
    netEarningInr: 287,
    paymentMode: 'Wallet',
    status: 'Done',
  },
  {
    id: 'ord-4',
    orderCode: 'URT-4798',
    vehicle: 'Auto',
    dateGroup: 'This Week',
    dateTime: 'Yesterday • 06:40 PM',
    pickup: 'Inorbit Mall Gate 2',
    drop: 'Miyapur X Roads',
    distanceKm: 9.2,
    durationMins: 29,
    baseFareInr: 340,
    bonusInr: 40,
    platformFeeInr: 34,
    netEarningInr: 346,
    paymentMode: 'Cash',
    status: 'Done',
  },
  {
    id: 'ord-5',
    orderCode: 'URT-4784',
    vehicle: 'Bike',
    dateGroup: 'This Week',
    dateTime: '2 days ago • 04:10 PM',
    pickup: 'Ameerpet Metro',
    drop: 'Secunderabad Railway Station',
    distanceKm: 7.5,
    durationMins: 23,
    baseFareInr: 245,
    bonusInr: 20,
    platformFeeInr: 24,
    netEarningInr: 241,
    paymentMode: 'UPI',
    status: 'Done',
  },
  {
    id: 'ord-6',
    orderCode: 'URT-4769',
    vehicle: 'Cab',
    dateGroup: 'This Month',
    dateTime: '5 days ago • 11:20 AM',
    pickup: 'Begumpet Airport Road',
    drop: 'Financial District Phase 2',
    distanceKm: 16.4,
    durationMins: 42,
    baseFareInr: 520,
    bonusInr: 60,
    platformFeeInr: 52,
    netEarningInr: 528,
    paymentMode: 'UPI',
    status: 'Done',
  },
  {
    id: 'ord-7',
    orderCode: 'URT-4750',
    vehicle: 'Bike',
    dateGroup: 'This Week',
    dateTime: '3 days ago • 02:15 PM',
    pickup: 'Madhapur Main Road',
    drop: 'Mindspace Gate 4',
    distanceKm: 2.1,
    durationMins: 8,
    baseFareInr: 25,
    bonusInr: 0,
    platformFeeInr: 0,
    netEarningInr: 25,
    paymentMode: 'Wallet',
    status: 'Cancelled',
    cancelNote: 'Cancellation protection credited after 3-min wait',
  },
];

const INITIAL_EARNINGS_HISTORY: RiderEarningsHistoryEntry[] = [
  {
    id: 'eh-1',
    title: 'Ride Payouts (Today • 12 trips)',
    subtitle: 'UPI, Wallet & Ultra Pass settlements',
    amountInr: 1128,
  },
  {
    id: 'eh-2',
    title: 'Peak Hour Surge Bonus',
    subtitle: '08:00 AM – 10:30 AM Hitech City hub',
    amountInr: 120,
  },
  {
    id: 'eh-3',
    title: 'Weekly Settlement Batch #882',
    subtitle: 'Credited to HDFC Bank ••4821',
    amountInr: 7397,
  },
  {
    id: 'eh-4',
    title: 'Platform Convenience Fee',
    subtitle: 'Standard 10% service adjustment',
    amountInr: 98,
    isDeduction: true,
  },
];

const INITIAL_WALLET_TX: RiderWalletTx[] = [
  {
    id: 'wt-1',
    title: 'Ride Fare Settlement (URT-4821)',
    subtitle: 'Today • 10:45 AM • UPI Auto-credit',
    dateGroup: 'TODAY',
    amountInr: 226,
    type: 'credit',
    status: 'Completed',
  },
  {
    id: 'wt-2',
    title: 'Ultra Pass Trip Credit (URT-4819)',
    subtitle: 'Today • 10:01 AM • Pass Ledger',
    dateGroup: 'TODAY',
    amountInr: 169,
    type: 'credit',
    status: 'Completed',
  },
  {
    id: 'wt-3',
    title: 'Bank Withdrawal to HDFC ••4821',
    subtitle: 'Yesterday • Ref #TXN88412',
    dateGroup: 'YESTERDAY',
    amountInr: 1500,
    type: 'debit',
    status: 'Completed',
  },
  {
    id: 'wt-4',
    title: 'Peak Zone Bonus Payout',
    subtitle: '2 days ago • Pending bank clearing',
    dateGroup: 'EARLIER',
    amountInr: 340,
    type: 'credit',
    status: 'Pending',
  },
];

const INITIAL_DOCUMENTS: RiderDocumentRecord[] = [
  {
    key: 'drivingLicence',
    title: 'Driving Licence',
    maskedNumber: 'TS09 ••••••49281',
    subtitle: 'Valid LMV / 2-Wheeler Non-Transport & Commercial',
    expiryLabel: 'Expires 14 Oct 2038',
    status: 'verified',
  },
  {
    key: 'vehicleRc',
    title: 'Vehicle RC',
    maskedNumber: 'TS 09 •• 4821',
    subtitle: 'Honda Activa 6G • Petrol BS-VI',
    expiryLabel: 'Valid till 12 May 2037',
    status: 'verified',
  },
  {
    key: 'insurance',
    title: 'Commercial Insurance',
    maskedNumber: 'ICICI-MOT-••••21',
    subtitle: 'Third-party & Captain Shield Coverage',
    expiryLabel: 'Valid till 31 Dec 2026',
    status: 'verified',
  },
  {
    key: 'aadhaarCard',
    title: 'Aadhaar Card',
    maskedNumber: 'XXXX XXXX 9421',
    subtitle: 'DigiLocker KYC Verified',
    expiryLabel: 'KYC Active',
    status: 'verified',
  },
  {
    key: 'panCard',
    title: 'PAN Card (Payouts)',
    maskedNumber: 'ABCDE••••F',
    subtitle: 'Linked to HDFC Payout Account ••4821',
    expiryLabel: 'Tax Verified',
    status: 'verified',
  },
];

const INITIAL_SERVICES: RiderServiceToggle[] = [
  {
    id: 'svc-bike',
    name: 'Bike Taxi',
    description: 'Standard commuter rides in your operating zone',
    enabled: true,
  },
  {
    id: 'svc-pass',
    name: 'Ultra Pass Commutes',
    description: 'Scheduled daily/weekly/monthly pass bookings',
    enabled: true,
  },
  {
    id: 'svc-parcel',
    name: 'Parcel Delivery',
    description: 'Local package & document drop-offs up to 5 kg',
    enabled: true,
  },
  {
    id: 'svc-auto',
    name: 'Auto / Cab Upgrades',
    description: 'Requires 3-wheeler or 4-wheeler RC verification',
    enabled: false,
    locked: true,
  },
];

interface RiderProfileContextValue {
  profile: RiderProfileDetails;
  vehicle: RiderVehicleDetails;
  documents: RiderDocumentRecord[];
  orders: RiderOrderEarning[];
  earningsHistory: RiderEarningsHistoryEntry[];
  walletTransactions: RiderWalletTx[];
  services: RiderServiceToggle[];
  tickets: RiderSupportTicket[];

  todayEarningsInr: number;
  weeklyEarningsInr: number;
  monthlyEarningsInr: number;
  totalEarningsInr: number;
  incentivesEarnedInr: number;
  walletBalanceInr: number;
  payoutAccountLabel: string;
  accessFeeActive: boolean;
  appLanguage: string;
  notificationLanguage: string;

  updateProfile: (patch: Partial<RiderProfileDetails>) => void;
  updateProfilePhoto: (uri: string) => void;
  updateVehicle: (patch: Partial<RiderVehicleDetails>) => void;
  uploadDocumentUpdate: (key: RiderDocumentRecord['key'], fileName: string) => void;
  withdrawFromWallet: (amountInr: number, destination: string) => { ok: boolean; error?: string };
  activateAccessFee: () => void;
  toggleService: (id: string) => void;
  setAppLanguage: (lang: string) => void;
  setNotificationLanguage: (lang: string) => void;
  submitSupportTicket: (payload: Omit<RiderSupportTicket, 'id' | 'createdAtLabel'>) => RiderSupportTicket;
}

const RiderProfileContext = createContext<RiderProfileContextValue | null>(null);

export function RiderProfileProvider({ children }: { children: React.ReactNode }) {
  const { user, updateUserProfile } = useAppState();

  const [profileExtras, setProfileExtras] = useState<
    Omit<RiderProfileDetails, 'fullName' | 'phone' | 'email' | 'avatarUri'> & {
      localAvatarUri?: string;
    }
  >({
    gender: 'Male',
    dob: '12 May, 1996',
    languagesSpoken: 'English, Telugu, Hindi',
    emergencyContact: '+91 98480 11223',
    captainId: 'UR-CAP-9948',
    rating: 4.92,
    ordersCount: 342,
    yearsActive: '1.4',
    bloodGroup: 'O+ve',
    validUpto: '31 DEC 2026',
    autoAcceptRides: true,
  });

  const profile = useMemo<RiderProfileDetails>(
    () => ({
      ...profileExtras,
      fullName: user.fullName || 'Rider Captain',
      phone: user.phone || '+91 98765 43210',
      email: user.email || 'captain@ultrarapido.in',
      avatarUri: profileExtras.localAvatarUri ?? user.avatarUri,
    }),
    [profileExtras, user.avatarUri, user.email, user.fullName, user.phone]
  );

  const [vehicle, setVehicle] = useState<RiderVehicleDetails>({
    vehicleType: 'bike',
    vehicleLabel: 'Bike',
    vehicleMake: 'Honda',
    vehicleModel: 'Activa 6G',
    vehicleNumber: 'TS 09 AB 1234',
    vehicleColor: 'Matte Black',
    vehicleYear: '2024',
    seatingCapacity: '1 Pillions',
    operatingZone: 'Hyderabad • Hitech City Hub',
    rcStatus: 'Verified',
    insurancePolicy: 'ICICI-MOT-883921',
    insuranceValidUntil: '31 Dec 2026',
  });

  const [documents, setDocuments] = useState<RiderDocumentRecord[]>(INITIAL_DOCUMENTS);
  const [orders] = useState<RiderOrderEarning[]>(INITIAL_ORDERS);
  const [earningsHistory, setEarningsHistory] =
    useState<RiderEarningsHistoryEntry[]>(INITIAL_EARNINGS_HISTORY);
  const [walletTransactions, setWalletTransactions] =
    useState<RiderWalletTx[]>(INITIAL_WALLET_TX);
  const [services, setServices] = useState<RiderServiceToggle[]>(INITIAL_SERVICES);
  const [tickets, setTickets] = useState<RiderSupportTicket[]>([]);

  const [todayEarningsInr] = useState(1248);
  const [weeklyEarningsInr] = useState(8645);
  const [monthlyEarningsInr] = useState(32780);
  const [totalEarningsInr] = useState(148620);
  const [incentivesEarnedInr] = useState(1450);
  const [walletBalanceInr, setWalletBalanceInr] = useState(2450);
  const [accessFeeActive, setAccessFeeActive] = useState(false);
  const [appLanguage, setAppLanguage] = useState('English');
  const [notificationLanguage, setNotificationLanguage] = useState('English');

  const updateProfile = useCallback(
    (patch: Partial<RiderProfileDetails>) => {
      if (
        patch.fullName !== undefined ||
        patch.email !== undefined ||
        patch.phone !== undefined
      ) {
        updateUserProfile({
          fullName: patch.fullName ?? (user.fullName || 'Rider Captain'),
          email: patch.email ?? (user.email || 'captain@ultrarapido.in'),
          phone: patch.phone ?? (user.phone || '+91 98765 43210'),
        });
      }
      setProfileExtras((prev) => ({
        ...prev,
        ...(patch.gender !== undefined ? { gender: patch.gender } : {}),
        ...(patch.dob !== undefined ? { dob: patch.dob } : {}),
        ...(patch.languagesSpoken !== undefined ? { languagesSpoken: patch.languagesSpoken } : {}),
        ...(patch.emergencyContact !== undefined ? { emergencyContact: patch.emergencyContact } : {}),
        ...(patch.autoAcceptRides !== undefined ? { autoAcceptRides: patch.autoAcceptRides } : {}),
        ...(patch.avatarUri !== undefined ? { localAvatarUri: patch.avatarUri } : {}),
      }));
    },
    [updateUserProfile, user.email, user.fullName, user.phone]
  );

  const updateProfilePhoto = useCallback((uri: string) => {
    setProfileExtras((prev) => ({ ...prev, localAvatarUri: uri }));
  }, []);

  const updateVehicle = useCallback((patch: Partial<RiderVehicleDetails>) => {
    setVehicle((prev) => ({ ...prev, ...patch }));
  }, []);

  const uploadDocumentUpdate = useCallback(
    (key: RiderDocumentRecord['key'], fileName: string) => {
      setDocuments((prev) =>
        prev.map((doc) =>
          doc.key === key
            ? {
                ...doc,
                status: 'pending_review',
                fileName,
                subtitle: `Updated file: ${fileName} • Under review`,
              }
            : doc
        )
      );
    },
    []
  );

  const withdrawFromWallet = useCallback(
    (amountInr: number, destination: string): { ok: boolean; error?: string } => {
      if (Number.isNaN(amountInr) || amountInr < 100) {
        return { ok: false, error: 'Minimum withdrawal amount is ₹100.' };
      }
      if (amountInr > walletBalanceInr) {
        return { ok: false, error: 'Amount exceeds your available wallet balance.' };
      }
      setWalletBalanceInr((prev) => prev - amountInr);
      const refCode = Math.floor(10000 + Math.random() * 89999);
      setWalletTransactions((prev) => [
        {
          id: `wt-${Date.now()}`,
          title: `Withdrawal to ${destination}`,
          subtitle: `Just now • Ref #TXN${refCode}`,
          dateGroup: 'TODAY',
          amountInr,
          type: 'debit',
          status: 'Completed',
        },
        ...prev,
      ]);
      return { ok: true };
    },
    [walletBalanceInr]
  );

  const activateAccessFee = useCallback(() => {
    if (accessFeeActive) return;
    setAccessFeeActive(true);
    setEarningsHistory((prev) => [
      {
        id: `eh-${Date.now()}`,
        title: '₹0 Commission Access Pass',
        subtitle: 'Activated just now • Valid for today',
        amountInr: 29,
        isDeduction: true,
      },
      ...prev,
    ]);
  }, [accessFeeActive]);

  const toggleService = useCallback((id: string) => {
    setServices((prev) =>
      prev.map((svc) =>
        svc.id === id && !svc.locked ? { ...svc, enabled: !svc.enabled } : svc
      )
    );
  }, []);

  const submitSupportTicket = useCallback(
    (payload: Omit<RiderSupportTicket, 'id' | 'createdAtLabel'>) => {
      const ticket: RiderSupportTicket = {
        ...payload,
        id: `ART-${Math.floor(7000 + Math.random() * 2999)}`,
        createdAtLabel: 'Submitted just now',
      };
      setTickets((prev) => [ticket, ...prev]);
      return ticket;
    },
    []
  );

  const value = useMemo<RiderProfileContextValue>(
    () => ({
      profile,
      vehicle,
      documents,
      orders,
      earningsHistory,
      walletTransactions,
      services,
      tickets,
      todayEarningsInr,
      weeklyEarningsInr,
      monthlyEarningsInr,
      totalEarningsInr,
      incentivesEarnedInr,
      walletBalanceInr,
      payoutAccountLabel: 'HDFC Bank ••4821',
      accessFeeActive,
      appLanguage,
      notificationLanguage,
      updateProfile,
      updateProfilePhoto,
      updateVehicle,
      uploadDocumentUpdate,
      withdrawFromWallet,
      activateAccessFee,
      toggleService,
      setAppLanguage,
      setNotificationLanguage,
      submitSupportTicket,
    }),
    [
      accessFeeActive,
      appLanguage,
      documents,
      earningsHistory,
      incentivesEarnedInr,
      monthlyEarningsInr,
      notificationLanguage,
      orders,
      profile,
      services,
      submitSupportTicket,
      tickets,
      todayEarningsInr,
      totalEarningsInr,
      updateProfile,
      updateProfilePhoto,
      updateVehicle,
      uploadDocumentUpdate,
      vehicle,
      walletBalanceInr,
      walletTransactions,
      weeklyEarningsInr,
      withdrawFromWallet,
      activateAccessFee,
      toggleService,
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
