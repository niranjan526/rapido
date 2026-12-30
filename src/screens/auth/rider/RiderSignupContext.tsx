import React, { createContext, useCallback, useContext, useState } from 'react';
import { authApi, type AuthSessionResponse, normalizeDigitsPhone } from '@/services/authApi';
import type { VehicleId } from '@/types';

export type RiderDocKey =
  | 'drivingLicence'
  | 'vehicleRc'
  | 'aadhaarCard'
  | 'panCard'
  | 'profilePhoto';

export type RiderVehicleImageKey = 'frontView' | 'sideView' | 'rearView';

export interface UploadedRiderAsset {
  uri: string;
  name: string;
  sizeBytes?: number;
  mimeType?: string;
  webFile?: Blob | null;
  uploadedAt: string;
}

export interface RiderProfileDraft {
  profilePhoto: UploadedRiderAsset | null;
  firstName: string;
  lastName: string;
  dateOfBirth: string; // DD/MM/YYYY
  email: string;
  countryCode: string;
  phone: string;
}

export interface RiderVehicleDraft {
  vehicleType: VehicleId;
  vehicleMake: string;
  vehicleModel: string;
  registrationNumber: string;
  vehicleColor: string;
  manufacturingYear: string;
  vehicleImages: Record<RiderVehicleImageKey, UploadedRiderAsset | null>;
}

export interface ChannelOtpDraft {
  verified: boolean;
  verifiedTarget: string | null;
  otpRequested: boolean;
  deliveryConfirmed: boolean;
  otpCode: string;
  verificationToken?: string;
  cooldownUntilMs: number | null;
  otpLength?: 4 | 6;
}

export interface RiderVerificationState {
  phone: ChannelOtpDraft;
  email: ChannelOtpDraft;
}

export type RiderApplicationStatus = 'draft' | 'pending_verification';

export interface RiderSignupState {
  profile: RiderProfileDraft;
  verification: RiderVerificationState;
  documents: Record<RiderDocKey, UploadedRiderAsset | null>;
  vehicle: RiderVehicleDraft;
  applicationId: string | null;
  submittedAt: string | null;
  status: RiderApplicationStatus;
  backendAccessToken: string | null;
  backendRefreshToken: string | null;
}

interface RiderSignupContextValue {
  draft: RiderSignupState;
  updateProfile: (patch: Partial<RiderProfileDraft>) => void;
  updateChannelOtp: (
    channel: 'phone' | 'email',
    patch: Partial<ChannelOtpDraft>
  ) => void;
  setDocument: (key: RiderDocKey, asset: UploadedRiderAsset | null) => void;
  updateVehicle: (patch: Partial<RiderVehicleDraft>) => void;
  setVehicleImage: (
    key: RiderVehicleImageKey,
    asset: UploadedRiderAsset | null
  ) => void;
  registerRiderWithBackend: () => Promise<AuthSessionResponse>;
  submitApplication: () => Promise<void>;
  resetDraft: () => void;
}

const INITIAL_CHANNEL_OTP: ChannelOtpDraft = {
  verified: false,
  verifiedTarget: null,
  otpRequested: false,
  deliveryConfirmed: false,
  otpCode: '',
  verificationToken: undefined,
  cooldownUntilMs: null,
};

function normalizePhoneTarget(countryCode: string, phone: string): string {
  return `${countryCode.trim()}${phone.replace(/\D/g, '')}`;
}

function normalizeEmailTarget(email: string): string {
  return email.trim().toLowerCase();
}

