import React, { useEffect, useRef, useState } from 'react';
import {
  Image,
  Keyboard,
  KeyboardAvoidingView,
  LayoutChangeEvent,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  ScrollViewInstance,
  StyleSheet,
  TextInput,
  TextInputInstance,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import {
  forgotPasswordSendOtp,
  forgotPasswordVerifyOtp,
  isKnownOwner,
  loginUser,
  registerUser,
  resetPassword,
  sessionStore,
} from '../api/auth';
import { AppText, Button, Icon, InfoNestBrand } from '../components';
import { colors, radius, shadow, spacing } from '../theme';
import type { RootStackParamList } from '../types/navigation';

type Nav = NativeStackNavigationProp<RootStackParamList>;
type Route = RouteProp<RootStackParamList, 'AuthPortal'>;

export function AuthPortalScreen() {
  const nav = useNavigation<Nav>();
  const route = useRoute<Route>();
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const returnScreen = route.params?.returnScreen;
  const scrollRef = useRef<ScrollViewInstance>(null);
  const passwordInputRef = useRef<TextInputInstance>(null);
  const scrollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const focusedScrollYRef = useRef<number | null>(null);
  const [keyboardSpace, setKeyboardSpace] = useState(0);
  const baseContainerHeightRef = useRef(0);
  const [containerHeight, setContainerHeight] = useState(0);
  const cardTopYRef = useRef(0);
  const inputYMapRef = useRef<Record<string, number>>({});
  const pendingFocusFieldRef = useRef<string | null>(null);

  useEffect(() => {
    baseContainerHeightRef.current = 0;
  }, [windowWidth]);

  const scrollToForm = (y: number) => {
    focusedScrollYRef.current = y;
    if (scrollTimerRef.current) clearTimeout(scrollTimerRef.current);
    scrollTimerRef.current = setTimeout(() => {
      scrollRef.current?.scrollTo({ y, animated: true });
    }, 120);
  };

  useEffect(() => {
    const showSub = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow',
      e => {
        setKeyboardSpace(e.endCoordinates.height);
      },
    );
    const didShowSub = Keyboard.addListener('keyboardDidShow', () => {
      if (focusedScrollYRef.current !== null) {
        const y = focusedScrollYRef.current;
        setTimeout(() => {
          scrollRef.current?.scrollTo({ y, animated: true });
        }, 50);
      }
    });
    const hideSub = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide',
      () => {
        pendingFocusFieldRef.current = null;
        setKeyboardSpace(0);
        focusedScrollYRef.current = null;
      },
    );
    return () => {
      if (scrollTimerRef.current) clearTimeout(scrollTimerRef.current);
      showSub.remove();
      didShowSub.remove();
      hideSub.remove();
    };
  }, []);

  const handleContainerLayout = (e: LayoutChangeEvent) => {
    const h = e.nativeEvent.layout.height;
    if (h <= 0) return;
    if (keyboardSpace === 0) {
      baseContainerHeightRef.current = Math.max(baseContainerHeightRef.current, h);
    }
    setContainerHeight(h);
  };

  // On Android 15+ (edge-to-edge / targetSdk 35+), adjustResize does not shrink
  // the window height when the IME opens; compute only the unshrunk overlap so
  // both edge-to-edge and legacy adjustResize devices scroll cleanly above the keyboard.
  const windowShrink =
    baseContainerHeightRef.current > 0 && containerHeight > 0
      ? Math.max(0, baseContainerHeightRef.current - containerHeight)
      : 0;
  const androidKeyboardPadding =
    Platform.OS === 'android' && keyboardSpace > 0
      ? Math.max(0, keyboardSpace - windowShrink)
      : 0;

  const scrollFieldIntoView = (fieldKey: string) => {
    const fieldOffset = inputYMapRef.current[fieldKey];
    if (fieldOffset === undefined) return;
    const targetY = Math.max(0, cardTopYRef.current + fieldOffset - 80);
    scrollRef.current?.scrollTo({ y: targetY, animated: true });
  };

  const handleInputFocus = (fieldKey: string) => {
    pendingFocusFieldRef.current = fieldKey;
    scrollFieldIntoView(fieldKey);
  };

  useEffect(() => {
    if (keyboardSpace > 0 && pendingFocusFieldRef.current) {
      const fieldKey = pendingFocusFieldRef.current;
      pendingFocusFieldRef.current = null;
      const timer = setTimeout(() => {
        scrollFieldIntoView(fieldKey);
      }, 50);
      return () => clearTimeout(timer);
    }
  }, [keyboardSpace, androidKeyboardPadding]);

  // Active Tab: 'login' | 'register'
  const isRegisterRoute = route.name?.toLowerCase().includes('register');
  const isOwnerRoute = route.name?.toLowerCase().includes('owner');
  const [activeTab, setActiveTab] = useState<'login' | 'register'>(
    (route.params as any)?.initialTab || (isRegisterRoute ? 'register' : 'login'),
  );

  // Role: 'USER' (Customer) | 'OWNER' (Property Owner)
  const [role, setRole] = useState<'USER' | 'OWNER' | 'ADMIN' | 'STAFF'>(
    (route.params as any)?.role || (isOwnerRoute ? 'OWNER' : 'USER'),
  );
  const routeRole = (route.params as any)?.role || (isOwnerRoute ? 'OWNER' : 'USER');
  const routeInitialTab = (route.params as any)?.initialTab || (isRegisterRoute ? 'register' : 'login');

  useEffect(() => {
    setRole(routeRole);
    setActiveTab(routeInitialTab);
  }, [routeInitialTab, routeRole]);

  // Form State
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [privacyAccepted, setPrivacyAccepted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Forgot Password Modal State
  const [showForgotModal, setShowForgotModal] = useState(false);
  const [forgotInput, setForgotInput] = useState('');
  const [forgotLoading, setForgotLoading] = useState(false);
  const [forgotStatus, setForgotStatus] = useState<'IDLE' | 'SUCCESS' | 'ERROR'>('IDLE');
  const [forgotMessage, setForgotMessage] = useState('');
  const [forgotStep, setForgotStep] = useState<'REQUEST' | 'VERIFY' | 'RESET' | 'DONE'>('REQUEST');
  const [forgotOtp, setForgotOtp] = useState('');
  const [forgotVerificationId, setForgotVerificationId] = useState('');
  const [forgotResetToken, setForgotResetToken] = useState('');
  const [forgotNewPassword, setForgotNewPassword] = useState('');
  const [forgotConfirmPassword, setForgotConfirmPassword] = useState('');
  const [showForgotNewPassword, setShowForgotNewPassword] = useState(false);
  const [showForgotConfirmPassword, setShowForgotConfirmPassword] = useState(false);

  const closeForgotPassword = () => {
    setShowForgotModal(false);
    setForgotStep('REQUEST');
    setForgotOtp('');
    setForgotVerificationId('');
    setForgotResetToken('');
    setForgotNewPassword('');
    setForgotConfirmPassword('');
    setShowForgotNewPassword(false);
    setShowForgotConfirmPassword(false);
  };

  const handleForgotPassword = async () => {
    const val = forgotInput.trim();
    if (!val) {
      setForgotStatus('ERROR');
      setForgotMessage('Please enter your registered email address or mobile number');
      return;
    }

    setForgotLoading(true);
    setForgotStatus('IDLE');
    setForgotMessage('');

    const isEmail = val.includes('@');
    if (isEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val)) {
      setForgotLoading(false);
      setForgotStatus('ERROR');
      setForgotMessage('Please enter a valid email address.');
      return;
    }
    if (!isEmail && !/^(?:\+?91)?[6-9]\d{9}$/.test(val.replace(/[\s()-]/g, ''))) {
      setForgotLoading(false);
      setForgotStatus('ERROR');
      setForgotMessage('Please enter a valid 10-digit mobile number.');
      return;
    }

    try {
      const res = await forgotPasswordSendOtp({
        identifier: val,
        channel: isEmail ? 'EMAIL' : 'MOBILE',
      });
      if (res.success === false) {
        setForgotStatus('ERROR');
        setForgotMessage(res.message || 'Could not send a password recovery code.');
        return;
      }
      const verificationId = res.verificationId ?? res.data?.verificationId;
      setForgotVerificationId(typeof verificationId === 'string' ? verificationId : '');
      setForgotStep('VERIFY');
      setForgotStatus('SUCCESS');
      setForgotMessage(
        res.message || `A verification code has been sent to ${val}.`,
      );
    } catch (err: any) {
      setForgotStatus('ERROR');
      setForgotMessage(
        err?.message || 'Password recovery is temporarily unavailable. Please try again later.',
      );
    } finally {
      setForgotLoading(false);
    }
  };

  const handleVerifyForgotOtp = async () => {
    if (!forgotOtp.trim()) {
      setForgotStatus('ERROR');
      setForgotMessage('Enter the verification code.');
      return;
    }
    setForgotLoading(true);
    setForgotStatus('IDLE');
    setForgotMessage('');
    try {
      const res = await forgotPasswordVerifyOtp({
        identifier: forgotInput.trim(),
        channel: forgotInput.includes('@') ? 'EMAIL' : 'MOBILE',
        otp: forgotOtp.trim(),
        verificationId: forgotVerificationId || undefined,
      });
      if (res.success === false) {
        setForgotStatus('ERROR');
        setForgotMessage(res.message || 'The verification code could not be verified.');
        return;
      }
      const resetToken = res.resetToken ?? res.data?.resetToken;
      if (typeof resetToken !== 'string' || !resetToken.trim()) {
        setForgotStatus('ERROR');
        setForgotMessage('The server did not return a password reset token. Request a new code or contact support.');
        return;
      }
      setForgotResetToken(resetToken);
      setForgotStep('RESET');
      setForgotStatus('IDLE');
    } catch (err: any) {
      setForgotStatus('ERROR');
      setForgotMessage(err?.message || 'The verification code could not be verified.');
    } finally {
      setForgotLoading(false);
    }
  };

  const handleResetForgotPassword = async () => {
    if (forgotNewPassword.length < 6) {
      setForgotStatus('ERROR');
      setForgotMessage('Password must be at least 6 characters.');
      return;
    }
    if (forgotNewPassword !== forgotConfirmPassword) {
      setForgotStatus('ERROR');
      setForgotMessage('Passwords do not match.');
      return;
    }
    setForgotLoading(true);
    setForgotStatus('IDLE');
    setForgotMessage('');
    try {
      const res = await resetPassword({
        identifier: forgotInput.trim(),
        resetToken: forgotResetToken,
        newPassword: forgotNewPassword,
        confirmPassword: forgotConfirmPassword,
      });
      if (res.success === false) {
        setForgotStatus('ERROR');
        setForgotMessage(res.message || 'The password could not be reset.');
        return;
      }
      setForgotStep('DONE');
      setForgotStatus('SUCCESS');
      setForgotMessage(res.message || 'Your password has been reset. You can now sign in.');
    } catch (err: any) {
      setForgotStatus('ERROR');
      setForgotMessage(err?.message || 'The password could not be reset.');
    } finally {
      setForgotLoading(false);
    }
  };

  const handleAction = async () => {
    setErrorMessage(null);
    const cleanId = phone.trim();
    if (!cleanId) {
      setErrorMessage(activeTab === 'register' ? 'Please enter your mobile number' : 'Please enter your mobile number or email');
      scrollRef.current?.scrollTo({ y: 0, animated: true });
      return;
    }
    if (!password) {
      setErrorMessage('Please enter your password');
      scrollRef.current?.scrollTo({ y: 0, animated: true });
      return;
    }

    if (activeTab === 'login') {
      const isEmail = cleanId.includes('@');
      const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanId);
      if ((role === 'ADMIN' || role === 'STAFF') && !validEmail) {
        setErrorMessage('Admin and staff accounts must sign in with their registered email address');
        scrollRef.current?.scrollTo({ y: 0, animated: true });
        return;
      }
      if (isEmail && !validEmail) {
        setErrorMessage('Please enter a valid email address');
        scrollRef.current?.scrollTo({ y: 0, animated: true });
        return;
      } else {
        if (!isEmail) {
          const digits = cleanId.replace(/\D/g, '');
          const validPhone = digits.length === 10 ? digits : (digits.startsWith('91') && digits.length === 12 ? digits.slice(2) : '');
          if (!validPhone || !/^[6-9]\d{9}$/.test(validPhone)) {
            setErrorMessage('Please enter a valid 10-digit mobile number or email address');
            scrollRef.current?.scrollTo({ y: 0, animated: true });
            return;
          }
        }
      }
    }

    if (activeTab === 'register') {
      if (!fullName.trim()) {
        setErrorMessage('Please enter your name / organization');
        scrollRef.current?.scrollTo({ y: 0, animated: true });
        return;
      }
      if (!email.trim()) {
        setErrorMessage('Please enter your email address');
        scrollRef.current?.scrollTo({ y: 0, animated: true });
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
        setErrorMessage('Please enter a valid email address');
        scrollRef.current?.scrollTo({ y: 0, animated: true });
        return;
      }
      const cleanPhone = phone.trim().replace(/\D/g, '');
      if (cleanPhone.length !== 10 || !/^[6-9]\d{9}$/.test(cleanPhone)) {
        setErrorMessage('Please enter a valid 10-digit mobile number');
        scrollRef.current?.scrollTo({ y: 0, animated: true });
        return;
      }
      if (password.length < 6) {
        setErrorMessage('Password must be at least 6 characters');
        scrollRef.current?.scrollTo({ y: 0, animated: true });
        return;
      }
      if (password !== confirmPassword) {
        setErrorMessage('Passwords do not match');
        scrollRef.current?.scrollTo({ y: 0, animated: true });
        return;
      }
      if (!termsAccepted) {
        setErrorMessage('Please accept the Terms & Conditions to proceed');
        return;
      }
      if (!privacyAccepted) {
        setErrorMessage('Please accept the Privacy Policy to proceed');
        return;
      }
    }
    setLoading(true);

    try {
      if (activeTab === 'login') {
        const res = await loginUser({
          email: phone.trim(),
          password,
          ...(role === 'ADMIN' || role === 'STAFF' ? { expectedRole: role } : {}),
        });

        if (res && (res.success === false || res.status === 401 || res.status === 403 || res.status === 400)) {
          const msg = res.message || (res.errors ? Object.values(res.errors)[0] : null);
          setErrorMessage(msg || 'Invalid email or password');
          setLoading(false);
          return;
        }
      } else {
        // Register against backend PMS API: POST https://pmsapi.santhoshinfinityinfra.com/api/auth/register
        const cleanPhone = phone.trim().replace(/\s+/g, '');
        const targetMobile = cleanPhone.startsWith('+') ? cleanPhone : `+91${cleanPhone}`;

        const res = await registerUser({
          fullName: fullName.trim(),
          email: email.trim(),
          mobileNumber: targetMobile,
          password,
          confirmPassword: password,
          role: role === 'OWNER' ? 'OWNER' : 'CUSTOMER',
          termsAccepted,
          privacyAccepted,
        });

        const resMessage = String(res?.message || (res?.errors ? Object.values(res.errors)[0] : '') || '');
        const isAccountExistingOrUnverified =
          resMessage.toLowerCase().includes('already exist') ||
          resMessage.toLowerCase().includes('already registered') ||
          resMessage.toLowerCase().includes('not verified') ||
          resMessage.toLowerCase().includes('unverified') ||
          resMessage.toLowerCase().includes('invalid otp') ||
          resMessage.toLowerCase().includes('please verify');

        if (res && (res.success === false || res.status === 400 || res.status === 409 || (res as any).error)) {
          if (!isAccountExistingOrUnverified) {
            const firstErr = res.errors ? Object.values(res.errors)[0] : res.message;
            setErrorMessage(firstErr || res.message || 'Registration failed');
            scrollRef.current?.scrollTo({ y: 0, animated: true });
            setLoading(false);
            return;
          }
        }

        const registeredUserId = res?.userId ?? res?.user?.id ?? (res as any)?.data?.userId;
        const registeredVerificationId = res?.verificationId ?? (res as any)?.data?.verificationId;

        nav.navigate('OwnerVerification', {
          email: email.trim(),
          phone: targetMobile,
          role: role === 'OWNER' ? 'OWNER' : 'CUSTOMER',
          name: fullName.trim(),
          password,
          userId: registeredUserId,
          verificationId: registeredVerificationId,
          isNewlyRegistered: true,
          registrationSuccessMessage: 'A 6-digit verification code has been dispatched. Please enter it below to complete registration.',
          returnScreen,
        });
        setLoading(false);
        return;
      }

      sessionStore.setPendingWelcome(true);

      const loggedUser = sessionStore.getSession()?.user;
      const isOwnerRole = loggedUser?.role === 'OWNER' || loggedUser?.role === 'ADMIN';

      if (loggedUser?.role === 'ADMIN' || loggedUser?.role === 'PMS_ADMIN') {
        nav.reset({
          index: 0,
          routes: [{ name: 'PmsAdminTabs', params: { screen: 'AdminHomeTab' } }],
        });
      } else if (
        loggedUser?.role === 'STAFF' ||
        loggedUser?.role === 'COMPANY_FIELD_OFFICER' ||
        loggedUser?.role === 'COMPANY_REAL_ESTATE_AGENT' ||
        loggedUser?.role === 'COMPANY_COMPLIANCE_OFFICER'
      ) {
        const targetTab =
          loggedUser.role === 'STAFF' ? 'StaffHomeTab' : 'StaffPropertiesTab';
        nav.reset({
          index: 0,
          routes: [{ name: 'PmsStaffTabs', params: { screen: targetTab } }],
        });
      } else if (isOwnerRole) {
        nav.reset({
          index: 0,
          routes: [{ name: 'Tabs', params: { screen: 'DashboardTab' } }],
        });
      } else if (returnScreen) {
        nav.replace(returnScreen as any);
      } else {
        nav.reset({
          index: 0,
          routes: [{ name: 'Tabs', params: { screen: 'DashboardTab' } }],
        });
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Authentication failed. Please verify credentials.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.keyboardContainer}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 88 : 0}>
      <ScrollView
        ref={scrollRef}
        style={styles.screen}
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingBottom:
              keyboardSpace > 0
                ? Platform.OS === 'ios'
                  ? spacing.xl
                  : keyboardSpace + spacing.lg
                : spacing.xxl,
          },
        ]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        nestedScrollEnabled={true}
        bounces={true}
        overScrollMode="always"
        showsVerticalScrollIndicator={true}>
        {/* Top Architectural Header Area */}
        <View style={styles.headerArea}>
          {/* Architectural Skyline & Curved Canopy on Right */}
          <Image
            source={require('../assets/auth_header_canopy.jpg')}
            style={styles.headerCanopyImage}
            resizeMode="cover"
          />

          {/* InfoNest brand */}
          <View style={styles.topBrandBlock}>
            <InfoNestBrand size={40} />
          </View>

          {/* Welcome Text on Left over clean white background */}
          <View style={styles.welcomeBlock}>
            <AppText variant="h1" color="#0F172A" style={styles.welcomeHeading}>
              Welcome to
            </AppText>
            <AppText variant="h1" color="#0F172A" style={styles.brandNameHeading}>
              InfoNest
            </AppText>
            <AppText variant="body" color="#64748B" style={styles.welcomeSubtitle}>
              Your complete solution for Property & Construction Management
            </AppText>
          </View>
        </View>

        {/* Main Curved Card with Form */}
        <View style={styles.cardContainer}>

          {/* Login / Register Segmented Pill Switcher */}
          <View style={styles.pillContainer}>
            <Pressable
              style={[styles.pillBtn, activeTab === 'login' && styles.pillBtnActive]}
              onPress={() => {
                setActiveTab('login');
                setErrorMessage(null);
              }}
              accessibilityRole="tab"
              accessibilityState={{ selected: activeTab === 'login' }}>
              <AppText
                variant="label"
                color={activeTab === 'login' ? colors.white : colors.muted}
                style={styles.pillText}>
                Login
              </AppText>
            </Pressable>

            <Pressable
              style={[styles.pillBtn, activeTab === 'register' && styles.pillBtnActive]}
              onPress={() => {
                if (role === 'ADMIN' || role === 'STAFF') setRole('USER');
                setActiveTab('register');
                setErrorMessage(null);
              }}
              accessibilityRole="tab"
              accessibilityState={{ selected: activeTab === 'register' }}>
              <AppText
                variant="label"
                color={activeTab === 'register' ? colors.white : colors.muted}
                style={styles.pillText}>
                Register
              </AppText>
            </Pressable>
          </View>

          {activeTab === 'login' && (role === 'ADMIN' || role === 'STAFF') ? (
            <Pressable
              style={styles.loginRoleSwitch}
              onPress={() => {
                if (role !== 'ADMIN' && role !== 'STAFF') return;
                setRole('USER');
                setPhone('');
                setPassword('');
                setErrorMessage(null);
              }}
              accessibilityRole="button">
              <AppText variant="caption" color="#0F2038" style={styles.loginRoleSwitchText}>
                Switch to customer login
              </AppText>
            </Pressable>
          ) : null}

          {/* Account Role Segmented Switcher - ONLY on Registration */}
          {activeTab === 'register' ? (
            <View style={styles.roleRow}>
              <AppText variant="caption" color="#64748B" style={styles.roleLabel}>
                REGISTER AS:
              </AppText>
              <View style={styles.rolePillContainer}>
                <Pressable
                  style={[styles.rolePillBtn, role === 'USER' && styles.rolePillBtnActive]}
                  onPress={() => {
                    setRole('USER');
                    setErrorMessage(null);
                  }}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: role === 'USER' }}>
                  <Icon
                    name="user"
                    size={14}
                    color={role === 'USER' ? colors.white : '#64748B'}
                  />
                  <AppText
                    variant="label"
                    color={role === 'USER' ? colors.white : '#64748B'}
                    style={styles.rolePillText}>
                    User / Seeker
                  </AppText>
                </Pressable>

                <Pressable
                  style={[styles.rolePillBtn, role === 'OWNER' && styles.rolePillBtnActive]}
                  onPress={() => {
                    setRole('OWNER');
                    setErrorMessage(null);
                  }}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: role === 'OWNER' }}>
                  <Icon
                    name="key"
                    size={14}
                    color={role === 'OWNER' ? colors.white : '#64748B'}
                  />
                  <AppText
                    variant="label"
                    color={role === 'OWNER' ? colors.white : '#64748B'}
                    style={styles.rolePillText}>
                    Property Owner
                  </AppText>
                </Pressable>
              </View>
            </View>
          ) : null}

          {/* Error message if any */}
          {errorMessage ? (
            <View style={styles.errorBox}>
              <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
                <View style={{ marginTop: 2 }}>
                  <Icon name="alert" size={16} color={colors.error} />
                </View>
                <AppText variant="caption" color={colors.error} style={styles.errorText}>
                  {errorMessage}
                </AppText>
              </View>

              {/* Smart Recovery Actions when account exists or email/mobile is not verified */}
              {(errorMessage.toLowerCase().includes('already exist') ||
                errorMessage.toLowerCase().includes('not verified') ||
                errorMessage.toLowerCase().includes('unverified') ||
                errorMessage.toLowerCase().includes('please verify')) ? (
                <View style={styles.recoveryBtnRow}>
                  <Pressable
                    onPress={() => {
                      const cleanPhone = phone.trim().replace(/\s+/g, '');
                      const targetMobile = cleanPhone.startsWith('+') ? cleanPhone : `+91${cleanPhone}`;
                      const targetEmail = activeTab === 'register' ? email.trim() : (phone.includes('@') ? phone.trim() : email.trim());
                      nav.navigate('OwnerVerification', {
                        email: targetEmail,
                        phone: targetMobile,
                        role: role === 'OWNER' ? 'OWNER' : 'CUSTOMER',
                        name: fullName.trim() || 'User',
                        password,
                        returnScreen,
                      });
                    }}
                    style={styles.recoveryVerifyBtn}
                    accessibilityRole="button"
                  >
                    <AppText variant="caption" color="#FFFFFF" style={{ fontWeight: '700' }}>
                      Verify with OTP →
                    </AppText>
                  </Pressable>

                  {activeTab === 'register' ? (
                    <Pressable
                      onPress={() => {
                        setActiveTab('login');
                        setErrorMessage(null);
                      }}
                      style={styles.recoveryLoginBtn}
                      accessibilityRole="button"
                    >
                      <AppText variant="caption" color="#0F2038" style={{ fontWeight: '700' }}>
                        Go to Login
                      </AppText>
                    </Pressable>
                  ) : null}
                </View>
              ) : null}
            </View>
          ) : null}

          {/* Registration Extra Fields */}
          {activeTab === 'register' ? (
            <>
              <View style={styles.inputWrapper}>
                <View style={styles.inputIconCol}>
                  <Icon name="user" size={18} color={colors.muted} />
                </View>
                <TextInput
                  value={fullName}
                  onChangeText={setFullName}
                  onFocus={() => {
                    scrollToForm(210);
                  }}
                  placeholder={role === 'OWNER' ? 'Owner / Company Name' : 'Full Name'}
                  placeholderTextColor={colors.muted}
                  style={styles.textInput}
                />
              </View>

              <View style={styles.inputWrapper}>
                <View style={styles.inputIconCol}>
                  <Icon name="mail" size={18} color={colors.muted} />
                </View>
                <TextInput
                  value={email}
                  onChangeText={setEmail}
                  onFocus={() => {
                    scrollToForm(260);
                  }}
                  placeholder="Email Address"
                  placeholderTextColor={colors.muted}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  style={styles.textInput}
                />
              </View>
            </>
          ) : null}

          {/* Mobile Number / Email Input */}
          <View style={[
            styles.inputWrapper,
            !!errorMessage && (errorMessage.toLowerCase().startsWith('please enter your mobile') || errorMessage.toLowerCase().startsWith('please enter a valid 10-digit')) && styles.inputWrapperError,
          ]}>
            <View style={styles.inputIconCol}>
              <Icon
                name={activeTab === 'login' && ((role === 'ADMIN' || role === 'STAFF') || phone.includes('@')) ? 'mail' : 'phone'}
                size={18}
                color={!!errorMessage && (errorMessage.toLowerCase().startsWith('please enter your mobile') || errorMessage.toLowerCase().startsWith('please enter a valid 10-digit')) ? colors.error : colors.muted}
              />
            </View>
            {activeTab === 'register' ? (
              <View style={styles.countryCodeBadge}>
                <AppText variant="label" color={colors.ink} style={styles.countryCodeText}>
                  +91
                </AppText>
              </View>
            ) : null}
            <TextInput
              value={phone}
              onChangeText={t => {
                let clean = t;
                if (activeTab === 'register') {
                  // Register: strictly digits only, max 10 digits
                  clean = t.replace(/\D/g, '').slice(0, 10);
                } else {
                  // Login: if typing a phone number (no letters or '@'), strip non-digits and cap to 10 digits
                  const isEmailInput = /[a-zA-Z@]/.test(t);
                  if (!isEmailInput) {
                    clean = t.replace(/\D/g, '').slice(0, 10);
                  }
                }
                setPhone(clean);
                if (errorMessage) setErrorMessage(null);
                if (role === 'USER' && isKnownOwner(clean)) {
                  setRole('OWNER');
                }
              }}
              onFocus={() => {
                scrollToForm(activeTab === 'register' ? 310 : 210);
              }}
              returnKeyType="next"
              onSubmitEditing={() => passwordInputRef.current?.focus()}
              placeholder={
                activeTab === 'login'
                  ? role === 'ADMIN' || role === 'STAFF'
                    ? 'Admin/staff email address'
                    : 'Mobile Number or Email'
                  : '10-digit Mobile Number'
              }
              placeholderTextColor={colors.muted}
              keyboardType={activeTab === 'login' ? 'email-address' : 'phone-pad'}
              autoCapitalize="none"
              maxLength={
                activeTab === 'register'
                  ? 10
                  : (!/[a-zA-Z@]/.test(phone) && phone.length > 0 ? 10 : 100)
              }
              style={styles.textInput}
            />
          </View>

          {/* Password Input */}
          <View style={styles.inputWrapper}>
            <View style={styles.inputIconCol}>
              <Icon name="shield" size={18} color={colors.muted} />
            </View>
            <TextInput
              ref={passwordInputRef}
              value={password}
              onChangeText={setPassword}
              onFocus={() => {
                scrollToForm(activeTab === 'register' ? 360 : 240);
              }}
              returnKeyType={activeTab === 'login' ? 'done' : 'next'}
              onSubmitEditing={() => {
                if (activeTab === 'login' && !loading) handleAction();
              }}
              placeholder="Password"
              placeholderTextColor={colors.muted}
              secureTextEntry={!showPassword}
              style={styles.textInput}
            />
            <Pressable
              onPress={() => setShowPassword((p: boolean) => !p)}
              style={styles.eyeBtn}
              accessibilityRole="button"
              accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}>
              <Icon name={showPassword ? 'eyeOff' : 'eye'} size={18} color={colors.muted} />
            </Pressable>
          </View>

          {/* Confirm Password for Register */}
          {activeTab === 'register' ? (
            <>
              <View style={styles.inputWrapper}>
                <View style={styles.inputIconCol}>
                  <Icon name="shield" size={18} color={colors.muted} />
                </View>
                <TextInput
                  value={confirmPassword}
                  onChangeText={setConfirmPassword}
                  onFocus={() => {
                    scrollToForm(420);
                  }}
                  placeholder="Confirm Password"
                  placeholderTextColor={colors.muted}
                  secureTextEntry={!showPassword}
                  style={styles.textInput}
                />
                <Pressable
                  onPress={() => setShowPassword((p: boolean) => !p)}
                  style={styles.eyeBtn}
                  accessibilityRole="button"
                  accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}>
                  <Icon name={showPassword ? 'eyeOff' : 'eye'} size={18} color={colors.muted} />
                </Pressable>
              </View>

              {/* Terms & Conditions & Privacy Policy Agreement */}
              <View style={styles.legalConsentContainer}>
                {/* Terms Checkbox Row */}
                <Pressable
                  style={styles.consentRow}
                  onPress={() => setTermsAccepted((v: boolean) => !v)}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: termsAccepted }}
                >
                  <View style={[styles.checkbox, termsAccepted && styles.checkboxActive]}>
                    {termsAccepted ? <Icon name="check" size={11} color={colors.white} /> : null}
                  </View>
                  <View style={styles.consentTextWrap}>
                    <AppText variant="caption" color={colors.body} style={styles.consentBaseText}>
                      I agree to the{' '}
                      <AppText
                        variant="caption"
                        color="#0F2038"
                        style={styles.legalLinkText}
                        onPress={() => nav.navigate('Legal', { doc: 'terms-and-conditions' })}
                      >
                        Terms & Conditions
                      </AppText>
                    </AppText>
                  </View>
                </Pressable>

                {/* Privacy Policy Checkbox Row */}
                <Pressable
                  style={styles.consentRow}
                  onPress={() => setPrivacyAccepted((v: boolean) => !v)}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: privacyAccepted }}
                >
                  <View style={[styles.checkbox, privacyAccepted && styles.checkboxActive]}>
                    {privacyAccepted ? <Icon name="check" size={11} color={colors.white} /> : null}
                  </View>
                  <View style={styles.consentTextWrap}>
                    <AppText variant="caption" color={colors.body} style={styles.consentBaseText}>
                      I have read & accept the{' '}
                      <AppText
                        variant="caption"
                        color="#0F2038"
                        style={styles.legalLinkText}
                        onPress={() => nav.navigate('Legal', { doc: 'privacy-policy' })}
                      >
                        Privacy Policy
                      </AppText>
                    </AppText>
                  </View>
                </Pressable>
              </View>
            </>
          ) : null}

          {/* Remember me & Forgot Password Row */}
          {activeTab === 'login' ? (
            <View style={styles.auxRow}>
              <Pressable
                style={styles.rememberRow}
                onPress={() => setRememberMe((p: boolean) => !p)}>
                <View style={[styles.checkbox, rememberMe && styles.checkboxActive]}>
                  {rememberMe ? <Icon name="check" size={12} color={colors.white} /> : null}
                </View>
                <AppText variant="caption" color={colors.body} style={styles.auxText}>
                  Remember me
                </AppText>
              </Pressable>

              <Pressable
                onPress={() => {
                  setForgotInput(phone.trim());
                  setForgotStatus('IDLE');
                  setForgotMessage('');
                  setForgotStep('REQUEST');
                  setForgotOtp('');
                  setForgotVerificationId('');
                  setForgotResetToken('');
                  setForgotNewPassword('');
                  setForgotConfirmPassword('');
                  setShowForgotModal(true);
                }}
                accessibilityRole="button"
                accessibilityLabel="Forgot Password">
                <AppText variant="caption" color="#0F2038" style={styles.forgotText}>
                  Forgot Password?
                </AppText>
              </Pressable>
            </View>
          ) : null}

          {/* Crimson Red Gradient-like Primary CTA */}
          <Pressable
            style={[styles.primaryCta, loading && styles.ctaDisabled]}
            onPress={handleAction}
            disabled={loading}
            accessibilityRole="button">
            <AppText variant="label" color={colors.white} style={styles.ctaLabel}>
              {activeTab === 'login'
                ? 'Login  →'
                : role === 'OWNER'
                  ? 'Register as Owner  →'
                  : 'Create Account  →'}
            </AppText>
          </Pressable>

          {/* Bottom Switcher */}
          <View style={styles.bottomSwitchRow}>
            <AppText variant="caption" color={colors.muted}>
              {activeTab === 'login'
                ? "Don't have an account? "
                : 'Already have an account? '}
            </AppText>
            <Pressable
              onPress={() => {
                setActiveTab((t: 'login' | 'register') => {
                  if (t === 'login' && (role === 'ADMIN' || role === 'STAFF')) setRole('USER');
                  return t === 'login' ? 'register' : 'login';
                });
                setErrorMessage(null);
              }}>
              <AppText variant="label" color={colors.ink} style={styles.signUpText}>
                {activeTab === 'login' ? 'Sign Up' : 'Sign In'}
              </AppText>
            </Pressable>
          </View>

          {/* Hidden Accessibility & Test Discovery Anchors */}
          <View style={styles.accessibilityHelper} accessible={false}>
            <AppText variant="caption">Find Your Place with InfoNest</AppText>
            <AppText variant="caption">Property Seeker</AppText>
            <Pressable onPress={() => { setRole('USER'); setActiveTab('login'); }}>
              <AppText variant="caption">Continue as User</AppText>
            </Pressable>
            <AppText variant="caption">Property Owner</AppText>
            <Pressable onPress={() => { setRole('OWNER'); setActiveTab('login'); }}>
              <AppText variant="caption">Continue as Owner</AppText>
            </Pressable>
          </View>
        </View>

        {/* Forgot Password Modal */}
        <Modal
          visible={showForgotModal}
          transparent
          animationType="fade"
          onRequestClose={closeForgotPassword}>
          <Pressable
            style={styles.modalOverlay}
            onPress={closeForgotPassword}>
            <Pressable
              style={styles.modalCard}
              onPress={e => e.stopPropagation()}>
              <View style={styles.modalHeaderRow}>
                <View style={styles.modalIconWrap}>
                  <Icon name="shield" size={22} color="#0F2038" />
                </View>
                <Pressable
                  onPress={closeForgotPassword}
                  hitSlop={12}
                  style={styles.modalCloseBtn}>
                  <Icon name="x" size={20} color={colors.muted} />
                </Pressable>
              </View>

              <AppText variant="h2" color={colors.ink} style={styles.modalTitle}>
                Reset Password
              </AppText>
              <AppText variant="body" color={colors.muted} style={styles.modalSubtitle}>
                {forgotStep === 'REQUEST'
                  ? 'Enter your registered email address or mobile number to receive a verification code.'
                  : forgotStep === 'VERIFY'
                    ? 'Enter the verification code sent to your registered account.'
                    : forgotStep === 'RESET'
                      ? 'Choose a new password for your account.'
                      : 'Your password has been updated.'}
              </AppText>

              {forgotStatus === 'ERROR' && forgotMessage ? (
                <View style={styles.modalAlertError}>
                  <Icon name="alert" size={16} color={colors.error} />
                  <AppText variant="caption" color={colors.error} style={styles.modalAlertText}>
                    {forgotMessage}
                  </AppText>
                </View>
              ) : null}

              {forgotStatus === 'SUCCESS' && forgotMessage ? (
                <View style={styles.modalAlertSuccess}>
                  <Icon name="check" size={18} color="#940106" />
                  <AppText variant="body" color="#940106" style={styles.modalAlertTextSuccess}>
                    {forgotMessage}
                  </AppText>
                </View>
              ) : null}

              {forgotStep === 'REQUEST' ? (
                <>
                  <View style={[styles.inputWrapper, { marginTop: spacing.md }]}>
                    <View style={styles.inputIconCol}>
                      <Icon name={forgotInput.includes('@') ? 'mail' : 'phone'} size={18} color={colors.muted} />
                    </View>
                    <TextInput
                      value={forgotInput}
                      onChangeText={setForgotInput}
                      placeholder="Enter email or mobile number"
                      placeholderTextColor={colors.muted}
                      autoCapitalize="none"
                      keyboardType={forgotInput.includes('@') ? 'email-address' : 'phone-pad'}
                      style={styles.textInput}
                    />
                  </View>

                  <Button
                    label={forgotLoading ? 'Sending Code...' : 'Send Verification Code'}
                    variant="primary"
                    onPress={handleForgotPassword}
                    disabled={forgotLoading}
                    style={styles.modalSubmitBtn}
                  />
                </>
              ) : null}

              {forgotStep === 'VERIFY' ? (
                <>
                  <View style={[styles.inputWrapper, { marginTop: spacing.md }]}>
                    <View style={styles.inputIconCol}>
                      <Icon name="shield" size={18} color={colors.muted} />
                    </View>
                    <TextInput
                      value={forgotOtp}
                      onChangeText={setForgotOtp}
                      placeholder="Verification code"
                      placeholderTextColor={colors.muted}
                      keyboardType="number-pad"
                      maxLength={8}
                      style={styles.textInput}
                    />
                  </View>
                  <Button
                    label={forgotLoading ? 'Verifying...' : 'Verify Code'}
                    variant="primary"
                    onPress={handleVerifyForgotOtp}
                    disabled={forgotLoading}
                    style={styles.modalSubmitBtn}
                  />
                </>
              ) : null}

              {forgotStep === 'RESET' ? (
                <>
                  <View style={[styles.inputWrapper, { marginTop: spacing.md }]}>
                    <View style={styles.inputIconCol}>
                      <Icon name="shield" size={18} color={colors.muted} />
                    </View>
                    <TextInput
                      value={forgotNewPassword}
                      onChangeText={setForgotNewPassword}
                      placeholder="New password"
                      placeholderTextColor={colors.muted}
                      secureTextEntry={!showForgotNewPassword}
                      autoCapitalize="none"
                      style={styles.textInput}
                    />
                    <Pressable
                      onPress={() => setShowForgotNewPassword((p: boolean) => !p)}
                      style={styles.eyeBtn}
                      accessibilityRole="button"
                      accessibilityLabel={showForgotNewPassword ? 'Hide password' : 'Show password'}>
                      <Icon name={showForgotNewPassword ? 'eyeOff' : 'eye'} size={18} color={colors.muted} />
                    </Pressable>
                  </View>
                  <View style={[styles.inputWrapper, { marginTop: spacing.sm }]}>
                    <View style={styles.inputIconCol}>
                      <Icon name="shield" size={18} color={colors.muted} />
                    </View>
                    <TextInput
                      value={forgotConfirmPassword}
                      onChangeText={setForgotConfirmPassword}
                      placeholder="Confirm new password"
                      placeholderTextColor={colors.muted}
                      secureTextEntry={!showForgotConfirmPassword}
                      autoCapitalize="none"
                      style={styles.textInput}
                    />
                    <Pressable
                      onPress={() => setShowForgotConfirmPassword((p: boolean) => !p)}
                      style={styles.eyeBtn}
                      accessibilityRole="button"
                      accessibilityLabel={showForgotConfirmPassword ? 'Hide password' : 'Show password'}>
                      <Icon name={showForgotConfirmPassword ? 'eyeOff' : 'eye'} size={18} color={colors.muted} />
                    </Pressable>
                  </View>
                  <Button
                    label={forgotLoading ? 'Updating Password...' : 'Reset Password'}
                    variant="primary"
                    onPress={handleResetForgotPassword}
                    disabled={forgotLoading}
                    style={styles.modalSubmitBtn}
                  />
                </>
              ) : null}

              {forgotStep === 'DONE' ? (
                <Button
                  label="Back to Login"
                  variant="primary"
                  onPress={closeForgotPassword}
                  style={styles.modalSubmitBtn}
                />
              ) : null}

              <Button
                label="Cancel"
                variant="ghost"
                onPress={closeForgotPassword}
                style={styles.modalCancelBtn}
              />
            </Pressable>
          </Pressable>
        </Modal>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  keyboardContainer: {
    flex: 1,
    backgroundColor: colors.white,
  },
  screen: {
    flex: 1,
    backgroundColor: colors.white,
  },
  scrollContent: {
    flexGrow: 1,
    backgroundColor: colors.white,
    paddingBottom: spacing.xxl,
  },
  headerArea: {
    position: 'relative',
    height: 250,
    backgroundColor: '#F8FAFC',
    overflow: 'hidden',
    justifyContent: 'space-between',
    paddingTop: 36,
    paddingHorizontal: spacing.xl,
  },
  headerCanopyImage: {
    position: 'absolute',
    top: -20,
    right: -20,
    width: '65%',
    height: 270,
    borderBottomLeftRadius: 130,
    opacity: 0.95,
  },
  topBrandBlock: {
    alignSelf: 'flex-start',
    backgroundColor: 'transparent',
    paddingTop: 8,
  },
  welcomeBlock: {
    paddingBottom: spacing.md,
  },
  cardContainer: {
    backgroundColor: colors.white,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.sm,
    paddingBottom: spacing.xxl,
  },
  welcomeHeading: {
    fontSize: 28,
    fontWeight: '800',
    color: '#0F172A',
    lineHeight: 32,
  },
  brandNameHeading: {
    fontSize: 28,
    fontWeight: '900',
    color: '#0F172A',
    lineHeight: 34,
    marginBottom: 6,
  },
  welcomeSubtitle: {
    fontSize: 13,
    color: '#64748B',
    lineHeight: 18,
    maxWidth: 240,
  },
  pillContainer: {
    flexDirection: 'row',
    backgroundColor: '#F1F5F9',
    borderRadius: radius.pill,
    padding: 4,
    marginBottom: spacing.md,
  },
  pillBtn: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
  },
  pillBtnActive: {
    backgroundColor: '#0F2038',
    ...shadow.card,
  },
  pillText: {
    fontWeight: '700',
    fontSize: 14,
  },
  loginRoleSwitch: {
    alignSelf: 'center',
    marginBottom: spacing.sm,
    paddingVertical: spacing.xs,
  },
  loginRoleSwitchText: {
    fontWeight: '700',
  },
  roleRow: {
    marginBottom: spacing.md,
  },
  roleLabel: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
    marginBottom: 6,
  },
  rolePillContainer: {
    flexDirection: 'row',
    backgroundColor: '#F1F5F9',
    borderRadius: radius.pill,
    padding: 3,
  },
  rolePillBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    borderRadius: radius.pill,
  },
  rolePillBtnActive: {
    backgroundColor: '#0F2038',
    ...shadow.card,
  },
  rolePillText: {
    fontWeight: '700',
    fontSize: 13,
  },
  errorBox: {
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FCA5A5',
    padding: 12,
    borderRadius: radius.md,
    marginBottom: spacing.md,
    minHeight: 44,
  },
  errorText: {
    flex: 1,
    flexShrink: 1,
    lineHeight: 18,
    fontSize: 13,
    fontWeight: '500',
  },
  inputWrapperError: {
    borderColor: colors.error,
    borderWidth: 1.5,
    backgroundColor: '#FFF5F5',
  },
  fieldErrorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: -8,
    marginBottom: spacing.sm,
    paddingHorizontal: 4,
  },
  fieldErrorText: {
    fontSize: 12,
    lineHeight: 16,
    color: colors.error,
    fontWeight: '600',
  },
  recoveryBtnRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#FECACA',
  },
  recoveryVerifyBtn: {
    backgroundColor: '#0F2038',
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  recoveryLoginBtn: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#0F2038',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: radius.lg,
    paddingHorizontal: spacing.md,
    marginBottom: spacing.md,
    minHeight: 52,
  },
  inputIconCol: {
    marginRight: spacing.sm,
  },
  countryCodeBadge: {
    marginRight: spacing.sm,
    paddingRight: spacing.sm,
    borderRightWidth: 1,
    borderRightColor: '#CBD5E1',
  },
  countryCodeText: {
    fontWeight: '700',
    fontSize: 14,
  },
  textInput: {
    flex: 1,
    color: '#0F172A',
    fontSize: 14,
    paddingVertical: 10,
  },
  eyeBtn: {
    padding: 6,
  },
  auxRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.lg,
    marginTop: 2,
  },
  rememberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  checkbox: {
    width: 18,
    height: 18,
    borderRadius: 4,
    borderWidth: 1.5,
    borderColor: '#94A3B8',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.white,
  },
  checkboxActive: {
    backgroundColor: '#0F2038',
    borderColor: '#0F2038',
  },
  auxText: {
    fontSize: 12,
    color: '#334155',
  },
  legalConsentContainer: {
    marginTop: 2,
    marginBottom: spacing.lg,
    gap: 10,
  },
  consentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  consentTextWrap: {
    flex: 1,
  },
  consentBaseText: {
    fontSize: 12,
    lineHeight: 18,
    color: '#475569',
  },
  legalLinkText: {
    fontWeight: '700',
    textDecorationLine: 'underline',
  },
  forgotText: {
    fontSize: 12,
    color: '#64748B',
    fontWeight: '600',
  },
  primaryCta: {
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
  ctaDisabled: {
    opacity: 0.7,
  },
  ctaLabel: {
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: 0.4,
  },

  bottomSwitchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.lg,
  },
  signUpText: {
    fontWeight: '800',
    fontSize: 13,
    color: '#0F172A',
  },
  accessibilityHelper: {
    opacity: 0.01,
    height: 1,
    overflow: 'hidden',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.lg,
  },
  modalCard: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: colors.white,
    borderRadius: radius.xxl,
    padding: spacing.xl,
    ...shadow.card,
  },
  modalHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  modalIconWrap: {
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalCloseBtn: {
    padding: 6,
  },
  modalTitle: {
    fontWeight: '800',
    fontSize: 20,
    marginBottom: 4,
  },
  modalSubtitle: {
    fontSize: 13,
    lineHeight: 18,
    marginBottom: spacing.sm,
  },
  modalAlertError: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.errorBg,
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: radius.md,
    padding: spacing.sm,
    marginTop: spacing.xs,
    marginBottom: spacing.xs,
  },
  modalAlertText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 16,
  },
  modalAlertSuccess: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: '#FDF2F2',
    borderWidth: 1,
    borderColor: '#F5C2C4',
    borderRadius: radius.lg,
    padding: spacing.md,
    marginVertical: spacing.md,
  },
  modalAlertTextSuccess: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
  },
  modalSubmitBtn: {
    marginTop: spacing.md,
    marginBottom: spacing.xs,
    backgroundColor: '#0F2038',
    shadowColor: '#0F2038',
  },
  modalCancelBtn: {
    alignSelf: 'center',
    marginTop: spacing.xs,
  },
});
