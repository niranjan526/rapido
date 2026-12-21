export function validateEmail(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) {
    return 'Email address is required.';
  }
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(trimmed)) {
    return 'Enter a valid email address.';
  }
  return null;
}

const OBVIOUS_DUMMY_NUMBERS = new Set([
  '1234567890',
  '0123456789',
  '0987654321',
  '1234512345',
  '9999999999',
]);

function isDummyDigitSequence(digits: string): boolean {
  if (/^(\d)\1+$/.test(digits)) {
    return true;
  }
  const lastTen = digits.slice(-10);
  return OBVIOUS_DUMMY_NUMBERS.has(digits) || OBVIOUS_DUMMY_NUMBERS.has(lastTen);
}

/**
 * Validates signup/contact mobile numbers with country-aware rules and anti-dummy checks.
 * Note: format validation cannot confirm live SIM registration without an SMS/Lookup provider.
 */
export function validatePhone(
  value: string,
  countryCode = '+91'
): string | null {
  const trimmed = value.trim();
  const digits = trimmed.replace(/\D/g, '');
  if (!digits) {
    return 'Phone number is required.';
  }

  let nationalDigits = digits;
  const codeDigits = countryCode.replace(/\D/g, '');
  if (
    trimmed.startsWith('+') &&
    codeDigits &&
    digits.startsWith(codeDigits) &&
    digits.length > codeDigits.length
  ) {
    nationalDigits = digits.slice(codeDigits.length);
  }

  if (countryCode === '+91') {
    if (nationalDigits.length !== 10) {
      return 'Enter a valid 10-digit Indian mobile number.';
    }
    if (!/^[6-9]\d{9}$/.test(nationalDigits)) {
      return 'Indian mobile numbers must start with 6, 7, 8, or 9.';
    }
    if (isDummyDigitSequence(nationalDigits)) {
      return 'Enter a real mobile number (dummy or repeated numbers are not allowed).';
    }
    return null;
  }

  if (nationalDigits.length < 7 || nationalDigits.length > 13) {
    return 'Enter a valid mobile number.';
  }
  if (isDummyDigitSequence(nationalDigits)) {
    return 'Enter a real mobile number (dummy or repeated numbers are not allowed).';
  }
  return null;
}

/**
 * Login/password-reset identifier validation preserves legacy/demo 10-13 digit accounts.
 */
export function validatePhoneOrEmail(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) {
    return 'Phone number or email is required.';
  }
  if (trimmed.includes('@')) {
    return validateEmail(trimmed);
  }
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length < 10 || digits.length > 13) {
    return 'Enter a valid 10-digit mobile number.';
  }
  return null;
}

export function validatePassword(value: string): string | null {
  if (!value) {
    return 'Password is required.';
  }
  if (value.length < 6) {
    return 'Password must be at least 6 characters.';
  }
  return null;
}

export function validateFullName(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) {
    return 'Full name is required.';
  }
  if (trimmed.length < 2) {
    return 'Full name must be at least 2 characters.';
  }
  return null;
}

export function validateOtp(value: string, expectedLength = 6): string | null {
  const digits = value.replace(/\D/g, '');
  if (digits.length !== expectedLength) {
    return `Enter the ${expectedLength}-digit verification code.`;
  }
  return null;
}