const INITIAL_DRAFT: RiderSignupState = {
  profile: {
    profilePhoto: null,
    firstName: '',
    lastName: '',
    dateOfBirth: '',
    email: '',
    countryCode: '+91',
    phone: '',
  },
  verification: {
    phone: { ...INITIAL_CHANNEL_OTP },
    email: { ...INITIAL_CHANNEL_OTP },
  },
  documents: {
    drivingLicence: null,
    vehicleRc: null,
    aadhaarCard: null,
    panCard: null,
    profilePhoto: null,
  },
  vehicle: {
    vehicleType: 'bike',
    vehicleMake: '',
    vehicleModel: '',
    registrationNumber: '',
    vehicleColor: '',
    manufacturingYear: '2024',
    vehicleImages: {
      frontView: null,
      sideView: null,
      rearView: null,
    },
  },
  applicationId: null,
  submittedAt: null,
  status: 'draft',
  backendAccessToken: null,
  backendRefreshToken: null,
};

const RiderSignupContext = createContext<RiderSignupContextValue | null>(null);

/**
 * Masks sensitive strings such as phone numbers, licence numbers, or registration plates.
 */
export function maskSensitiveValue(raw: string, visibleTail = 4): string {
  const clean = raw.trim();
  if (!clean) return '••••';
  if (clean.length <= visibleTail) return '•'.repeat(clean.length);
  const tail = clean.slice(-visibleTail);
  const maskedLen = Math.max(4, Math.min(8, clean.length - visibleTail));
  return `${'•'.repeat(maskedLen)}${tail}`;
}

export function maskPhoneWithCode(countryCode: string, phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 4) return `${countryCode} ••••••`;
  return `${countryCode} ••••••${digits.slice(-4)}`;
}

export function formatFileSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return 'Verified file';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * Holds multi-step Rider Sign Up draft state across Welcome, Step 1–3, and Status screens.
 */
