export type CompanyPropertyRole =
  | 'COMPANY_FIELD_OFFICER'
  | 'COMPANY_REAL_ESTATE_AGENT'
  | 'COMPANY_COMPLIANCE_OFFICER';

export type UserRole =
  | 'CUSTOMER'
  | 'OWNER'
  | 'ADMIN'
  | 'PMS_ADMIN'
  | 'STAFF'
  | CompanyPropertyRole;

export interface UserProfile {
  id: number | string;
  onboardingId?: number | string;
  applicationId?: number | string;
  email: string;
  name?: string;
  phone?: string;
  role: UserRole;
  isOwnerVerified?: boolean;
}

export interface AuthSession {
  user: UserProfile;
  token?: string;
  refreshToken?: string;
  loginTime: string;
  accountPassword?: string;
}

export interface LoginRequest {
  email: string;
  password: string;
  expectedRole?: 'CUSTOMER' | 'OWNER' | 'ADMIN' | 'STAFF' | CompanyPropertyRole;
}

export interface LoginResponse {
  success?: boolean;
  status?: number;
  error?: string;
  message?: string;
  token?: string;
  accessToken?: string;
  refreshToken?: string;
  user?: {
    id: number | string;
    onboardingId?: number | string;
    applicationId?: number | string;
    email: string;
    name?: string;
    phone?: string;
    role?: string;
    isOwnerVerified?: boolean;
  };
  admin?: {
    id?: number | string;
    email?: string;
    fullName?: string;
    name?: string;
    role?: string;
  };
  onboardingId?: number | string;
  applicationId?: number | string;
  errors?: Record<string, string>;
}

export interface RegisterRequest {
  fullName: string;
  email: string;
  mobileNumber: string;
  password: string;
  confirmPassword: string;
  role?: 'USER' | 'CUSTOMER' | 'OWNER';
  termsAccepted?: boolean;
  privacyAccepted?: boolean;
  verificationMethod?: 'EMAIL' | 'MOBILE';
}

export interface RegisterResponse {
  success?: boolean;
  status?: number;
  error?: string;
  accountStatus?: string;
  message?: string;
  token?: string;
  user?: any;
  userId?: number | string;
  verificationId?: string;
  errors?: Record<string, string>;
}

export interface VerifyMobileOtpRequest {
  mobileNumber: string;
  verificationId?: string;
  otp: string;
}

export interface SendEmailOtpRequest {
  email: string;
}

export interface VerifyEmailOtpRequest {
  email: string;
  otp: string;
}

export interface SendMobileOtpRequest {
  mobileNumber: string;
}

export interface UpdateRegistrationEmailRequest {
  userId: number | string;
  password?: string;
  newEmail: string;
}

export interface UpdateRegistrationMobileRequest {
  userId: number | string;
  password?: string;
  newMobileNumber: string;
}

export interface ApiResponse {
  success?: boolean;
  status?: number;
  message?: string;
  error?: string;
  data?: any;
  verificationId?: string;
  resetToken?: string;
}

export interface ForgotPasswordSendOtpRequest {
  identifier: string;
  channel: 'EMAIL' | 'MOBILE';
}

export interface ForgotPasswordVerifyOtpRequest {
  identifier: string;
  channel: 'EMAIL' | 'MOBILE';
  otp: string;
  verificationId?: string;
}

export interface ForgotPasswordVerifyOtpResponse extends ApiResponse {
  resetToken?: string;
}

export interface ResetPasswordRequest {
  identifier: string;
  resetToken: string;
  newPassword: string;
  confirmPassword: string;
}

export interface DeleteAccountRequest {
  currentPassword?: string;
}
