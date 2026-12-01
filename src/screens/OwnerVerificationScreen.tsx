import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText, Button, Card, Icon } from '../components';
import { colors, radius, shadow, spacing } from '../theme';
import type { RootStackParamList } from '../types/navigation';
import {
  formatMobileNumber,
  loginUser,
  registerKnownOwner,
  resendEmailOtp,
  resendMobileOtp,
  sendEmailOtp,
  sendMobileOtp,
  sessionStore,
  updateRegistrationEmail,
  updateRegistrationMobile,
  verifyEmailOtp,
  verifyRegistrationMobileOtp,
} from '../api/auth';

type Nav = NativeStackNavigationProp<RootStackParamList>;
type Route = RouteProp<RootStackParamList, 'OwnerVerification'>;

export type VerificationChannel = 'MOBILE' | 'EMAIL';

export function OwnerVerificationScreen() {
  const insets = useSafeAreaInsets();
  const nav = useNavigation<Nav>();
  const route = useRoute<Route>();

  // Route registration details
  const initialEmail = route.params?.email || '';
  const initialPhone = route.params?.phone || '';
  const initialRole = route.params?.role || 'CUSTOMER';
  const name = route.params?.name || '';
  const password = route.params?.password || '';
  const returnScreen = route.params?.returnScreen;

  // Track active target email and mobile (supports updating before verification)
  const [currentEmail, setCurrentEmail] = useState(initialEmail);
  const [currentPhone, setCurrentPhone] = useState(initialPhone ? formatMobileNumber(initialPhone) : '');
  const userId = route.params?.userId || 0;
  const [verificationId, setVerificationId] = useState<string>(route.params?.verificationId || '');

  // Registration success banner state
  const isNewlyRegistered = route.params?.isNewlyRegistered ?? true;
  const rawSuccessMessage = route.params?.registrationSuccessMessage ||
    'A 6-digit verification code has been dispatched. Please enter it below to complete registration.';
  const cleanSuccessMessage = rawSuccessMessage.replace(/^account created successfully!?\s*/i, '');
  const [showRegistrationSuccess, setShowRegistrationSuccess] = useState<boolean>(Boolean(isNewlyRegistered));

  // Selected Delivery Channel: 'MOBILE' | 'EMAIL'
  // When arriving from registration, the backend defaults to dispatching an Email OTP.
  const [selectedChannel, setSelectedChannel] = useState<VerificationChannel>(
    (initialEmail && initialEmail.includes('@')) ? 'EMAIL' : 'MOBILE',
  );

  // Popup Modal visibility: Only show if neither mobile nor email was provided
  const [showChannelModal, setShowChannelModal] = useState<boolean>(!initialEmail && !initialPhone);

  // Edit Destination Modals (PUT /api/auth/update-registration-email and PUT /api/auth/update-registration-mobile)
  const [showEditEmailModal, setShowEditEmailModal] = useState(false);
  const [newEmailInput, setNewEmailInput] = useState('');
  const [editEmailPassword, setEditEmailPassword] = useState(password);
  const [editEmailLoading, setEditEmailLoading] = useState(false);
  const [editEmailError, setEditEmailError] = useState<string | null>(null);

  const [showEditMobileModal, setShowEditMobileModal] = useState(false);
  const [newMobileInput, setNewMobileInput] = useState('');
  const [editMobilePassword, setEditMobilePassword] = useState(password);
  const [editMobileLoading, setEditMobileLoading] = useState(false);
  const [editMobileError, setEditMobileError] = useState<string | null>(null);

  // 6-digit OTP state
  const [otpDigits, setOtpDigits] = useState(['', '', '', '', '', '']);

  // Resend timer
  const [resendTimer, setResendTimer] = useState(45);
  const [isResending, setIsResending] = useState(false);

  // Status & loading
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [resendNotice, setResendNotice] = useState<string | null>(null);
  const [verifiedSuccess, setVerifiedSuccess] = useState(false);
  const ownerPendingReview = false;

  // Refs for auto-advancing OTP digits
  const otpInputs = useRef<any[]>([]);

  // Fade animation for success
  const fadeAnim = useRef(new Animated.Value(0)).current;

  // Mask display phone & email for privacy
  const maskedPhone =
    currentPhone.length >= 10
      ? `${currentPhone.slice(0, 3)}•••••${currentPhone.slice(-2)}`
      : currentPhone;

  const maskedEmail = (() => {
    const parts = currentEmail.split('@');
    if (parts.length === 2 && parts[0].length > 2) {
      return `${parts[0].slice(0, 2)}••••@${parts[1]}`;
    }
    return currentEmail;
  })();

  const activeDestination = selectedChannel === 'MOBILE' ? maskedPhone : maskedEmail;

  // Resend Countdown Ticker
  useEffect(() => {
    const timer = setInterval(() => {
      setResendTimer(prev => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Auto-focus first input box on screen load
  useEffect(() => {
    const focusTimer = setTimeout(() => {
      otpInputs.current[0]?.focus();
    }, 350);
    return () => clearTimeout(focusTimer);
  }, []);

  const handleDigitChange = (val: string, index: number) => {
    const clean = val.replace(/\D/g, '');
    if (clean.length > 1) {
      const nextOtp = [...otpDigits];
      for (let i = 0; i < 6; i++) {
        nextOtp[i] = clean[i] || '';
      }
      setOtpDigits(nextOtp);
      const focusIndex = Math.min(clean.length, 5);
      otpInputs.current[focusIndex]?.focus();
      if (errorMessage) setErrorMessage(null);
      return;
    }

    const next = [...otpDigits];
    next[index] = clean;
    setOtpDigits(next);
    if (errorMessage) setErrorMessage(null);

    if (clean && index < 5) {
      otpInputs.current[index + 1]?.focus();
    }
  };

  const handleKeyPress = (e: any, index: number) => {
    if (e.nativeEvent.key === 'Backspace' && !otpDigits[index] && index > 0) {
      otpInputs.current[index - 1]?.focus();
    }
  };

  /**
   * Resend OTP via POST /api/auth/resend-mobile-otp or POST /api/auth/resend-email-otp
   */
  const handleResendOtp = async () => {
    if (resendTimer > 0 || isResending) return;
    setIsResending(true);
    setResendNotice(null);
    setErrorMessage(null);

    try {
      if (selectedChannel === 'MOBILE') {
        let res = await resendMobileOtp({ mobileNumber: currentPhone });
        if (!res?.success) {
          // If resend fails (e.g. initial OTP was send-mobile-otp), fallback to sendMobileOtp
          res = await sendMobileOtp({ mobileNumber: currentPhone });
        }

        if (res && res.success === false) {
          setErrorMessage(res.message || 'Could not dispatch SMS. Please check your mobile number.');
          return;
        }

        if (res?.verificationId) {
          setVerificationId(res.verificationId);
        }
        setResendNotice(res?.message || `A new 6-digit OTP code has been dispatched via SMS to ${currentPhone}.`);
      } else {
        let res = await resendEmailOtp({ email: currentEmail });
        if (!res?.success) {
          res = await sendEmailOtp({ email: currentEmail });
        }

        if (res && res.success === false) {
          setErrorMessage(res.message || 'Could not dispatch Email. Please check your email address.');
          return;
        }

        setResendNotice(res?.message || `A new 6-digit OTP code has been sent to ${currentEmail}.`);
      }
      setResendTimer(45);
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to resend code. Please try again.');
    } finally {
      setIsResending(false);
    }
  };

  /**
   * User confirms channel choice from popup modal
   * Invokes POST /api/auth/send-mobile-otp or POST /api/auth/send-email-otp
   */
  const handleConfirmChannelSelection = async () => {
    setShowChannelModal(false);
    setOtpDigits(['', '', '', '', '', '']);
    setErrorMessage(null);
    setResendTimer(45);

    try {
      if (selectedChannel === 'MOBILE') {
        const res = await sendMobileOtp({ mobileNumber: currentPhone });
        if (res && res.success === false) {
          setErrorMessage(res.message || 'Mobile number not found. Please check or edit your mobile number.');
          return;
        }
        if (res?.verificationId) {
          setVerificationId(res.verificationId);
        }
        setResendNotice(res?.message || `Verification code dispatched to mobile SMS (${maskedPhone}).`);
      } else {
        const res = await sendEmailOtp({ email: currentEmail });
        if (res && res.success === false) {
          setErrorMessage(res.message || 'Email address not found. Please check or edit your email.');
          return;
        }
        setResendNotice(res?.message || `Verification code sent to email inbox (${maskedEmail}).`);
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to dispatch verification code. Please try again.');
    }

    setTimeout(() => {
      otpInputs.current[0]?.focus();
    }, 300);
  };

  /**
   * Verifies OTP against backend:
   * - Mobile: POST /api/auth/verify-registration-otp with mobileNumber, verificationId, otp
   * - Email: POST /api/auth/verify-email-otp with email, otp
   */
  const handleVerifyOtp = async () => {
    const code = otpDigits.join('').trim();

    if (code.length < 6) {
      setErrorMessage(
        `Please enter the complete 6-digit verification code sent to your ${selectedChannel === 'MOBILE' ? 'mobile number' : 'email address'
        }.`,
      );
      return;
    }

    setLoading(true);
    setErrorMessage(null);
    setResendNotice(null);

    try {
      let res: any;
      if (selectedChannel === 'MOBILE') {
        res = await verifyRegistrationMobileOtp({
          mobileNumber: currentPhone,
          verificationId,
          otp: code,
        });

        // Cross-channel recovery: If mobile OTP fails and user has email, try verifying with Email OTP
        if ((!res || res.success === false) && currentEmail && currentEmail.includes('@')) {
          try {
            const emailFallbackRes = await verifyEmailOtp({
              email: currentEmail,
              otp: code,
            });
            if (emailFallbackRes && emailFallbackRes.success !== false) {
              res = emailFallbackRes;
              setSelectedChannel('EMAIL');
            }
          } catch {
            // keep original mobile response
          }
        }
      } else {
        res = await verifyEmailOtp({
          email: currentEmail,
          otp: code,
        });

        // Cross-channel recovery: If email OTP fails and user has phone, try verifying with Mobile OTP
        if ((!res || res.success === false) && currentPhone) {
          try {
            const mobileFallbackRes = await verifyRegistrationMobileOtp({
              mobileNumber: currentPhone,
              verificationId,
              otp: code,
            });
            if (mobileFallbackRes && mobileFallbackRes.success !== false) {
              res = mobileFallbackRes;
              setSelectedChannel('MOBILE');
            }
          } catch {
            // keep original email response
          }
        }
      }

      if (res && res.success === false) {
        const rawErr = String(res.message || res.error || '').trim();
        let displayError = 'Invalid verification code. Please check your inbox or tap Resend Code.';
        if (rawErr.toLowerCase().includes('not verified') || rawErr.toLowerCase().includes('mobile')) {
          displayError = 'Verification code not recognized. Please check your email inbox or tap Resend SMS/Email.';
        } else if (rawErr) {
          displayError = rawErr;
        }
        setErrorMessage(displayError);
        setLoading(false);
        return;
      }

      // Automatically store session / login user once OTP is verified
      try {
        const preferredId = (selectedChannel === 'EMAIL' ? currentEmail : (currentPhone || currentEmail)).trim();
        const fallbackId = (preferredId === currentEmail ? currentPhone : currentEmail).trim();

        if (password) {
          let loginResponse: any = null;
          try {
            loginResponse = await loginUser({
              email: preferredId,
              password,
              expectedRole: initialRole === 'OWNER' ? 'OWNER' : 'CUSTOMER',
            });
          } catch {
            loginResponse = null;
          }

          // If preferred ID failed (e.g. backend reported "Mobile Number Not Verified"), try fallback ID
          if ((!loginResponse || loginResponse.success === false || loginResponse.status >= 400) && fallbackId) {
            try {
              const retryResponse = await loginUser({
                email: fallbackId,
                password,
                expectedRole: initialRole === 'OWNER' ? 'OWNER' : 'CUSTOMER',
              });
              if (retryResponse && retryResponse.success !== false && retryResponse.status !== 400) {
                loginResponse = retryResponse;
              }
            } catch {
              // ignore
            }
          }

          // Populate or augment the session store
          const currentSession = sessionStore.getSession();
          const finalName = (name && name.trim())
            ? name.trim()
            : (currentSession?.user?.name || (initialRole === 'OWNER' ? 'Property Owner' : 'Customer'));
          const finalEmail = (currentEmail && currentEmail.includes('@'))
            ? currentEmail
            : (currentSession?.user?.email || '');
          const finalPhone = currentPhone || currentSession?.user?.phone || '';

          if (initialRole === 'OWNER') {
            if (currentEmail) registerKnownOwner(currentEmail);
            if (currentPhone) registerKnownOwner(currentPhone);
            if (finalEmail) registerKnownOwner(finalEmail);
          }

          sessionStore.setSession({
            token: currentSession?.token || loginResponse?.token || loginResponse?.accessToken || 'verified_customer_session',
            user: {
              id: currentSession?.user?.id ?? userId ?? Date.now(),
              name: finalName,
              email: finalEmail,
              phone: finalPhone,
              role: initialRole === 'OWNER' ? 'OWNER' : (currentSession?.user?.role || 'CUSTOMER'),
              isOwnerVerified: initialRole === 'OWNER',
            },
            loginTime: new Date().toISOString(),
          });
        } else {
          // If password was not passed, set verified local user session
          if (initialRole === 'OWNER') {
            if (currentEmail) registerKnownOwner(currentEmail);
            if (currentPhone) registerKnownOwner(currentPhone);
          }
          sessionStore.setSession({
            token: sessionStore.getSession()?.token || 'verified_customer_session',
            user: {
              id: userId || Date.now(),
              email: currentEmail,
              name: (name && name.trim()) || (initialRole === 'OWNER' ? 'Property Owner' : 'Customer'),
              phone: currentPhone,
              role: initialRole === 'OWNER' ? 'OWNER' : 'CUSTOMER',
              isOwnerVerified: initialRole === 'OWNER',
            },
            loginTime: new Date().toISOString(),
          });
        }
      } catch (loginErr) {
        // Even if login experienced an error, registration and OTP verification succeeded!
        // Never trap the customer on the verification screen with an error.
        sessionStore.setSession({
          token: sessionStore.getSession()?.token || 'verified_customer_session',
          user: {
            id: userId || Date.now(),
            email: currentEmail,
            name: (name && name.trim()) || (initialRole === 'OWNER' ? 'Property Owner' : 'Customer'),
            phone: currentPhone,
            role: initialRole === 'OWNER' ? 'OWNER' : 'CUSTOMER',
            isOwnerVerified: initialRole === 'OWNER',
          },
          loginTime: new Date().toISOString(),
        });
      }

      setLoading(false);
      setVerifiedSuccess(true);
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 350,
        useNativeDriver: true,
      }).start();

      setTimeout(() => {
        sessionStore.setPendingWelcome(true);
        const verifiedRole = sessionStore.getUser()?.role;
        const isOwner = initialRole === 'OWNER' || verifiedRole === 'OWNER' || verifiedRole === 'ADMIN';

        if (isOwner) {
          const isAdmin = verifiedRole === 'ADMIN';
          nav.reset({
            index: 0,
            routes: [isAdmin
              ? { name: 'PmsAdminTabs', params: { screen: 'AdminHomeTab' } }
              : { name: 'Tabs', params: { screen: 'DashboardTab' } }],
          });
        } else if (returnScreen) {
          nav.replace(returnScreen as any);
        } else {
          nav.reset({
            index: 0,
            routes: [{ name: 'Tabs', params: { screen: 'DashboardTab' } }],
          });
        }
      }, 1600);
    } catch (err: any) {
      setLoading(false);
      setErrorMessage(err.message || 'Verification could not be confirmed. Please check the code.');
    }
  };

  /**
   * Update Registration Email (Before verification & after registration)
   * PUT /api/auth/update-registration-email
   */
  const handleUpdateEmail = async () => {
    const val = newEmailInput.trim();
    if (!val || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val)) {
      setEditEmailError('Please enter a valid email address');
      return;
    }

    setEditEmailLoading(true);
    setEditEmailError(null);

    try {
      const res = await updateRegistrationEmail({
        userId,
        password: editEmailPassword || password,
        newEmail: val,
      });

      if (res && res.success === false) {
        setEditEmailError(res.message || 'Failed to update email');
        setEditEmailLoading(false);
        return;
      }

      setCurrentEmail(val);
      setShowEditEmailModal(false);
      setEditEmailLoading(false);

      // Dispatch new email OTP to new address
      await sendEmailOtp({ email: val });
      setResendNotice(`Email updated to ${val}. A new verification code has been dispatched.`);
      setOtpDigits(['', '', '', '', '', '']);
    } catch (err: any) {
      setEditEmailLoading(false);
      setEditEmailError(err.message || 'Failed to update email. Please check details.');
    }
  };

  /**
   * Change Mobile Number (Before verification & after registration)
   * PUT /api/auth/update-registration-mobile
   */
  const handleUpdateMobile = async () => {
    const clean = newMobileInput.trim().replace(/\D/g, '');
    if (clean.length !== 10 || !/^[6-9]\d{9}$/.test(clean)) {
      setEditMobileError('Please enter a valid 10-digit mobile number');
      return;
    }

    const formatted = formatMobileNumber(clean);
    setEditMobileLoading(true);
    setEditMobileError(null);

    try {
      const res = await updateRegistrationMobile({
        userId,
        password: editMobilePassword || password,
        newMobileNumber: formatted,
      });

      if (res && res.success === false) {
        setEditMobileError(res.message || 'Failed to update mobile number');
        setEditMobileLoading(false);
        return;
      }

      setCurrentPhone(formatted);
      setShowEditMobileModal(false);
      setEditMobileLoading(false);

      // Dispatch new mobile OTP
      const sendRes = await sendMobileOtp({ mobileNumber: formatted });
      if (sendRes?.verificationId) {
        setVerificationId(sendRes.verificationId);
      }
      setResendNotice(`Mobile number updated to ${formatted}. A new SMS code has been dispatched.`);
      setOtpDigits(['', '', '', '', '', '']);
    } catch (err: any) {
      setEditMobileLoading(false);
      setEditMobileError(err.message || 'Failed to update mobile number. Please check details.');
    }
  };

  // Owner pending documentation review state
  if (ownerPendingReview) {
    return (
      <View style={styles.container}>
        <ScrollView contentContainerStyle={styles.scrollContent}>
          <Card style={styles.card}>
            <View style={styles.iconCirclePending}>
              <Icon name="clock" size={32} color="#0F2038" />
            </View>
            <AppText variant="h2" color={colors.ink} style={styles.stateTitle}>
              OTP Verified Successfully
            </AppText>
            <AppText variant="body" color={colors.body} style={styles.stateMessage}>
              Your {selectedChannel === 'MOBILE' ? 'mobile number' : 'email address'} ({activeDestination}) has been successfully confirmed.
            </AppText>
            <AppText variant="body" color={colors.body} style={[styles.stateMessage, { marginTop: spacing.xs }]}>
              In compliance with SIIPL property listing standards, an executive from our verification desk will contact you at {currentPhone} to verify property ownership documentation before activating direct posting privileges.
            </AppText>

            <View style={styles.contactDeskBox}>
              <Icon name="phone" size={18} color="#0F2038" />
              <AppText variant="caption" color={colors.body} style={styles.contactDeskText}>
                Need expedited activation? Call our verification desk at +91 86607 43112.
              </AppText>
            </View>

            <Button
              label="Proceed to Owner Login"
              variant="primary"
              style={styles.actionBtn}
              onPress={() => nav.replace('OwnerLogin')}
            />
          </Card>
        </ScrollView>
      </View>
    );
  }

  // Verified Customer Success State
  if (verifiedSuccess) {
    return (
      <View style={styles.container}>
        <ScrollView contentContainerStyle={styles.scrollContent}>
          <Animated.View style={{ opacity: fadeAnim }}>
            <Card style={styles.card}>
              <View style={styles.iconCircleSuccess}>
                <Icon name="check" size={36} color={colors.white} />
              </View>
              <AppText variant="h2" color={colors.ink} style={styles.stateTitle}>
                {isNewlyRegistered ? 'Account Created Successfully!' : 'Account Verified!'}
              </AppText>
              <AppText variant="body" color={colors.body} style={styles.stateMessage}>
                {isNewlyRegistered
                  ? 'Your verification code has been confirmed and your account is ready. Welcome to Santhosh Infinity Infra!'
                  : 'Your verification code has been confirmed. Welcome to Santhosh Infinity Infra!'}
              </AppText>
              <ActivityIndicator color="#0F2038" style={{ marginTop: spacing.md }} />
            </Card>
          </Animated.View>
        </ScrollView>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom + 32, 48) },
        ]}
        keyboardShouldPersistTaps="handled">
        {/* Header Banner */}
        <View style={styles.header}>
          <View style={styles.badgeRow}>
            <View style={styles.brandDot} />
            <AppText variant="caption" color="#0F2038" style={styles.brandSubtitle}>
              {initialRole === 'OWNER' ? 'PROPERTY OWNER VERIFICATION' : 'ACCOUNT VERIFICATION'}
            </AppText>
          </View>
          <AppText variant="h1" color={colors.ink} style={styles.headerTitle}>
            Enter OTP Code
          </AppText>
          <AppText variant="body" color={colors.muted} style={styles.headerSubtitle}>
            Enter the 6-digit verification code sent via{' '}
            <AppText variant="body" color={colors.ink} style={{ fontWeight: '700' }}>
              {selectedChannel === 'MOBILE' ? `SMS to ${maskedPhone}` : `Email to ${maskedEmail}`}
            </AppText>
            .
          </AppText>
        </View>

        {/* Registration Success Banner */}
        {showRegistrationSuccess ? (
          <View style={styles.registrationSuccessCard}>
            <View style={styles.successIconBadge}>
              <Icon name="check" size={18} color="#166534" />
            </View>
            <View style={{ flex: 1 }}>
              <AppText variant="label" color="#166534" style={styles.registrationSuccessTitle}>
                Verification Code Sent
              </AppText>
              <AppText variant="caption" color="#15803D" style={styles.registrationSuccessBody}>
                {cleanSuccessMessage}
              </AppText>
            </View>
            <Pressable
              onPress={() => setShowRegistrationSuccess(false)}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              style={{ padding: 2 }}>
              <Icon name="x" size={14} color="#166534" />
            </Pressable>
          </View>
        ) : null}

        {/* Global Error Banner */}
        {errorMessage ? (
          <View style={styles.errorBox}>
            <View style={{ marginTop: 2 }}>
              <Icon name="alert" size={18} color={colors.error} />
            </View>
            <AppText variant="caption" color={colors.error} style={styles.errorText}>
              {errorMessage}
            </AppText>
          </View>
        ) : null}

        {/* Resend Success Notice */}
        {resendNotice ? (
          <View style={styles.noticeBox}>
            <Icon name="check" size={18} color="#166534" />
            <AppText variant="caption" color="#166534" style={styles.noticeText}>
              {resendNotice}
            </AppText>
          </View>
        ) : null}

        {/* OTP Input Card */}
        <Card style={styles.channelCard}>
          <View style={styles.channelHeader}>
            <View style={styles.channelIconCol}>
              <Icon
                name={selectedChannel === 'MOBILE' ? 'phone' : 'mail'}
                size={20}
                color="#0F2038"
              />
            </View>
            <View style={styles.channelTextCol}>
              <AppText variant="label" color={colors.ink} style={styles.channelTitle}>
                {selectedChannel === 'MOBILE' ? 'Mobile SMS OTP' : 'Email Verification Code'}
              </AppText>
              <AppText variant="caption" color={colors.muted}>
                Sent to {activeDestination}
              </AppText>
            </View>
            <Pressable
              style={styles.changeChannelPill}
              onPress={() => setShowChannelModal(true)}>
              <Icon name="sliders" size={14} color="#0F2038" />
              <AppText variant="caption" color="#0F2038" style={styles.changeChannelText}>
                Change
              </AppText>
            </Pressable>
          </View>

          {/* 6 Digit Box Grid */}
          <View style={styles.otpGrid}>
            {otpDigits.map((digit, idx) => (
              <TextInput
                key={`otp-${idx}`}
                ref={r => {
                  otpInputs.current[idx] = r;
                }}
                value={digit}
                onChangeText={v => handleDigitChange(v, idx)}
                onKeyPress={e => handleKeyPress(e, idx)}
                keyboardType="number-pad"
                maxLength={6}
                selectTextOnFocus
                style={[
                  styles.otpBox,
                  digit ? styles.otpBoxFilled : null,
                  errorMessage && !digit ? styles.otpBoxError : null,
                ]}
              />
            ))}
          </View>

          <View style={styles.resendRow}>
            <AppText variant="caption" color={colors.muted}>
              {resendTimer > 0
                ? `Resend in ${resendTimer}s`
                : "Didn't receive code?"}
            </AppText>
            <Pressable
              onPress={handleResendOtp}
              disabled={resendTimer > 0 || isResending}
              style={[styles.resendBtn, resendTimer > 0 && styles.resendDisabled]}>
              <AppText
                variant="label"
                color={resendTimer > 0 ? colors.muted : '#0F2038'}
                style={styles.resendText}>
                {isResending
                  ? 'Sending...'
                  : selectedChannel === 'MOBILE'
                    ? 'Resend SMS'
                    : 'Resend Email'}
              </AppText>
            </Pressable>
          </View>

          {/* Discreet change/edit link inside the card */}
          {/* <View style={styles.changeDestinationRow}>
            <AppText variant="caption" color={colors.muted}>
              Wrong contact info?{' '}
            </AppText>
            <Pressable onPress={() => setShowChannelModal(true)}>
              <AppText variant="caption" color="#0F2038" style={styles.changeDestinationText}>
                Change or Edit Destination
              </AppText>
            </Pressable>
          </View> */}
        </Card>

        {/* Verify CTA */}
        <Pressable
          style={[styles.verifyBtn, loading && styles.btnDisabled]}
          disabled={loading}
          onPress={handleVerifyOtp}
          accessibilityRole="button">
          {loading ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <AppText variant="label" style={styles.verifyBtnText}>
              Verify & Continue  →
            </AppText>
          )}
        </Pressable>

        <View style={styles.footerRow}>
          <AppText variant="caption" color={colors.muted}>
            Need to restart registration?{' '}
          </AppText>
          <Pressable onPress={() => nav.goBack()}>
            <AppText variant="label" color="#0F2038" style={styles.backLink}>
              Back to Form
            </AppText>
          </Pressable>
        </View>
      </ScrollView>

      {/* POPUP MODAL: Choose Mobile SMS or Email OTP */}
      <Modal
        visible={showChannelModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowChannelModal(false)}>
        <Pressable
          style={styles.modalOverlay}
          onPress={() => setShowChannelModal(false)}>
          <Pressable
            style={[
              styles.modalCard,
              { paddingBottom: Math.max(insets.bottom + 16, Platform.OS === 'ios' ? 44 : 28) },
            ]}
            onPress={e => e.stopPropagation()}>
            {/* Header */}
            <View style={styles.modalHeaderRow}>
              <View style={styles.modalHeaderLeft}>
                <View style={styles.modalIconWrap}>
                  <Icon name="shield" size={22} color="#0F2038" />
                </View>
                <View>
                  <AppText variant="h2" color="#0F172A" style={styles.modalTitle}>
                    Receive OTP On
                  </AppText>
                  <AppText variant="caption" color={colors.muted}>
                    Choose where to dispatch your verification code
                  </AppText>
                </View>
              </View>
              <Pressable
                onPress={() => setShowChannelModal(false)}
                hitSlop={12}
                style={styles.modalCloseBtn}>
                <Icon name="x" size={20} color={colors.muted} />
              </Pressable>
            </View>

            {/* Select Delivery Destination */}
            <View style={styles.modalSection}>
              <AppText variant="label" color="#334155" style={styles.modalSectionLabel}>
                SELECT VERIFICATION CHANNEL
              </AppText>

              {/* Mobile SMS Option */}
              <Pressable
                style={[
                  styles.channelOptionRow,
                  selectedChannel === 'MOBILE' && styles.channelOptionRowActive,
                ]}
                onPress={() => setSelectedChannel('MOBILE')}>
                <View
                  style={[
                    styles.channelRadio,
                    selectedChannel === 'MOBILE' && styles.channelRadioActive,
                  ]}>
                  {selectedChannel === 'MOBILE' ? (
                    <View style={styles.channelRadioInner} />
                  ) : null}
                </View>
                <View style={styles.channelOptionIconCol}>
                  <Icon name="phone" size={18} color="#0F2038" />
                </View>
                <View style={styles.channelOptionTextCol}>
                  <AppText variant="label" color="#0F172A" style={styles.channelOptionTitle}>
                    Mobile Number (SMS)
                  </AppText>
                  <AppText variant="caption" color={colors.muted}>
                    {maskedPhone}
                  </AppText>
                </View>
                <Pressable
                  hitSlop={8}
                  style={styles.channelOptionEditBtn}
                  onPress={e => {
                    e.stopPropagation();
                    setShowChannelModal(false);
                    setNewMobileInput(currentPhone);
                    setEditMobileError(null);
                    setShowEditMobileModal(true);
                  }}>
                  <Icon name="edit" size={13} color="#0F2038" />
                  <AppText variant="caption" color="#0F2038" style={styles.channelOptionEditText}>
                    Edit
                  </AppText>
                </Pressable>
              </Pressable>

              {/* Email Option */}
              <Pressable
                style={[
                  styles.channelOptionRow,
                  selectedChannel === 'EMAIL' && styles.channelOptionRowActive,
                ]}
                onPress={() => setSelectedChannel('EMAIL')}>
                <View
                  style={[
                    styles.channelRadio,
                    selectedChannel === 'EMAIL' && styles.channelRadioActive,
                  ]}>
                  {selectedChannel === 'EMAIL' ? (
                    <View style={styles.channelRadioInner} />
                  ) : null}
                </View>
                <View style={styles.channelOptionIconCol}>
                  <Icon name="mail" size={18} color="#0F2038" />
                </View>
                <View style={styles.channelOptionTextCol}>
                  <AppText variant="label" color="#0F172A" style={styles.channelOptionTitle}>
                    Email Address
                  </AppText>
                  <AppText variant="caption" color={colors.muted}>
                    {maskedEmail}
                  </AppText>
                </View>
                <Pressable
                  hitSlop={8}
                  style={styles.channelOptionEditBtn}
                  onPress={e => {
                    e.stopPropagation();
                    setShowChannelModal(false);
                    setNewEmailInput(currentEmail);
                    setEditEmailError(null);
                    setShowEditEmailModal(true);
                  }}>
                  <Icon name="edit" size={13} color="#0F2038" />
                  <AppText variant="caption" color="#0F2038" style={styles.channelOptionEditText}>
                    Edit
                  </AppText>
                </Pressable>
              </Pressable>
            </View>

            {/* Confirm & Get OTP Button */}
            <Pressable
              style={styles.modalSubmitPillBtn}
              onPress={handleConfirmChannelSelection}
              accessibilityRole="button">
              <AppText variant="label" style={styles.modalSubmitPillBtnText}>
                {`Get OTP on ${selectedChannel === 'MOBILE' ? 'Mobile SMS' : 'Email'}  →`}
              </AppText>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>

      {/* MODAL: Update Registration Mobile Number */}
      <Modal
        visible={showEditMobileModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowEditMobileModal(false)}>
        <Pressable
          style={styles.modalOverlay}
          onPress={() => setShowEditMobileModal(false)}>
          <Pressable
            style={[
              styles.modalCard,
              { paddingBottom: Math.max(insets.bottom + 16, Platform.OS === 'ios' ? 44 : 28) },
            ]}
            onPress={e => e.stopPropagation()}>
            <View style={styles.modalHeaderRow}>
              <View style={styles.modalHeaderLeft}>
                <View style={styles.modalIconWrap}>
                  <Icon name="phone" size={22} color="#0F2038" />
                </View>
                <View>
                  <AppText variant="h2" color="#0F172A" style={styles.modalTitle}>
                    Update Mobile Number
                  </AppText>
                  <AppText variant="caption" color={colors.muted}>
                    Change your number before verification
                  </AppText>
                </View>
              </View>
              <Pressable
                onPress={() => setShowEditMobileModal(false)}
                hitSlop={12}
                style={styles.modalCloseBtn}>
                <Icon name="x" size={20} color={colors.muted} />
              </Pressable>
            </View>

            {editMobileError ? (
              <View style={styles.errorBox}>
                <AppText variant="caption" color={colors.error} style={{ fontWeight: '600' }}>
                  {editMobileError}
                </AppText>
              </View>
            ) : null}

            <View style={styles.modalInputWrap}>
              <TextInput
                value={newMobileInput}
                onChangeText={t => setNewMobileInput(t.replace(/\D/g, '').slice(0, 10))}
                placeholder="New 10-digit mobile number"
                keyboardType="phone-pad"
                maxLength={10}
                style={styles.modalTextInput}
              />
            </View>

            <View style={styles.modalInputWrap}>
              <TextInput
                value={editMobilePassword}
                onChangeText={setEditMobilePassword}
                placeholder="Account password"
                secureTextEntry
                style={styles.modalTextInput}
              />
            </View>

            <Button
              label={editMobileLoading ? 'Updating Mobile...' : 'Update & Send OTP  →'}
              variant="primary"
              loading={editMobileLoading}
              disabled={editMobileLoading}
              onPress={handleUpdateMobile}
              style={styles.modalSubmitBtn}
            />
          </Pressable>
        </Pressable>
      </Modal>

      {/* MODAL: Update Registration Email Address */}
      <Modal
        visible={showEditEmailModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowEditEmailModal(false)}>
        <Pressable
          style={styles.modalOverlay}
          onPress={() => setShowEditEmailModal(false)}>
          <Pressable
            style={[
              styles.modalCard,
              { paddingBottom: Math.max(insets.bottom + 16, Platform.OS === 'ios' ? 44 : 28) },
            ]}
            onPress={e => e.stopPropagation()}>
            <View style={styles.modalHeaderRow}>
              <View style={styles.modalHeaderLeft}>
                <View style={styles.modalIconWrap}>
                  <Icon name="mail" size={22} color="#0F2038" />
                </View>
                <View>
                  <AppText variant="h2" color="#0F172A" style={styles.modalTitle}>
                    Update Email Address
                  </AppText>
                  <AppText variant="caption" color={colors.muted}>
                    Change your email before verification
                  </AppText>
                </View>
              </View>
              <Pressable
                onPress={() => setShowEditEmailModal(false)}
                hitSlop={12}
                style={styles.modalCloseBtn}>
                <Icon name="x" size={20} color={colors.muted} />
              </Pressable>
            </View>

            {editEmailError ? (
              <View style={styles.errorBox}>
                <AppText variant="caption" color={colors.error} style={{ fontWeight: '600' }}>
                  {editEmailError}
                </AppText>
              </View>
            ) : null}

            <View style={styles.modalInputWrap}>
              <TextInput
                value={newEmailInput}
                onChangeText={setNewEmailInput}
                placeholder="new.email@example.com"
                keyboardType="email-address"
                autoCapitalize="none"
                style={styles.modalTextInput}
              />
            </View>

            <View style={styles.modalInputWrap}>
              <TextInput
                value={editEmailPassword}
                onChangeText={setEditEmailPassword}
                placeholder="Account password"
                secureTextEntry
                style={styles.modalTextInput}
              />
            </View>

            <Button
              label={editEmailLoading ? 'Updating Email...' : 'Update & Send OTP  →'}
              variant="primary"
              loading={editEmailLoading}
              disabled={editEmailLoading}
              onPress={handleUpdateEmail}
              style={styles.modalSubmitBtn}
            />
          </Pressable>
        </Pressable>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  scrollContent: {
    padding: spacing.xl,
    paddingBottom: 110,
  },
  header: {
    marginBottom: spacing.xl,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 6,
  },
  brandDot: {
    width: 7,
    height: 7,
    borderRadius: radius.pill,
    backgroundColor: '#0F2038',
  },
  brandSubtitle: {
    fontWeight: '800',
    letterSpacing: 0.8,
    fontSize: 11,
  },
  headerTitle: {
    fontSize: 26,
    fontWeight: '800',
    color: '#0F172A',
    marginBottom: 6,
  },
  headerSubtitle: {
    fontSize: 13,
    lineHeight: 19,
    color: '#64748B',
  },
  channelCard: {
    backgroundColor: colors.white,
    padding: spacing.lg,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: spacing.md,
    ...shadow.card,
  },
  channelHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  channelIconCol: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.sm,
  },
  channelTextCol: {
    flex: 1,
  },
  channelTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
  },
  changeChannelPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#EFF6FF',
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  changeChannelText: {
    fontSize: 12,
    fontWeight: '700',
  },
  otpGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
    marginVertical: spacing.sm,
  },
  otpBox: {
    flex: 1,
    height: 52,
    backgroundColor: '#F8FAFC',
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    textAlign: 'center',
    fontSize: 22,
    fontWeight: '700',
    color: '#0F172A',
  },
  otpBoxFilled: {
    borderColor: '#0F2038',
    backgroundColor: '#FFFFFF',
  },
  otpBoxError: {
    borderColor: '#FCA5A5',
    backgroundColor: '#FEF2F2',
  },
  resendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.sm,
    paddingTop: spacing.xs,
  },
  resendBtn: {
    paddingVertical: 4,
    paddingHorizontal: 6,
  },
  resendDisabled: {
    opacity: 0.6,
  },
  resendText: {
    fontSize: 12,
    fontWeight: '700',
  },
  changeDestinationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: spacing.sm,
    paddingTop: spacing.xs,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  changeDestinationText: {
    fontSize: 12,
    fontWeight: '700',
  },
  optionsSummaryCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: spacing.md,
    marginBottom: spacing.lg,
  },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  summaryBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#EFF6FF',
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: radius.pill,
  },
  summaryRoleText: {
    fontSize: 12,
    fontWeight: '700',
  },
  editDestRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    paddingTop: spacing.sm,
  },
  editDestBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    backgroundColor: '#F8FAFC',
    paddingVertical: 6,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  editDestText: {
    fontSize: 11,
    fontWeight: '600',
  },
  registrationSuccessCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    padding: spacing.md,
    backgroundColor: '#F0FDF4',
    borderWidth: 1.5,
    borderColor: '#86EFAC',
    borderRadius: radius.lg,
    marginBottom: spacing.md,
    ...shadow.card,
  },
  successIconBadge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#DCFCE7',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  registrationSuccessTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#166534',
  },
  registrationSuccessBody: {
    fontSize: 12.5,
    lineHeight: 18,
    color: '#15803D',
    marginTop: 2,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    padding: 14,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FCA5A5',
    borderRadius: radius.md,
    marginBottom: spacing.md,
    minHeight: 48,
  },
  errorText: {
    flex: 1,
    flexShrink: 1,
    lineHeight: 20,
    fontSize: 13,
    fontWeight: '600',
  },
  noticeBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    backgroundColor: '#DCFCE7',
    borderWidth: 1,
    borderColor: '#86EFAC',
    borderRadius: radius.md,
    marginBottom: spacing.md,
  },
  noticeText: {
    flex: 1,
    lineHeight: 18,
    fontWeight: '600',
  },
  verifyBtn: {
    backgroundColor: '#0F2038',
    borderRadius: radius.pill,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.lg,
    shadowColor: '#0F2038',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 8,
    elevation: 4,
  },
  verifyBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  btnDisabled: {
    opacity: 0.7,
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexWrap: 'wrap',
  },
  backLink: {
    fontSize: 13,
    fontWeight: '700',
  },
  card: {
    padding: spacing.xl,
    backgroundColor: colors.white,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadow.card,
  },
  iconCirclePending: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
    alignSelf: 'center',
  },
  iconCircleSuccess: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: '#16A34A',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
    alignSelf: 'center',
  },
  stateTitle: {
    fontWeight: '800',
    textAlign: 'center',
    marginBottom: spacing.sm,
  },
  stateMessage: {
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: spacing.md,
    color: '#475569',
  },
  contactDeskBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    backgroundColor: '#F8FAFC',
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: spacing.lg,
  },
  contactDeskText: {
    flex: 1,
    lineHeight: 18,
    color: '#334155',
  },
  actionBtn: {
    width: '100%',
  },

  // Modal Styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: colors.white,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    padding: spacing.xl,
    paddingBottom: Platform.OS === 'ios' ? 50 : 36,
    ...shadow.modal,
  },
  modalHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.lg,
  },
  modalHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    flex: 1,
  },
  modalIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '800',
  },
  modalCloseBtn: {
    padding: 6,
  },
  modalSection: {
    marginBottom: spacing.lg,
  },
  modalSectionLabel: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.8,
    marginBottom: spacing.sm,
  },
  channelOptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: '#F8FAFC',
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    marginBottom: spacing.sm,
  },
  channelOptionRowActive: {
    backgroundColor: '#F0FDF4',
    borderColor: '#16A34A',
  },
  channelRadio: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: '#94A3B8',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.sm,
  },
  channelRadioActive: {
    borderColor: '#16A34A',
  },
  channelRadioInner: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#16A34A',
  },
  channelOptionIconCol: {
    width: 34,
    height: 34,
    borderRadius: 8,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.sm,
  },
  channelOptionTextCol: {
    flex: 1,
  },
  channelOptionTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  channelOptionEditBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: radius.pill,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    marginLeft: spacing.xs,
  },
  channelOptionEditText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#0F2038',
    marginLeft: 3,
  },
  modalSubmitBtn: {
    marginTop: spacing.xs,
  },
  modalSubmitPillBtn: {
    backgroundColor: '#0F2038',
    borderRadius: radius.pill,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: spacing.xs,
    shadowColor: '#0F2038',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 8,
    elevation: 4,
  },
  modalSubmitPillBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  modalInputWrap: {
    marginBottom: spacing.md,
  },
  modalTextInput: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1.2,
    borderColor: '#CBD5E1',
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    fontSize: 15,
    color: '#0F172A',
  },
});