export function RiderSignupProvider({ children }: { children: React.ReactNode }) {
  const [draft, setDraft] = useState<RiderSignupState>(INITIAL_DRAFT);

  const updateProfile = useCallback((patch: Partial<RiderProfileDraft>) => {
    setDraft((prev) => {
      const nextProfile = { ...prev.profile, ...patch };
      const nextDocuments =
        patch.profilePhoto !== undefined
          ? { ...prev.documents, profilePhoto: patch.profilePhoto }
          : prev.documents;

      let nextPhoneOtp = prev.verification.phone;
      if (patch.phone !== undefined || patch.countryCode !== undefined) {
        const nextPhoneTarget = normalizePhoneTarget(
          nextProfile.countryCode,
          nextProfile.phone
        );
        if (
          prev.verification.phone.verifiedTarget &&
          nextPhoneTarget !== prev.verification.phone.verifiedTarget
        ) {
          nextPhoneOtp = { ...INITIAL_CHANNEL_OTP };
        } else if (
          prev.verification.phone.otpRequested &&
          !prev.verification.phone.verified &&
          (patch.phone !== undefined || patch.countryCode !== undefined)
        ) {
          nextPhoneOtp = { ...INITIAL_CHANNEL_OTP };
        }
      }

      let nextEmailOtp = prev.verification.email;
      if (patch.email !== undefined) {
        const nextEmailTarget = normalizeEmailTarget(nextProfile.email);
        if (
          prev.verification.email.verifiedTarget &&
          nextEmailTarget !== prev.verification.email.verifiedTarget
        ) {
          nextEmailOtp = { ...INITIAL_CHANNEL_OTP };
        } else if (
          prev.verification.email.otpRequested &&
          !prev.verification.email.verified
        ) {
          nextEmailOtp = { ...INITIAL_CHANNEL_OTP };
        }
      }

      return {
        ...prev,
        profile: nextProfile,
        verification: {
          phone: nextPhoneOtp,
          email: nextEmailOtp,
        },
        documents: nextDocuments,
      };
    });
  }, []);

  const updateChannelOtp = useCallback(
    (channel: 'phone' | 'email', patch: Partial<ChannelOtpDraft>) => {
      setDraft((prev) => ({
        ...prev,
        verification: {
          ...prev.verification,
          [channel]: {
            ...prev.verification[channel],
            ...patch,
          },
        },
      }));
    },
    []
  );

  const setDocument = useCallback(
    (key: RiderDocKey, asset: UploadedRiderAsset | null) => {
      setDraft((prev) => ({
        ...prev,
        profile:
          key === 'profilePhoto'
            ? { ...prev.profile, profilePhoto: asset }
            : prev.profile,
        documents: {
          ...prev.documents,
          [key]: asset,
        },
      }));
    },
    []
  );

  const updateVehicle = useCallback((patch: Partial<RiderVehicleDraft>) => {
    setDraft((prev) => ({
      ...prev,
      vehicle: { ...prev.vehicle, ...patch },
    }));
  }, []);

  const setVehicleImage = useCallback(
    (key: RiderVehicleImageKey, asset: UploadedRiderAsset | null) => {
      setDraft((prev) => ({
        ...prev,
        vehicle: {
          ...prev.vehicle,
          vehicleImages: {
            ...prev.vehicle.vehicleImages,
            [key]: asset,
          },
        },
      }));
    },
    []
  );

  const registerRiderWithBackend = useCallback(async () => {
    const cleanPhone = normalizeDigitsPhone(
      draft.profile.countryCode,
      draft.profile.phone
    );
    const dobCompact = draft.profile.dateOfBirth.replace(/\s+/g, '');
    const res = await authApi.registerDriver({
      firstName: draft.profile.firstName.trim(),
      lastName: draft.profile.lastName.trim(),
      dob: dobCompact,
      email: draft.profile.email.trim().toLowerCase(),
      countryCode: draft.profile.countryCode,
      phone: cleanPhone,
    });

    if (draft.profile.profilePhoto) {
      await authApi
        .uploadDriverProfilePhoto(res.accessToken, draft.profile.profilePhoto)
        .catch(() => undefined);
    }

    setDraft((prev) => ({
      ...prev,
      applicationId: res.driver?.applicationId ?? prev.applicationId,
      backendAccessToken: res.accessToken,
      backendRefreshToken: res.refreshToken,
    }));

    return res;
  }, [draft.profile]);

  const submitApplication = useCallback(async () => {
    let resolvedAppId = draft.applicationId;
    if (draft.backendAccessToken) {
      const docEntries: [RiderDocKey, string][] = [
        ['drivingLicence', 'drivingLicence'],
        ['vehicleRc', 'vehicleRc'],
        ['aadhaarCard', 'aadhaarCard'],
        ['panCard', 'panCard'],
        ['profilePhoto', 'profilePhoto'],
      ];
      for (const [key, docType] of docEntries) {
        const doc = draft.documents[key];
        if (doc) {
          await authApi.uploadDriverDocument(draft.backendAccessToken, docType, doc);
        }
      }

      const submitted = await authApi.registerAndSubmitDriverVehicle(
        draft.backendAccessToken,
        draft.vehicle
      );
      if (submitted.applicationId) {
        resolvedAppId = submitted.applicationId;
      }
    }

    setDraft((prev) => ({
      ...prev,
      applicationId:
        resolvedAppId ??
        prev.applicationId ??
        `UR-CAP-${new Date().getFullYear()}-${String(Math.floor(1000 + Math.random() * 9000))}`,
      submittedAt: new Date().toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }),
      status: 'pending_verification',
    }));
  }, [draft.applicationId, draft.backendAccessToken, draft.documents, draft.vehicle]);

  const resetDraft = useCallback(() => {
    setDraft(INITIAL_DRAFT);
  }, []);

  return (
    <RiderSignupContext.Provider
      value={{
        draft,
        updateProfile,
        updateChannelOtp,
        setDocument,
        updateVehicle,
        setVehicleImage,
        registerRiderWithBackend,
        submitApplication,
        resetDraft,
      }}
    >
      {children}
    </RiderSignupContext.Provider>
  );
}

export function useRiderSignup(): RiderSignupContextValue {
  const ctx = useContext(RiderSignupContext);
  if (!ctx) {
    throw new Error('useRiderSignup must be used inside RiderSignupProvider');
  }
  return ctx;
}
