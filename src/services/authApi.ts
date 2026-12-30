import {
  CUSTOMER_API_BASE_URL,
  DRIVER_API_BASE_URL,
  IS_DRIVER_API_CONFIGURED,
} from '@/config/api';

export type AuthScope = 'customer' | 'captain';

export interface AuthUserDto {
  id: string;
  fullName: string;
  email: string | null;
  phone: string | null;
  role: 'customer' | 'captain' | 'admin';
  authProvider?: 'local' | 'google' | 'apple' | string;
  isPhoneVerified?: boolean;
  isEmailVerified?: boolean;
  avatarUrl?: string | null;
  emergencyContact?: string | null;
  emergencyContactPhone?: string | null;
  rating?: number;
  totalRides?: number;
  passwordConfigured?: boolean;
}

export interface OtpChallengeDto {
  channel: 'sms' | 'email';
  target: string;
  expiresAtIso: string;
  delivered?: boolean;
  provider?: string;
  codeLength?: number;
  resendCooldownSeconds?: number;
  devOtpCode?: string;
  previewUrl?: string;
}

export interface OtpStatusDto {
  channel: 'sms' | 'email';
  hasActiveChallenge: boolean;
  verified: boolean;
  expired: boolean;
  expiresAtIso?: string;
  resendAvailableInSeconds: number;
  codeLength: number;
}

export interface AuthVerificationStatusDto {
  isPhoneVerified: boolean;
  isEmailVerified: boolean;
  signupCompleted: boolean;
}

export interface AuthSessionResponse {
  user: AuthUserDto;
  driver?: {
    captainCode: string;
    applicationId: string;
    accountStatus: string;
    availabilityStatus?: string;
  } | null;
  riderProfile?: Record<string, unknown> | null;
  accessToken: string;
  refreshToken: string;
  tokenType: string;
  expiresIn: string;
  signupOtpRequired?: boolean;
  verificationStatus?: AuthVerificationStatusDto;
  verification?: {
    sms: OtpChallengeDto;
    email?: OtpChallengeDto;
  };
  otpVerification?: OtpChallengeDto;
  otpVerifications?: {
    sms: OtpChallengeDto;
    email?: OtpChallengeDto;
  };
  isNewUser?: boolean;
  provider?: 'google' | 'apple';
  requiresPhoneVerification?: boolean;
}

export interface CustomerSignupResponse {
  user: AuthUserDto;
  signupToken?: string;
  signupOtpRequired: boolean;
  verificationStatus: {
    isPhoneVerified: boolean;
    isEmailVerified: boolean;
    signupCompleted: boolean;
  };
  verification?: {
    sms?: OtpChallengeDto;
    email?: OtpChallengeDto;
  };
  accessToken?: string;
  refreshToken?: string;
  tokenType?: string;
  expiresIn?: string;
}

export class ApiRequestError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: Record<string, unknown>;
  readonly isNetworkError: boolean;

  constructor(params: {
    status: number;
    code: string;
    message: string;
    details?: Record<string, unknown>;
    isNetworkError?: boolean;
  }) {
    super(params.message);
    this.name = 'ApiRequestError';
    this.status = params.status;
    this.code = params.code;
    this.details = params.details;
    this.isNetworkError = Boolean(params.isNetworkError);
  }
}

export function normalizeDigitsPhone(countryCode: string, phone: string): string {
  const cleaned = phone.replace(/[\s-]/g, '');
  if (/^\d{10}$/.test(cleaned)) {
    return cleaned;
  }
  const ccDigits = countryCode.replace(/\D/g, '');
  const allDigits = cleaned.replace(/\D/g, '');
  if (ccDigits && allDigits.startsWith(ccDigits) && allDigits.length > 10) {
    return allDigits.slice(ccDigits.length);
  }
  return allDigits || cleaned;
}

