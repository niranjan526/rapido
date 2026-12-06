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

export function validatePhone(value: string): string | null {
  const digits = value.replace(/\D/g, '');
  if (!digits) {
    return 'Phone number is required.';
  }
  if (digits.length < 10 || digits.length > 13) {
    return 'Enter a valid 10-digit mobile number.';
  }
  return null;
}

export function validatePhoneOrEmail(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) {
    return 'Phone number or email is required.';
  }
  if (trimmed.includes('@')) {
    return validateEmail(trimmed);
  }
  return validatePhone(trimmed);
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
