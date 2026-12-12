import React, { createContext, useCallback, useContext, useState } from 'react';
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

export type RiderApplicationStatus = 'draft' | 'pending_verification';

export interface RiderSignupState {
  profile: RiderProfileDraft;
  documents: Record<RiderDocKey, UploadedRiderAsset | null>;
  vehicle: RiderVehicleDraft;
  applicationId: string | null;
  submittedAt: string | null;
  status: RiderApplicationStatus;
}

interface RiderSignupContextValue {
  draft: RiderSignupState;
  updateProfile: (patch: Partial<RiderProfileDraft>) => void;
  setDocument: (key: RiderDocKey, asset: UploadedRiderAsset | null) => void;
  updateVehicle: (patch: Partial<RiderVehicleDraft>) => void;
  setVehicleImage: (
    key: RiderVehicleImageKey,
    asset: UploadedRiderAsset | null
  ) => void;
  submitApplication: () => void;
  resetDraft: () => void;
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
      return {
        ...prev,
        profile: nextProfile,
        documents: nextDocuments,
      };
    });
  }, []);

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

  const submitApplication = useCallback(() => {
    setDraft((prev) => ({
      ...prev,
      applicationId:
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
  }, []);

  const resetDraft = useCallback(() => {
    setDraft(INITIAL_DRAFT);
  }, []);

  return (
    <RiderSignupContext.Provider
      value={{
        draft,
        updateProfile,
        setDocument,
        updateVehicle,
        setVehicleImage,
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