async function requestJson<T>(
  url: string,
  options: RequestInit & { timeoutMs?: number } = {}
): Promise<T> {
  const { timeoutMs = 60000, headers, ...rest } = options;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      ...rest,
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        ...(rest.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
        ...(headers as Record<string, string> | undefined),
      },
    });

    const rawText = await response.text();
    let parsed: Record<string, unknown> = {};
    if (rawText) {
      try {
        parsed = JSON.parse(rawText) as Record<string, unknown>;
      } catch {
        parsed = { message: rawText };
      }
    }

    if (!response.ok) {
      const errObj = parsed.error as Record<string, unknown> | undefined;
      const code =
        typeof errObj?.code === 'string'
          ? errObj.code
          : `HTTP_${response.status}`;
      const message =
        (typeof errObj?.message === 'string' && errObj.message) ||
        (typeof parsed.message === 'string' && parsed.message) ||
        `Request failed with status ${response.status}`;
      const details =
        errObj?.details && typeof errObj.details === 'object'
          ? (errObj.details as Record<string, unknown>)
          : undefined;
      throw new ApiRequestError({
        status: response.status,
        code,
        message,
        details,
      });
    }

    return parsed as T;
  } catch (error) {
    if (error instanceof ApiRequestError) {
      throw error;
    }
    const isAbort = error instanceof Error && error.name === 'AbortError';
    throw new ApiRequestError({
      status: 0,
      code: isAbort ? 'REQUEST_TIMEOUT' : 'NETWORK_UNREACHABLE',
      message: isAbort
        ? 'Backend server request timed out.'
        : 'Unable to reach backend server. Check that the backend API is running and reachable.',
      isNetworkError: true,
    });
  } finally {
    clearTimeout(timer);
  }
}

function assertDriverApiConfigured(): void {
  if (!IS_DRIVER_API_CONFIGURED) {
    throw new ApiRequestError({
      status: 0,
      code: 'DRIVER_BACKEND_NOT_CONFIGURED',
      message:
        'Rider Captain backend is not connected for this deployment yet. Set EXPO_PUBLIC_DRIVER_API_URL to your deployed ultra-rapido-rider-backend URL.',
      isNetworkError: true,
    });
  }
}

function getBaseUrl(scope: AuthScope): string {
  if (scope === 'captain') {
    assertDriverApiConfigured();
    return DRIVER_API_BASE_URL;
  }
  return CUSTOMER_API_BASE_URL;
}

export const authApi = {
  async registerCustomer(payload: {
    fullName: string;
    phone: string;
    password: string;
    email?: string;
  }): Promise<CustomerSignupResponse> {
    return requestJson<CustomerSignupResponse>(`${CUSTOMER_API_BASE_URL}/auth/register`, {
      method: 'POST',
      body: JSON.stringify({ ...payload, role: 'customer' }),
    });
  },

  async updateCustomerSignupEmail(
    signupToken: string,
    email: string
  ): Promise<{ email: string | null; verification?: OtpChallengeDto }> {
    return requestJson(`${CUSTOMER_API_BASE_URL}/auth/signup/email`, {
      method: 'POST',
      body: JSON.stringify({ signupToken, email }),
    });
  },

  async registerDriver(payload: {
    firstName: string;
    lastName: string;
    dob: string;
    email: string;
    countryCode: string;
    phone: string;
    password?: string;
    city?: string;
  }): Promise<AuthSessionResponse> {
    assertDriverApiConfigured();
    return requestJson<AuthSessionResponse>(`${DRIVER_API_BASE_URL}/auth/register`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async login(payload: {
    scope: AuthScope;
    identifier: string;
    password?: string;
    rememberMe?: boolean;
  }): Promise<AuthSessionResponse> {
    if (payload.scope === 'captain') {
      assertDriverApiConfigured();
      return requestJson<AuthSessionResponse>(`${DRIVER_API_BASE_URL}/auth/login`, {
        method: 'POST',
        body: JSON.stringify({
          identifier: payload.identifier,
          password: payload.password,
          rememberMe: payload.rememberMe ?? true,
        }),
      });
    }
    return requestJson<AuthSessionResponse>(`${CUSTOMER_API_BASE_URL}/auth/login`, {
      method: 'POST',
      body: JSON.stringify({
        identifier: payload.identifier,
        ...(payload.password !== undefined ? { password: payload.password } : {}),
        role: 'customer',
      }),
    });
  },

  async requestLoginOtp(payload: {
    scope: AuthScope;
    target: string;
    channel?: 'sms' | 'email';
  }): Promise<OtpChallengeDto> {
    const channel = payload.channel ?? 'sms';
    if (payload.scope === 'captain') {
      assertDriverApiConfigured();
      return requestJson<OtpChallengeDto>(`${DRIVER_API_BASE_URL}/auth/send-otp`, {
        method: 'POST',
        body: JSON.stringify({
          target: payload.target,
          channel,
          purpose: 'login',
        }),
      });
    }
    return requestJson<OtpChallengeDto>(`${CUSTOMER_API_BASE_URL}/auth/otp/send`, {
      method: 'POST',
      body: JSON.stringify({
        target: payload.target,
        channel,
        purpose: 'login',
      }),
    });
  },

  async sendOtp(payload: {
    scope: AuthScope;
    target: string;
    channel: 'sms' | 'email';
    purpose: 'signup' | 'login' | 'reset';
  }): Promise<OtpChallengeDto> {
    if (payload.scope === 'captain') assertDriverApiConfigured();
    const endpoint =
      payload.scope === 'captain'
        ? `${DRIVER_API_BASE_URL}/auth/resend-otp`
        : `${CUSTOMER_API_BASE_URL}/auth/otp/resend`;
    const purpose =
      payload.scope === 'captain' && payload.purpose === 'reset'
        ? 'reset_password'
        : payload.purpose;

    return requestJson<OtpChallengeDto>(endpoint, {
      method: 'POST',
      body: JSON.stringify({
        target: payload.target,
        channel: payload.channel,
        purpose,
      }),
    });
  },

  async verifyOtp(payload: {
    scope: AuthScope;
    target: string;
    code: string;
    channel: 'sms' | 'email';
    purpose: 'signup' | 'login' | 'reset';
  }): Promise<{
    verified: boolean;
    verificationStatus?: AuthVerificationStatusDto;
    user?: AuthUserDto;
    driver?: AuthSessionResponse['driver'];
    riderProfile?: AuthSessionResponse['riderProfile'];
    accessToken?: string;
    refreshToken?: string;
    tokenType?: string;
    expiresIn?: string;
  }> {
    if (payload.scope === 'captain') assertDriverApiConfigured();
    const endpoint =
      payload.scope === 'captain'
        ? `${DRIVER_API_BASE_URL}/auth/verify-otp`
        : `${CUSTOMER_API_BASE_URL}/auth/otp/verify`;
    const purpose =
      payload.scope === 'captain' && payload.purpose === 'reset'
        ? 'reset_password'
        : payload.purpose;

    return requestJson(endpoint, {
      method: 'POST',
      body: JSON.stringify({
        target: payload.target,
        code: payload.code,
        channel: payload.channel,
        purpose,
      }),
    });
  },

  async verifySignupOtps(payload: {
    scope: AuthScope;
    phone?: string;
    smsCode?: string;
    email?: string;
    emailCode?: string;
  }): Promise<{ verified: boolean; verificationStatus: AuthVerificationStatusDto }> {
    return requestJson(`${getBaseUrl(payload.scope)}/auth/signup/verify-otp`, {
      method: 'POST',
      body: JSON.stringify({
        ...(payload.phone ? { phone: payload.phone } : {}),
        ...(payload.smsCode ? { smsCode: payload.smsCode } : {}),
        ...(payload.email ? { email: payload.email } : {}),
        ...(payload.emailCode ? { emailCode: payload.emailCode } : {}),
      }),
    });
  },

  async oauthSignIn(payload: {
    scope: AuthScope;
    provider: 'google' | 'apple';
    idToken: string;
    authorizationCode?: string;
    email?: string;
    fullName?: string;
    firstName?: string;
    lastName?: string;
    avatarUrl?: string;
    phone?: string;
  }): Promise<AuthSessionResponse> {
    const endpoint = `${getBaseUrl(payload.scope)}/auth/${payload.provider}`;
    return requestJson<AuthSessionResponse>(endpoint, {
      method: 'POST',
      body: JSON.stringify({
        idToken: payload.idToken,
        ...(payload.authorizationCode ? { authorizationCode: payload.authorizationCode } : {}),
        ...(payload.email ? { email: payload.email } : {}),
        ...(payload.fullName ? { fullName: payload.fullName } : {}),
        ...(payload.firstName ? { firstName: payload.firstName } : {}),
        ...(payload.lastName ? { lastName: payload.lastName } : {}),
        ...(payload.avatarUrl ? { avatarUrl: payload.avatarUrl } : {}),
        ...(payload.phone ? { phone: payload.phone } : {}),
      }),
    });
  },

  async verifyFirebasePhoneOtp(payload: {
    scope: AuthScope;
    firebaseIdToken: string;
    phone?: string;
    email?: string;
    purpose?: 'signup' | 'login' | 'reset';
  }): Promise<{
    verified: boolean;
    provider: 'firebase';
    firebaseUid: string;
    phoneNumber: string;
    verificationStatus: AuthVerificationStatusDto;
    user?: AuthUserDto;
    accessToken?: string;
    refreshToken?: string;
  }> {
    return requestJson(`${getBaseUrl(payload.scope)}/auth/firebase/phone/verify`, {
      method: 'POST',
      body: JSON.stringify({
        firebaseIdToken: payload.firebaseIdToken,
        ...(payload.phone ? { phone: payload.phone } : {}),
        ...(payload.email ? { email: payload.email } : {}),
        purpose: payload.purpose ?? 'signup',
      }),
    });
  },

  async firebaseOAuthSignIn(payload: {
    scope: AuthScope;
    firebaseIdToken: string;
    phone?: string;
    fullName?: string;
  }): Promise<AuthSessionResponse> {
    return requestJson<AuthSessionResponse>(
      `${getBaseUrl(payload.scope)}/auth/firebase/oauth`,
      {
        method: 'POST',
        body: JSON.stringify({
          firebaseIdToken: payload.firebaseIdToken,
          ...(payload.phone ? { phone: payload.phone } : {}),
          ...(payload.fullName ? { fullName: payload.fullName } : {}),
          ...(payload.scope === 'customer' ? { role: 'customer' } : {}),
        }),
      }
    );
  },

  async getOtpStatus(payload: {
    scope: AuthScope;
    target: string;
    channel: 'sms' | 'email';
    purpose: 'signup' | 'login' | 'reset';
  }): Promise<OtpStatusDto> {
    const qs = new URLSearchParams({
      target: payload.target,
      channel: payload.channel,
      purpose: payload.purpose,
    }).toString();
    return requestJson<OtpStatusDto>(`${getBaseUrl(payload.scope)}/auth/otp/status?${qs}`, {
      method: 'GET',
    });
  },
  async requestPasswordReset(payload: {
    scope: AuthScope;
    target: string;
  }): Promise<{
    sent: boolean;
    channel: 'sms' | 'email';
    message: string;
    codeLength?: number;
    resendCooldownSeconds?: number;
    devOtpCode?: string;
    previewUrl?: string;
  }> {
    if (payload.scope === 'captain') assertDriverApiConfigured();
    const endpoint =
      payload.scope === 'captain'
        ? `${DRIVER_API_BASE_URL}/auth/forgot-password`
        : `${CUSTOMER_API_BASE_URL}/auth/password-reset/request`;
    return requestJson(endpoint, {
      method: 'POST',
      body: JSON.stringify({ target: payload.target }),
    });
  },

  async confirmPasswordReset(payload: {
    scope: AuthScope;
    target: string;
    code: string;
    newPassword: string;
  }): Promise<{ reset: boolean; message: string }> {
    if (payload.scope === 'captain') assertDriverApiConfigured();
    const endpoint =
      payload.scope === 'captain'
        ? `${DRIVER_API_BASE_URL}/auth/reset-password`
        : `${CUSTOMER_API_BASE_URL}/auth/password-reset/confirm`;
    return requestJson(endpoint, {
      method: 'POST',
      body: JSON.stringify({
        target: payload.target,
        code: payload.code,
        newPassword: payload.newPassword,
      }),
    });
  },

  async refreshTokens(scope: AuthScope, refreshToken: string): Promise<{
    accessToken: string;
    refreshToken: string;
    expiresIn: string;
  }> {
    return requestJson(`${getBaseUrl(scope)}/auth/refresh`, {
      method: 'POST',
      body: JSON.stringify({ refreshToken }),
    });
  },

  async logout(payload: {
    scope: AuthScope;
    accessToken?: string | null;
    refreshToken?: string | null;
  }): Promise<void> {
    if (payload.scope === 'captain') {
      if (!payload.accessToken) return;
      assertDriverApiConfigured();
      await requestJson(`${DRIVER_API_BASE_URL}/auth/logout`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${payload.accessToken}` },
      });
      return;
    }
    if (!payload.refreshToken) return;
    await requestJson(`${CUSTOMER_API_BASE_URL}/auth/logout`, {
      method: 'POST',
      body: JSON.stringify({ refreshToken: payload.refreshToken }),
    });
  },

  async uploadDriverProfilePhoto(
    accessToken: string,
    file: { uri: string; name: string; mimeType?: string }
  ): Promise<void> {
    assertDriverApiConfigured();
    const form = new FormData();
    form.append('photo', {
      uri: file.uri,
      name: file.name,
      type: file.mimeType || 'image/jpeg',
    } as unknown as Blob);
    await requestJson(`${DRIVER_API_BASE_URL}/profile/photo`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}` },
      body: form,
    });
  },

  async uploadDriverDocument(
    accessToken: string,
    docType: string,
    file: { uri: string; name: string; mimeType?: string }
  ): Promise<void> {
    assertDriverApiConfigured();
    const form = new FormData();
    form.append('docType', docType);
    form.append('file', {
      uri: file.uri,
      name: file.name,
      type: file.mimeType || 'image/jpeg',
    } as unknown as Blob);
    await requestJson(`${DRIVER_API_BASE_URL}/documents`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}` },
      body: form,
    });
  },

  async registerAndSubmitDriverVehicle(
    accessToken: string,
    vehicle: {
      vehicleType: string;
      vehicleMake: string;
      vehicleModel: string;
      registrationNumber: string;
      vehicleColor: string;
      manufacturingYear: string;
      vehicleImages: Record<'frontView' | 'sideView' | 'rearView', { uri: string; name: string; mimeType?: string } | null>;
    }
  ): Promise<{ applicationId?: string; status?: string }> {
    assertDriverApiConfigured();
    const createdVehicle = await requestJson<{ id: string }>(`${DRIVER_API_BASE_URL}/vehicles`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify({
        vehicleCategory: vehicle.vehicleType,
        make: vehicle.vehicleMake,
        model: vehicle.vehicleModel,
        plateNumber: vehicle.registrationNumber,
        color: vehicle.vehicleColor,
        manufactureYear: Number(vehicle.manufacturingYear),
      }),
    });

    const slots: ('frontView' | 'sideView' | 'rearView')[] = [
      'frontView',
      'sideView',
      'rearView',
    ];
    const imageForm = new FormData();
    let hasVehicleImages = false;
    for (const slot of slots) {
      const img = vehicle.vehicleImages[slot];
      if (!img) continue;
      hasVehicleImages = true;
      imageForm.append(slot, {
        uri: img.uri,
        name: img.name,
        type: img.mimeType || 'image/jpeg',
      } as unknown as Blob);
    }
    if (hasVehicleImages) {
      await requestJson(`${DRIVER_API_BASE_URL}/vehicles/${createdVehicle.id}/images`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}` },
        body: imageForm,
      });
    }

    return requestJson(`${DRIVER_API_BASE_URL}/onboarding/submit`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}` },
    });
  },
};
