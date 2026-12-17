import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  Alert,
  Image,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { WebView } from 'react-native-webview';
import ReactNativeBlobUtil from 'react-native-blob-util';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { errorCodes, isErrorWithCode, pick, types } from '@react-native-documents/picker';
import { useFocusEffect, useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import {
  AppText,
  Button,
  Card,
  Icon,
  Screen,
  TextField,
} from '../components';
import {
  refreshCustomerProfile,
  resendEmailOtp,
  sendEmailOtp,
  sessionStore,
  verifyEmailOtp,
} from '../api/auth';
import { toApiError } from '../api/errors';
import { getAllRentalListings } from '../api/rent';
import {
  getMyFeedbackRequests,
  getMyPropertyVisits,
  type FeedbackRequestItem,
  type PropertyVisitBooking,
} from '../api/propertyVisits';
import {
  downloadTenantKycDocument,
  resubmitTenantKycDocument,
  getMyTenantApplications,
  getTenantApplication,
  getTenantKycRequests,
  getTenantKycDocuments,
  getTenantKycSummary,
  getTenantOnboarding,
  submitTenantApplication,
  uploadTenantKycDocument,
  withdrawTenantApplication,
  normalizeKycDocumentType,
  type TenantApplicationPayload,
  type TenantKycDocumentType,
  type TenantKycFile,
} from '../api/tenantKyc';
import {
  acceptTenantInvitation,
  acceptTenantInvitationByToken,
  getMyTenantInvitations,
  validateTenantInvitationToken,
  type TenantApplicationInvitation,
} from '../api/tenantInvitations';
import {
  acknowledgeTenantAgreement,
  downloadTenantAgreementDocument,
  downloadTenantAgreementUpload,
  editTenantAgreementSubmission,
  getTenantAgreementStatus,
  getTenantAgreements,
  submitTenantAgreement,
  uploadTenantAgreement,
} from '../api/tenantAgreements';
import {
  getMaintenanceRequests,
  getRenewalRequests,
  getVacateNotices,
  submitMaintenanceRequest,
  submitRenewalRequest,
  submitVacateNotice,
  type MaintenanceCategory,
  type MaintenanceRequestRecord,
  type RenewalRequestRecord,
  type VacateNoticeRecord,
  type VacateReason,
} from '../api/tenancyOperations';
import { colors, radius, shadow, spacing } from '../theme';
import {
  getTenantRentPayments,
  getTenantOnboardingRentPayments,
  acknowledgeTenantKeyHandover,
  getTenantOnboardingTimeline,
  getTenantKeyHandovers,
  getTenantPaymentsSummary,
  createTenantRazorpayOrder,
  verifyTenantPayment,
  createTenantRentRazorpayOrder,
  verifyTenantRentPayment,
  getTenantMoveInStage,
  getTenantLeaseDetails,
  getTenantPaymentHistory,
  type TenantOnboardingTimeline,
  type TenantKeyHandover,
  type TenantPayment,
  type TenantPaymentsSummary,
  type RazorpayOrderDetails,
} from '../api/tenantWorkflow';
import { getKycSummaryStatus } from '../utils/tenantKycWorkflow';
import {
  areActiveAgreementsAcknowledged,
  getTenantAgreementStatus as extractTenantAgreementStatus,
} from '../utils/tenantAgreementWorkflow';
import { getTenantSafeDisplayFields } from '../utils/tenantSafeDisplay';
import type { UserProfile } from '../types/auth';
import type { RentProperty } from '../types/api';
import type { RootStackParamList } from '../types/navigation';

type Nav = NativeStackNavigationProp<RootStackParamList>;
type DataRecord = Record<string, unknown>;
type PortalSection =
  | 'APPLICATION'
  | 'KYC'
  | 'AGREEMENTS'
  | 'PROGRESS'
  | 'MAINTENANCE'
  | 'RENEWAL'
  | 'VACATE'
  | 'PAYMENTS'
  | 'SETTINGS';
type PortalView = 'OVERVIEW' | PortalSection;

const PORTAL_SECTIONS: Array<{
  id: PortalSection;
  title: string;
  shortTitle: string;
  icon: 'fileText' | 'inbox' | 'check' | 'calendar' | 'layers' | 'settings' | 'tool' | 'creditCard' | 'key' | 'send' | 'user';
}> = [
  { id: 'APPLICATION', title: 'My Application', shortTitle: 'Application', icon: 'fileText' },
  { id: 'KYC', title: 'Documents / KYC', shortTitle: 'KYC Docs', icon: 'inbox' },
  { id: 'AGREEMENTS', title: 'Agreements', shortTitle: 'Agreements', icon: 'check' },
  { id: 'PAYMENTS', title: 'Payments & Rent', shortTitle: 'Payments', icon: 'creditCard' },
  { id: 'PROGRESS', title: 'Move-In & Keys', shortTitle: 'Move-In', icon: 'key' },
  { id: 'MAINTENANCE', title: 'Maintenance', shortTitle: 'Maintenance', icon: 'tool' },
  { id: 'RENEWAL', title: 'Lease Renewal', shortTitle: 'Renewal', icon: 'calendar' },
  { id: 'VACATE', title: 'Notice to Vacate', shortTitle: 'Vacate', icon: 'send' },
  { id: 'SETTINGS', title: 'Account Settings', shortTitle: 'Account', icon: 'user' },
];

function isRecord(value: unknown): value is DataRecord {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function unwrap(value: unknown): unknown {
  let result = value;
  for (let depth = 0; depth < 2; depth += 1) {
    if (!isRecord(result) || !('data' in result)) break;
    result = result.data;
  }
  return result;
}

function toRecords(value: unknown, keys: string[]): DataRecord[] {
  const result = unwrap(value);
  if (Array.isArray(result)) return result.filter(isRecord);
  if (!isRecord(result)) return [];
  for (const key of keys) {
    if (Array.isArray(result[key])) return (result[key] as unknown[]).filter(isRecord);
  }
  if ('id' in result || 'documentId' in result || 'requestId' in result) return [result];
  return [];
}

function humanizeKey(key: string): string {
  return key
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, char => char.toUpperCase());
}

function formatTimelineTimestamp(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

function getValue(record: DataRecord, keys: string[]): string | undefined {
  const key = keys.find(candidate => {
    const value = record[candidate];
    return typeof value === 'string' || typeof value === 'number';
  });
  return key ? String(record[key]) : undefined;
}

function SectionTitle({
  title,
  subtitle,
  icon,
}: {
  title: string;
  subtitle: string;
  icon: 'layers' | 'fileText' | 'shield' | 'inbox' | 'check' | 'calendar' | 'tool' | 'clock' | 'alert' | 'settings';
}) {
  return (
    <View style={styles.sectionHeading}>
      <View style={styles.sectionIcon}>
        <Icon name={icon} size={19} color={colors.primary} />
      </View>
      <View style={styles.sectionHeadingText}>
        <AppText variant="h3" color={colors.ink}>{title}</AppText>
        <AppText variant="caption" color={colors.muted}>{subtitle}</AppText>
      </View>
    </View>
  );
}

function DataFields({ record }: { record: DataRecord }) {
  const fields = getTenantSafeDisplayFields(record);
  if (fields.length === 0) {
    return null;
  }
  return (
    <View style={styles.fields}>
      {fields.map(([key, label, value], index) => (
        <View key={`${key}-${index}`} style={styles.fieldRow}>
          <AppText variant="caption" color={colors.muted} style={styles.fieldLabel}>{label}</AppText>
          <AppText variant="caption" color={colors.ink} style={styles.fieldValue}>{value}</AppText>
        </View>
      ))}
    </View>
  );
}

function RecordList({
  records,
  emptyTitle,
  onDownload,
  downloadingId,
  onResubmit,
  resubmittingId,
}: {
  records: DataRecord[];
  emptyTitle: string;
  onDownload?: (id: string, record: DataRecord) => void;
  downloadingId?: string | null;
  onResubmit?: (id: string, record: DataRecord) => void;
  resubmittingId?: string | null;
}) {
  if (records.length === 0) {
    return (
      <View style={styles.emptyState}>
        <Icon name="inbox" size={25} color={colors.muted} />
        <AppText variant="label" color={colors.ink} align="center" style={styles.emptyTitle}>{emptyTitle}</AppText>
      </View>
    );
  }

  return (
    <View style={styles.recordList}>
      {records.map((record, index) => {
        const id = getValue(record, ['id', 'documentId', 'requestId']);
        const docType = getValue(record, ['documentType', 'documentName', 'type', 'name']) ?? 'KYC document';
        const rawDocStatus = String(getValue(record, ['status', 'verificationStatus', 'documentStatus']) || '').toUpperCase();
        const reviewReason = getValue(record, ['reviewReason', 'reviewRemarks', 'remarks', 'reason']);
        const isAccepted = rawDocStatus === 'ACCEPTED' || rawDocStatus === 'VERIFIED';
        const isRejected = rawDocStatus === 'REJECTED';
        const isCorrection =
          rawDocStatus === 'CORRECTION_REQUIRED' ||
          rawDocStatus === 'RESUBMISSION_REQUIRED';

        return (
          <View key={`${id ?? docType}-${index}`} style={styles.recordCard}>
            <View style={styles.recordTitleRow}>
              <View style={styles.recordTitleLeft}>
                <View style={styles.recordDocIcon}>
                  <Icon name="fileText" size={17} color={colors.primary} />
                </View>
                <AppText variant="label" color={colors.ink} style={styles.recordTitle}>
                  {humanizeKey(docType)}
                </AppText>
              </View>
              {rawDocStatus ? (
                <View style={[
                  styles.statusBadge,
                  isAccepted ? { backgroundColor: '#FDF2F2', borderColor: '#F5C2C4', borderWidth: 1 } :
                    isRejected ? { backgroundColor: '#FEE2E2', borderColor: '#FECACA', borderWidth: 1 } :
                      { backgroundColor: '#FEF3C7', borderColor: '#FDE68A', borderWidth: 1 }
                ]}>
                  <AppText variant="caption" style={[
                    styles.statusText,
                    { color: isAccepted ? '#940106' : isRejected ? '#B91C1C' : '#B45309' }
                  ]}>
                    {humanizeKey(rawDocStatus)}
                  </AppText>
                </View>
              ) : null}
            </View>
            {reviewReason ? (
              <View style={[styles.noticeBox, { backgroundColor: isAccepted ? '#FDF2F2' : '#FFF7ED', borderColor: isAccepted ? '#F5C2C4' : '#FED7AA', marginBottom: spacing.xs }]}>
                <Icon name={isAccepted ? 'check' : 'alert'} size={14} color={isAccepted ? '#940106' : '#EA580C'} />
                <AppText variant="caption" color={isAccepted ? '#940106' : '#9A3412'} style={{ flex: 1, fontWeight: '600' }}>
                  {reviewReason}
                </AppText>
              </View>
            ) : null}
            <DataFields record={record} />
            {id && onDownload ? (
              <Button
                label="Download document"
                variant="outline"
                onPress={() => onDownload(id, record)}
                loading={downloadingId === id}
                disabled={!!downloadingId && downloadingId !== id}
                style={styles.recordButton}
              />
            ) : null}
            {id && isCorrection && onResubmit ? (
              <Button
                label="Resubmit corrected document"
                onPress={() => onResubmit(id, record)}
                loading={resubmittingId === id}
                disabled={!!resubmittingId && resubmittingId !== id}
                style={styles.recordButton}
              />
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

function safeDecodeToken(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

function buildRazorpayCheckoutHtml(
  order: RazorpayOrderDetails,
  description: string,
  customer?: UserProfile | null,
): string {
  const safeJson = (val: unknown) =>
    JSON.stringify(val ?? '').replace(/</g, '\\u003c');
  return `<!DOCTYPE html>
<html>
<head>
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <style>
    body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, sans-serif; background: #F8FAFC; display: flex; align-items: center; justify-content: center; height: 100vh; color: #0F172A; }
    .box { text-align: center; padding: 24px; }
  </style>
  <script src="https://checkout.razorpay.com/v1/checkout.js"></script>
</head>
<body>
  <div class="box">
    <p style="font-weight:700;margin-bottom:8px;">Opening Razorpay Checkout...</p>
    <p style="color:#64748B;font-size:14px;">Please wait while secure payment initializes.</p>
  </div>
  <script>
    (function() {
      var options = {
        key: ${safeJson(order.keyId)},
        amount: ${Math.round(Number(order.amount || 0))},
        currency: ${safeJson(order.currency || 'INR')},
        name: "Santhosh Infinity Infra",
        description: ${safeJson(description)},
        order_id: ${safeJson(order.orderId)},
        prefill: {
          name: ${safeJson(customer?.name || '')},
          email: ${safeJson(customer?.email || '')},
          contact: ${safeJson(customer?.phone || '')}
        },
        theme: { color: "#800020" },
        handler: function(response) {
          window.ReactNativeWebView.postMessage(JSON.stringify({
            type: "SUCCESS",
            razorpayOrderId: response.razorpay_order_id,
            razorpayPaymentId: response.razorpay_payment_id,
            razorpaySignature: response.razorpay_signature
          }));
        },
        modal: {
          ondismiss: function() {
            window.ReactNativeWebView.postMessage(JSON.stringify({ type: "DISMISSED" }));
          }
        }
      };
      try {
        var rzp = new Razorpay(options);
        rzp.on("payment.failed", function(resp) {
          window.ReactNativeWebView.postMessage(JSON.stringify({
            type: "FAILED",
            message: (resp && resp.error && resp.error.description) || "Payment failed."
          }));
        });
        rzp.open();
      } catch (e) {
        window.ReactNativeWebView.postMessage(JSON.stringify({
          type: "FAILED",
          message: (e && e.message) || "Unable to open Razorpay checkout."
        }));
      }
    })();
  </script>
</body>
</html>`;
}

export function MyTenancyScreen() {
  const insets = useSafeAreaInsets();
  const nav = useNavigation<Nav>();
  const route = useRoute<RouteProp<RootStackParamList, 'MyTenancy'>>();
  const [user, setUser] = useState<UserProfile | null>(() => sessionStore.getUser());
  const [activeSection, setActiveSection] = useState<PortalView>('OVERVIEW');
  const [applications, setApplications] = useState<DataRecord[]>([]);
  const [availableProperties, setAvailableProperties] = useState<RentProperty[]>([]);
  const [propertyVisits, setPropertyVisits] = useState<PropertyVisitBooking[]>([]);
  const [feedbackRequests, setFeedbackRequests] = useState<FeedbackRequestItem[]>([]);
  const [propertySearchOpen, setPropertySearchOpen] = useState(false);
  const [propertySearchLoading, setPropertySearchLoading] = useState(false);
  const [propertySearchLoaded, setPropertySearchLoaded] = useState(false);
  const [activeApplicationId, setActiveApplicationId] = useState<string | null>(null);
  const activeApplicationIdRef = useRef<string | null>(null);
  const selectSeqRef = useRef(0);
  const [application, setApplication] = useState<unknown>(null);
  const [onboarding, setOnboarding] = useState<unknown>(null);
  const [documents, setDocuments] = useState<unknown>(null);
  const [kycSummary, setKycSummary] = useState<unknown>(null);
  const [kycRequests, setKycRequests] = useState<DataRecord[]>([]);
  const [agreements, setAgreements] = useState<unknown>(null);
  const [agreementStatuses, setAgreementStatuses] = useState<Record<string, unknown>>({});
  const [agreementFiles, setAgreementFiles] = useState<Record<string, TenantKycFile>>({});
  const [agreementLoading, setAgreementLoading] = useState(false);
  const [agreementActionId, setAgreementActionId] = useState<string | null>(null);
  const [tenantPayments, setTenantPayments] = useState<TenantPayment[]>([]);
  const [paymentsSummary, setPaymentsSummary] = useState<TenantPaymentsSummary | null>(null);
  const [rentPayments, setRentPayments] = useState<DataRecord[]>([]);
  const [paymentsLoading, setPaymentsLoading] = useState(false);
  const [paymentError, setPaymentError] = useState('');
  const [paymentActionId, setPaymentActionId] = useState<string | null>(null);
  const [razorpayCheckout, setRazorpayCheckout] = useState<{
    mode: 'entry' | 'rent';
    targetId: string;
    order: RazorpayOrderDetails;
    description: string;
  } | null>(null);
  const [pendingVerification, setPendingVerification] = useState<{
    mode: 'entry' | 'rent';
    targetId: string;
    appId?: string | number;
    description: string;
    payload: {
      razorpayOrderId: string;
      razorpayPaymentId: string;
      razorpaySignature: string;
    };
    errorMessage: string;
  } | null>(null);
  const pendingVerificationPath = `${ReactNativeBlobUtil.fs.dirs.DocumentDir}/pending_razorpay_verify.json`;

  const persistPendingVerification = useCallback(
    async (
      next: {
        mode: 'entry' | 'rent';
        targetId: string;
        appId?: string | number;
        description: string;
        payload: {
          razorpayOrderId: string;
          razorpayPaymentId: string;
          razorpaySignature: string;
        };
        errorMessage: string;
      } | null,
    ) => {
      setPendingVerification(next);
      try {
        if (next) {
          await ReactNativeBlobUtil.fs.writeFile(pendingVerificationPath, JSON.stringify(next), 'utf8');
        } else {
          const exists = await ReactNativeBlobUtil.fs.exists(pendingVerificationPath);
          if (exists) {
            await ReactNativeBlobUtil.fs.unlink(pendingVerificationPath);
          }
        }
      } catch {
        // Ignore storage write errors
      }
    },
    [pendingVerificationPath],
  );

  useEffect(() => {
    let active = true;
    ReactNativeBlobUtil.fs
      .exists(pendingVerificationPath)
      .then(async exists => {
        if (!exists || !active) return;
        const raw = await ReactNativeBlobUtil.fs.readFile(pendingVerificationPath, 'utf8');
        const parsed = JSON.parse(raw);
        if (active && parsed && parsed.targetId && parsed.payload?.razorpayPaymentId) {
          setPendingVerification(parsed);
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [pendingVerificationPath]);

  const [leaseDetails, setLeaseDetails] = useState<Record<string, unknown> | null>(null);
  const [paymentHistory, setPaymentHistory] = useState<Record<string, unknown>[] | null>(null);
  const [moveInStage, setMoveInStage] = useState<Record<string, unknown> | null>(null);
  const [moveInStageLoading, setMoveInStageLoading] = useState(false);
  const [moveInStageError, setMoveInStageError] = useState('');
  const [timeline, setTimeline] = useState<TenantOnboardingTimeline | null>(null);
  const [timelineLoading, setTimelineLoading] = useState(false);
  const [timelineError, setTimelineError] = useState('');
  const [keyHandovers, setKeyHandovers] = useState<TenantKeyHandover[]>([]);
  const [keyHandoverError, setKeyHandoverError] = useState('');
  const [keyHandoverLoading, setKeyHandoverLoading] = useState(false);
  const [acknowledgingHandoverId, setAcknowledgingHandoverId] = useState<string | null>(null);
  const paymentIdempotencyKeys = useRef<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [documentType, setDocumentType] = useState<TenantKycDocumentType | ''>('');
  const [selectedFile, setSelectedFile] = useState<{ uri: string; name: string; type: string; size: number | null } | null>(null);
  const [uploading, setUploading] = useState(false);
  const [downloadingDocumentId, setDownloadingDocumentId] = useState<string | null>(null);
  const [resubmittingDocId, setResubmittingDocId] = useState<string | null>(null);
  const [submittingApplication, setSubmittingApplication] = useState(false);
  const [invitations, setInvitations] = useState<TenantApplicationInvitation[]>([]);
  const [selectedInvitation, setSelectedInvitation] = useState<TenantApplicationInvitation | null>(null);
  const [validatedTokenPreview, setValidatedTokenPreview] = useState<{
    token: string;
    invitation?: TenantApplicationInvitation | null;
    raw?: DataRecord | null;
  } | null>(null);
  const [validatedTokenLoading, setValidatedTokenLoading] = useState(false);
  const [validatedTokenError, setValidatedTokenError] = useState('');
  const [showNewApplication, setShowNewApplication] = useState(false);
  const [acceptingInvitationId, setAcceptingInvitationId] = useState<number | null>(null);
  const [pendingInvitationAcceptance, setPendingInvitationAcceptance] = useState<
    { type: 'invitation'; invitation: TenantApplicationInvitation } | { type: 'token'; token: string } | null
  >(null);
  const [emailOtp, setEmailOtp] = useState('');
  const [emailOtpSent, setEmailOtpSent] = useState(false);
  const [emailOtpVerified, setEmailOtpVerified] = useState(false);
  const [emailOtpError, setEmailOtpError] = useState('');
  const [sendingEmailOtp, setSendingEmailOtp] = useState(false);
  const [verifyingEmailOtp, setVerifyingEmailOtp] = useState(false);
  const [invitationError, setInvitationError] = useState('');
  const autoAcceptingInvitationIds = useRef(new Set<string>());
  const [currentAddress, setCurrentAddress] = useState('');
  const [currentLocality, setCurrentLocality] = useState('');
  const [currentCity, setCurrentCity] = useState('');
  const [currentState, setCurrentState] = useState('');
  const [currentPincode, setCurrentPincode] = useState('');
  const [preferredContactMethod, setPreferredContactMethod] = useState('PHONE');
  const [alternateContactNumber, setAlternateContactNumber] = useState('');
  const [preferredFor, setPreferredFor] = useState('FAMILY');
  const [requiredAmenities, setRequiredAmenities] = useState('');
  const [employmentStatus, setEmploymentStatus] = useState('EMPLOYED');
  const [companyOrBusinessName, setCompanyOrBusinessName] = useState('');
  const [occupationOrDesignation, setOccupationOrDesignation] = useState('');
  const [monthlyIncomeRange, setMonthlyIncomeRange] = useState('');
  const [applicationPropertyKey, setApplicationPropertyKey] = useState('');
  const [propertySearch, setPropertySearch] = useState('');
  const [moveInDate, setMoveInDate] = useState('');
  const [expectedDuration, setExpectedDuration] = useState('12 months');
  const [numberOfAdults, setNumberOfAdults] = useState('1');
  const [numberOfChildren, setNumberOfChildren] = useState('0');
  const [customerMessage, setCustomerMessage] = useState('');
  const [privacyConsentAccepted, setPrivacyConsentAccepted] = useState(false);
  const [accuracyDeclarationAccepted, setAccuracyDeclarationAccepted] = useState(false);

  const activeApplicationRecord = isRecord(unwrap(application))
    ? (unwrap(application) as DataRecord)
    : applications.find(record => getValue(record, ['applicationId', 'id']) === activeApplicationId) ?? applications[0];
  const selectedAppOwnOnboardingId = activeApplicationRecord
    ? getValue(activeApplicationRecord, ['onboardingId', 'tenantOnboardingId', 'onboardingCaseId', 'onboardingRecordId'])
    : undefined;
  const matchesProfileApp =
    !activeApplicationId ||
    !user?.applicationId ||
    String(user.applicationId) === String(activeApplicationId);
  const effectiveOnboardingId =
    selectedAppOwnOnboardingId ??
    (matchesProfileApp ? user?.onboardingId : undefined) ??
    activeApplicationId ??
    (matchesProfileApp ? user?.applicationId : undefined) ??
    (!activeApplicationId && applications[0]
      ? getValue(applications[0], ['onboardingId', 'tenantOnboardingId', 'onboardingCaseId', 'onboardingRecordId', 'id'])
      : undefined);

  // Form 9 — Maintenance Request
  const [maintenanceCategory, setMaintenanceCategory] = useState<MaintenanceCategory>('Plumbing');
  const [maintenanceDesc, setMaintenanceDesc] = useState('');
  const [maintenanceVisitDate, setMaintenanceVisitDate] = useState('');
  const [maintenancePhotos, setMaintenancePhotos] = useState<TenantKycFile[]>([]);
  const [maintenanceList, setMaintenanceList] = useState<MaintenanceRequestRecord[]>([]);
  const [operationErrors, setOperationErrors] = useState<Record<string, string>>({});
  const [submittingMaintenance, setSubmittingMaintenance] = useState(false);

  // Form 8 — Renewal Request
  const [renewalEndDate, setRenewalEndDate] = useState('');
  const [renewalReason, setRenewalReason] = useState('');
  const [renewalList, setRenewalList] = useState<RenewalRequestRecord[]>([]);
  const [submittingRenewal, setSubmittingRenewal] = useState(false);

  // Form 10 — Notice to Vacate
  const [vacateDate, setVacateDate] = useState('');
  const [vacateReason, setVacateReason] = useState<VacateReason>('Tenancy ending');
  const [vacateComments, setVacateComments] = useState('');
  const [vacateList, setVacateList] = useState<VacateNoticeRecord[]>([]);
  const [submittingVacate, setSubmittingVacate] = useState(false);

  const handleSubmitMaintenance = async () => {
    const onboardingId = user?.onboardingId ?? effectiveOnboardingId;
    if (!onboardingId) {
      Alert.alert('Active tenancy required', 'Maintenance requests are available after your tenancy is linked to this account.');
      return;
    }
    if (!maintenanceDesc.trim()) {
      Alert.alert('Required', 'Please enter a description of the maintenance issue.');
      return;
    }
    setSubmittingMaintenance(true);
    try {
      const res = await submitMaintenanceRequest({
        onboardingId,
        category: maintenanceCategory,
        description: maintenanceDesc.trim(),
        preferredVisitDate: maintenanceVisitDate.trim() || undefined,
        photos: maintenancePhotos,
      });
      setMaintenanceList(prev => [res, ...prev.filter(i => i.id !== res.id)]);
      setMaintenanceDesc('');
      setMaintenanceVisitDate('');
      setMaintenancePhotos([]);
      setOperationErrors(current => {
        const next = { ...current };
        delete next.maintenance;
        return next;
      });
      Alert.alert('Success', `Maintenance ticket ${res.reference} has been submitted.`);
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Failed to submit maintenance request.');
    } finally {
      setSubmittingMaintenance(false);
    }
  };

  const handlePickMaintenancePhoto = async () => {
    try {
      const [res] = await pick({
        mode: 'open',
        type: [types.images],
      });
      if (res?.uri) {
        setMaintenancePhotos(prev => [
          ...prev,
          {
            uri: res.uri,
            name: res.name || 'maintenance.jpg',
            type: res.type || 'image/jpeg',
            size: res.size ?? null,
          },
        ]);
      }
    } catch (err) {
      if (!isErrorWithCode(err) || err.code !== errorCodes.OPERATION_CANCELED) {
        Alert.alert('File Error', 'Unable to select photo.');
      }
    }
  };

  const handleSubmitRenewal = async () => {
    const onboardingId = user?.onboardingId ?? effectiveOnboardingId;
    if (!onboardingId) {
      Alert.alert('Active tenancy required', 'Renewal requests are available after your tenancy is linked to this account.');
      return;
    }
    if (!renewalEndDate.trim()) {
      Alert.alert('Required', 'Please enter your requested extension date (e.g. YYYY-MM-DD).');
      return;
    }
    setSubmittingRenewal(true);
    try {
      const res = await submitRenewalRequest({
        onboardingId,
        requestedExtensionDate: renewalEndDate.trim(),
        reason: renewalReason.trim() || undefined,
      });
      setRenewalList(prev => [res, ...prev.filter(i => i.id !== res.id)]);
      setRenewalEndDate('');
      setRenewalReason('');
      setOperationErrors(current => {
        const next = { ...current };
        delete next.renewal;
        return next;
      });
      Alert.alert('Success', `Renewal request ${res.reference} has been submitted.`);
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Failed to submit renewal request.');
    } finally {
      setSubmittingRenewal(false);
    }
  };

  const handleSubmitVacate = async () => {
    const onboardingId = user?.onboardingId ?? effectiveOnboardingId;
    if (!onboardingId) {
      Alert.alert('Active tenancy required', 'A vacate notice can only be submitted for a linked tenancy.');
      return;
    }
    if (!vacateDate.trim()) {
      Alert.alert('Required', 'Please enter your intended vacating date (e.g. YYYY-MM-DD).');
      return;
    }
    setSubmittingVacate(true);
    try {
      const res = await submitVacateNotice({
        onboardingId,
        intendedVacatingDate: vacateDate.trim(),
        reason: vacateReason,
        comments: vacateComments.trim() || undefined,
      });
      setVacateList(prev => [res, ...prev.filter(i => i.id !== res.id)]);
      setVacateDate('');
      setVacateComments('');
      setOperationErrors(current => {
        const next = { ...current };
        delete next.vacate;
        return next;
      });
      Alert.alert('Success', `Notice to vacate ${res.reference} has been registered.`);
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Failed to submit notice to vacate.');
    } finally {
      setSubmittingVacate(false);
    }
  };

  useEffect(() => sessionStore.subscribe(session => setUser(session?.user ?? null)), []);

  // Auto-fetch profile on mount if onboardingId is missing so agreements
  // become available without requiring a manual sign-out / sign-in cycle.
  useEffect(() => {
    const currentUser = sessionStore.getUser();
    if (currentUser && !currentUser.onboardingId) {
      refreshCustomerProfile().catch(() => { });
    }
  }, []);

  const loadData = useCallback(async (preferredApplicationId?: string, preferLatestApplication = false) => {
    const customer = sessionStore.getUser();
    if (!customer) return;

    const seq = ++selectSeqRef.current;
    setLoading(true);
    setErrors({});
    const nextErrors: Record<string, string> = {};
    const [applicationsResult, invitationsResult, feedbackResult] = await Promise.allSettled([
      getMyTenantApplications(),
      getMyTenantInvitations(),
      getMyFeedbackRequests(),
    ]);
    if (selectSeqRef.current !== seq) return;

    if (invitationsResult.status === 'fulfilled') {
      setInvitations(invitationsResult.value);
    } else {
      nextErrors.invitations = toApiError(invitationsResult.reason).message;
    }
    if (feedbackResult.status === 'fulfilled') {
      setFeedbackRequests(feedbackResult.value);
    } else {
      nextErrors.feedback = toApiError(feedbackResult.reason).message;
    }

    let applicationRecords: DataRecord[] = [];
    if (applicationsResult.status === 'fulfilled') {
      applicationRecords = toRecords(applicationsResult.value, ['applications', 'items', 'content']).sort((left, right) => {
        const leftDate = Date.parse(String(left.createdAt ?? left.submittedAt ?? ''));
        const rightDate = Date.parse(String(right.createdAt ?? right.submittedAt ?? ''));
        if (Number.isFinite(leftDate) && Number.isFinite(rightDate) && leftDate !== rightDate) {
          return rightDate - leftDate;
        }
        const leftId = Number(getValue(left, ['applicationId', 'id'])) || 0;
        const rightId = Number(getValue(right, ['applicationId', 'id'])) || 0;
        return rightId - leftId;
      });
      setApplications(applicationRecords);
    } else {
      nextErrors.application = toApiError(applicationsResult.reason).message;
    }

    const profileApplicationId = customer.applicationId == null ? '' : String(customer.applicationId);
    const preferredApplication = preferredApplicationId
      ? applicationRecords.find(record => getValue(record, ['applicationId', 'id']) === preferredApplicationId)
      : undefined;
    const matchedApplication = applicationRecords.find(record =>
      getValue(record, ['applicationId', 'id']) === profileApplicationId,
    );
    const selectedApplication = preferredApplication
      ?? (preferLatestApplication ? applicationRecords[0] : matchedApplication ?? applicationRecords[0]);
    const selectedId =
      getValue(selectedApplication ?? {}, ['applicationId', 'id']) ||
      (applicationRecords.length === 0 ? (preferredApplicationId || (preferLatestApplication ? '' : profileApplicationId)) : '') ||
      '';
    activeApplicationIdRef.current = selectedId || null;
    setActiveApplicationId(selectedId || null);

    let resolvedFromSelectedApp: string | undefined;
    if (selectedId) {
      const [applicationResult, documentsResult, kycRequestsResult, kycSummaryResult] = await Promise.allSettled([
        getTenantApplication(selectedId),
        getTenantKycDocuments(selectedId),
        getTenantKycRequests(selectedId),
        getTenantKycSummary(selectedId),
      ]);
      if (selectSeqRef.current !== seq) return;
      if (applicationResult.status === 'fulfilled') {
        setApplication(applicationResult.value);
        const appRec = isRecord(unwrap(applicationResult.value)) ? (unwrap(applicationResult.value) as DataRecord) : undefined;
        resolvedFromSelectedApp = appRec
          ? getValue(appRec, ['onboardingId', 'tenantOnboardingId', 'onboardingCaseId', 'onboardingRecordId'])
          : undefined;
      } else {
        nextErrors.application = toApiError(applicationResult.reason).message;
        if (selectedApplication) setApplication(selectedApplication);
      }
      if (documentsResult.status === 'fulfilled') setDocuments(documentsResult.value);
      else nextErrors.documents = toApiError(documentsResult.reason).message;
      if (kycRequestsResult.status === 'fulfilled') {
        setKycRequests(toRecords(kycRequestsResult.value, ['requests', 'kycRequests', 'items', 'content']));
      } else {
        nextErrors.kycRequests = toApiError(kycRequestsResult.reason).message;
      }
      if (kycSummaryResult.status === 'fulfilled') {
        setKycSummary(kycSummaryResult.value);
      }
    }

    let resolvedOnboardingId: string | undefined = resolvedFromSelectedApp;
    if (!resolvedOnboardingId && selectedApplication) {
      const fromSel = getValue(selectedApplication, ['onboardingId', 'tenantOnboardingId', 'onboardingCaseId', 'onboardingRecordId'])
        ?? (typeof selectedApplication.onboarding === 'object' && selectedApplication.onboarding !== null ? (selectedApplication.onboarding as DataRecord).id as (string | number) : undefined);
      if (fromSel != null) resolvedOnboardingId = String(fromSel);
    }
    if (!resolvedOnboardingId && customer.onboardingId != null && (!profileApplicationId || profileApplicationId === selectedId)) {
      resolvedOnboardingId = String(customer.onboardingId);
    }
    if (!resolvedOnboardingId && selectedId) {
      resolvedOnboardingId = selectedId;
    }

    if (resolvedOnboardingId && !customer.onboardingId && (!profileApplicationId || profileApplicationId === selectedId)) {
      const currentSession = sessionStore.getSession();
      if (currentSession) {
        const updatedUser: UserProfile = {
          ...currentSession.user,
          onboardingId: resolvedOnboardingId,
          applicationId: selectedId || currentSession.user.applicationId,
        };
        sessionStore.setSession({ ...currentSession, user: updatedUser });
        setUser(updatedUser);
      }
    }

    if (resolvedOnboardingId) {
      try {
        const freshOnboarding = await getTenantOnboarding(resolvedOnboardingId);
        if (selectSeqRef.current !== seq) return;
        if (freshOnboarding) {
          setOnboarding(freshOnboarding);
          delete nextErrors.onboarding;
        }
      } catch (onbErr) {
        if (selectSeqRef.current !== seq) return;
        setOnboarding(null);
        if (customer.onboardingId && String(customer.onboardingId) === String(resolvedOnboardingId)) {
          nextErrors.onboarding = toApiError(onbErr).message;
        }
      }
    } else {
      setOnboarding(null);
    }

    setErrors(nextErrors);
    setLoading(false);
    setRefreshing(false);
  }, []);

  const loadSafely = useCallback(() => {
    const paramAppId = route.params?.applicationId != null ? String(route.params.applicationId) : undefined;
    const preferredId = paramAppId || activeApplicationIdRef.current || undefined;
    const preferLatest = route.params?.preferLatest ?? !preferredId;
    loadData(preferredId, preferLatest).catch(error => {
      setErrors({ screen: toApiError(error).message });
      setLoading(false);
      setRefreshing(false);
    });
  }, [loadData, route.params?.applicationId, route.params?.preferLatest]);

  const loadMoveInStage = useCallback(async () => {
    const onboardingId = effectiveOnboardingId ?? user?.onboardingId;
    if (!onboardingId) {
      setMoveInStage(null);
      setMoveInStageError('');
      return;
    }
    setMoveInStageLoading(true);
    setMoveInStageError('');
    try {
      const stage = await getTenantMoveInStage(onboardingId);
      setMoveInStage(stage);
    } catch (error) {
      setMoveInStageError(toApiError(error).message);
    } finally {
      setMoveInStageLoading(false);
    }
  }, [effectiveOnboardingId, user?.onboardingId]);

  const loadPayments = useCallback(async () => {
    const onboardingId = effectiveOnboardingId ?? user?.onboardingId;
    const appId = activeApplicationId ?? onboardingId;
    if (!onboardingId) {
      setTenantPayments([]);
      setPaymentsSummary(null);
      setRentPayments([]);
      setLeaseDetails(null);
      setPaymentHistory(null);
      setPaymentError('');
      return;
    }
    setPaymentsLoading(true);
    setPaymentError('');
    try {
      const [summary, onboardingRent, fallbackRent, history] = await Promise.all([
        getTenantPaymentsSummary(onboardingId),
        getTenantOnboardingRentPayments(appId ?? onboardingId).catch(() => null),
        getTenantRentPayments().catch(() => []),
        getTenantPaymentHistory(appId ?? onboardingId).catch(() => null),
      ]);

      const currentAppPropType = String(
        summary.propertyType ||
        getValue(activeApplicationRecord ?? {}, ['tenancyType', 'propertyType', 'listingType']) ||
        getValue(isRecord(unwrap(onboarding)) ? (unwrap(onboarding) as DataRecord) : {}, ['tenancyType', 'propertyType', 'listingType']) ||
        '',
      ).toUpperCase();
      const isLeaseProp = currentAppPropType === 'LEASE';

      const mergedRentMap = new Map<string, DataRecord>();
      if (!isLeaseProp) {
        const scopedFallback = (fallbackRent ?? []).filter(
          rent => !rent.applicationId || !appId || String(rent.applicationId) === String(appId),
        );
        [...(summary.rentPayments ?? []), ...(onboardingRent ?? scopedFallback)].forEach((rent, idx) => {
          const key = String(rent.rentPaymentId ?? rent.id ?? rent.entryId ?? idx);
          mergedRentMap.set(key, { ...(mergedRentMap.get(key) ?? {}), ...rent });
        });
      }

      let lease: Record<string, unknown> | null = null;
      if (isLeaseProp && (summary.leasePaid || summary.paymentComplete)) {
        lease = await getTenantLeaseDetails(appId ?? onboardingId).catch(() => null);
      }

      const mergedRents = Array.from(mergedRentMap.values());
      setPaymentsSummary(summary);
      setTenantPayments(summary.entries);
      setRentPayments(mergedRents);
      setLeaseDetails(lease);
      setPaymentHistory(history);
      setPendingVerification(prev => {
        if (!prev) return null;
        const alreadyPaid = prev.mode === 'entry'
          ? summary.entries.some(
              p => String(p.entryId || p.id) === prev.targetId && String(p.status ?? '').toUpperCase() === 'PAID',
            )
          : mergedRents.some(
              r => String(r.rentPaymentId ?? r.id ?? '') === prev.targetId && String(r.status ?? '').toUpperCase() === 'PAID',
            );
        if (alreadyPaid) {
          void ReactNativeBlobUtil.fs
            .exists(pendingVerificationPath)
            .then(ex => (ex ? ReactNativeBlobUtil.fs.unlink(pendingVerificationPath) : undefined))
            .catch(() => undefined);
          return null;
        }
        return prev;
      });
      summary.entries.forEach(payment => {
        if (payment.status === 'PAID' || payment.status === 'REFUNDED' || payment.status === 'FAILED') {
          delete paymentIdempotencyKeys.current[String(payment.id)];
        }
      });
    } catch (error) {
      setPaymentError(toApiError(error).message);
    } finally {
      setPaymentsLoading(false);
    }
  }, [activeApplicationId, activeApplicationRecord, effectiveOnboardingId, onboarding, user?.onboardingId]);

  const loadTimeline = useCallback(async () => {
    const onboardingId = user?.onboardingId ?? effectiveOnboardingId;
    if (!onboardingId) {
      setTimeline(null);
      setTimelineError('');
      return;
    }
    setTimelineLoading(true);
    setTimelineError('');
    try {
      setTimeline(await getTenantOnboardingTimeline(onboardingId));
    } catch (error) {
      setTimelineError(toApiError(error).message);
    } finally {
      setTimelineLoading(false);
    }
  }, [effectiveOnboardingId, user?.onboardingId]);

  const loadKeyHandovers = useCallback(async () => {
    const onboardingId = user?.onboardingId ?? effectiveOnboardingId;
    if (!onboardingId) {
      setKeyHandovers([]);
      setKeyHandoverError('');
      return;
    }
    setKeyHandoverLoading(true);
    setKeyHandoverError('');
    try {
      setKeyHandovers(await getTenantKeyHandovers(onboardingId));
    } catch (error) {
      setKeyHandoverError(toApiError(error).message);
    } finally {
      setKeyHandoverLoading(false);
    }
  }, [effectiveOnboardingId, user?.onboardingId]);

  const confirmKeyHandover = (handover: TenantKeyHandover) => {
    const handoverId = String(handover.id);
    const onboardingId = user?.onboardingId ?? effectiveOnboardingId;
    if (!onboardingId || acknowledgingHandoverId) return;
    Alert.alert(
      'Acknowledge key handover',
      'Confirm only if you received the listed keys or access devices.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'I received these items',
          onPress: () => {
            setAcknowledgingHandoverId(handoverId);
            acknowledgeTenantKeyHandover(onboardingId, handover.id, true)
              .then(async () => {
                await Promise.all([loadKeyHandovers(), loadTimeline()]);
              })
              .catch(error => {
                Alert.alert('Acknowledgement failed', toApiError(error).message);
              })
              .finally(() => setAcknowledgingHandoverId(null));
          },
        },
      ],
    );
  };

  useEffect(() => {
    if (activeSection === 'PAYMENTS' && user?.role === 'CUSTOMER') loadPayments();
    if (activeSection === 'PROGRESS' && user?.role === 'CUSTOMER') {
      loadTimeline();
      loadKeyHandovers();
      loadMoveInStage();
    }
  }, [activeSection, loadKeyHandovers, loadMoveInStage, loadPayments, loadTimeline, user?.role]);

  useEffect(() => {
    if (activeSection !== 'PAYMENTS') return undefined;
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') loadPayments();
    });
    return () => subscription.remove();
  }, [activeSection, loadPayments]);

  const loadOperationLists = useCallback(async (onboardingId?: number | string) => {
    if (!onboardingId) {
      setMaintenanceList([]);
      setRenewalList([]);
      setVacateList([]);
      setOperationErrors({});
      return;
    }

    const results = await Promise.allSettled([
      getMaintenanceRequests(onboardingId),
      getRenewalRequests(onboardingId),
      getVacateNotices(onboardingId),
    ]);
    const nextErrors: Record<string, string> = {};

    if (results[0].status === 'fulfilled') setMaintenanceList(results[0].value);
    else nextErrors.maintenance = toApiError(results[0].reason).message;
    if (results[1].status === 'fulfilled') setRenewalList(results[1].value);
    else nextErrors.renewal = toApiError(results[1].reason).message;
    if (results[2].status === 'fulfilled') setVacateList(results[2].value);
    else nextErrors.vacate = toApiError(results[2].reason).message;

    setOperationErrors(nextErrors);
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (user?.role === 'CUSTOMER') {
        loadSafely();
      }
      return undefined;
    }, [loadSafely, user?.role]),
  );

  useEffect(() => {
    if (user?.role === 'CUSTOMER') {
      loadOperationLists(effectiveOnboardingId ?? user?.onboardingId);
    }
  }, [effectiveOnboardingId, loadOperationLists, user?.onboardingId, user?.role]);

  useEffect(() => {
    if (!route.params?.section) return;
    setActiveSection(route.params.section);
    nav.setParams({ section: undefined });
  }, [nav, route.params?.section]);

  const loadAgreements = useCallback(async (explicitId?: string | number) => {
    const onboardingId = explicitId ?? effectiveOnboardingId ?? user?.onboardingId ?? sessionStore.getUser()?.onboardingId;
    if (!onboardingId) {
      setAgreements(null);
      setAgreementStatuses({});
      setErrors(current => {
        const next = { ...current };
        delete next.agreements;
        delete next.agreementStatus;
        return next;
      });
      return;
    }

    setAgreementLoading(true);
    setErrors(current => {
      const next = { ...current };
      delete next.agreements;
      delete next.agreementStatus;
      return next;
    });
    try {
      const agreementsResult = await getTenantAgreements(onboardingId);
      setAgreements(agreementsResult);
      const records = toRecords(agreementsResult, ['agreements', 'items', 'content']);
      const identified = records.flatMap(record => {
        const id = getValue(record, ['agreementId', 'id']);
        return id ? [id] : [];
      });
      const statusResults = await Promise.allSettled(
        identified.map(id => getTenantAgreementStatus(onboardingId, id)),
      );
      const statuses: Record<string, unknown> = {};
      statusResults.forEach((statusResult, index) => {
        if (statusResult.status === 'fulfilled') statuses[identified[index]] = statusResult.value;
      });
      setAgreementStatuses(statuses);
      const firstFailedStatus = statusResults.find(result => result.status === 'rejected');
      if (firstFailedStatus?.status === 'rejected') {
        setErrors(current => ({ ...current, agreementStatus: toApiError(firstFailedStatus.reason).message }));
      }
    } catch (error) {
      setErrors(current => ({ ...current, agreements: toApiError(error).message }));
    } finally {
      setAgreementLoading(false);
    }
  }, [effectiveOnboardingId, user?.onboardingId]);

  const paymentsAgreementsCheckedRef = useRef(false);

  useEffect(() => {
    if (activeSection === 'AGREEMENTS' && user?.role === 'CUSTOMER') {
      loadAgreements();
    }
  }, [activeSection, effectiveOnboardingId, loadAgreements, user?.onboardingId, user?.role]);

  useEffect(() => {
    if (activeSection !== 'OVERVIEW' || user?.role !== 'CUSTOMER' || !effectiveOnboardingId) {
      return;
    }
    loadAgreements(effectiveOnboardingId);
    loadPayments();
    loadMoveInStage();
    loadKeyHandovers();
  }, [
    activeSection,
    effectiveOnboardingId,
    loadAgreements,
    loadKeyHandovers,
    loadMoveInStage,
    loadPayments,
    user?.role,
  ]);

  useEffect(() => {
    if (activeSection !== 'PAYMENTS') {
      paymentsAgreementsCheckedRef.current = false;
      return;
    }
    if (
      user?.role === 'CUSTOMER' &&
      agreements === null &&
      !paymentsAgreementsCheckedRef.current
    ) {
      paymentsAgreementsCheckedRef.current = true;
      loadAgreements();
    }
  }, [activeSection, agreements, loadAgreements, user?.role]);

  const handleRefresh = () => {
    setRefreshing(true);
    // Also try to fetch the latest profile from the server so onboardingId is
    // resolved even if it was missing at login time.
    refreshCustomerProfile().catch(() => { });
    loadSafely();
    loadOperationLists(effectiveOnboardingId ?? user?.onboardingId);
    if (activeSection === 'AGREEMENTS') {
      loadAgreements(effectiveOnboardingId);
    } else if (activeSection === 'PAYMENTS') {
      loadAgreements(effectiveOnboardingId);
      loadPayments();
    } else if (activeSection === 'PROGRESS') {
      loadTimeline();
      loadKeyHandovers();
      loadMoveInStage();
    }
  };

  const handlePickDocument = async () => {
    try {
      const [file] = await pick({ type: [types.pdf, types.images], allowVirtualFiles: false });
      if (!file?.uri) {
        Alert.alert('No document selected', 'Choose a PDF, JPEG, or PNG KYC document.');
        return;
      }
      const fileType = file.type || '';
      if (file.size != null && file.size > 5 * 1024 * 1024) {
        Alert.alert('File too large', 'KYC documents must be 5 MB or smaller.');
        return;
      }
      setSelectedFile({ uri: file.uri, name: file.name || 'kyc-document', type: fileType, size: file.size });
    } catch (error) {
      if (isErrorWithCode(error) && error.code === errorCodes.OPERATION_CANCELED) return;
      Alert.alert('Document selection failed', toApiError(error).message);
    }
  };

  const handleUpload = async () => {
    if (!activeApplicationId || !documentType || !selectedFile?.uri) {
      Alert.alert('Details required', 'Choose a document type and file before uploading.');
      return;
    }

    const file: TenantKycFile = {
      uri: selectedFile.uri,
      name: selectedFile.name,
      type: selectedFile.type,
      size: selectedFile.size,
    };
    setUploading(true);
    try {
      await uploadTenantKycDocument(activeApplicationId, documentType, file);
      setSelectedFile(null);
      setDocumentType('');
      Alert.alert('Document submitted', 'Your KYC document was submitted successfully.');
      await loadData(activeApplicationId);
    } catch (error) {
      Alert.alert('Upload failed', toApiError(error).message);
    } finally {
      setUploading(false);
    }
  };

  const handleResubmitKyc = async (documentId: string, record: DataRecord) => {
    if (!activeApplicationId) return;
    try {
      const [file] = await pick({ type: [types.pdf, types.images], allowVirtualFiles: false });
      if (!file?.uri) return;
      if (file.size != null && file.size > 5 * 1024 * 1024) {
        Alert.alert('File too large', 'KYC documents must be 5 MB or smaller.');
        return;
      }
      const rawDocType = (getValue(record, ['documentType', 'type']) || 'IDENTITY') as TenantKycDocumentType;
      const kycFile: TenantKycFile = {
        uri: file.uri,
        name: file.name || 'corrected-kyc-document',
        type: file.type || '',
        size: file.size,
      };
      setResubmittingDocId(documentId);
      await resubmitTenantKycDocument(activeApplicationId, documentId, rawDocType, kycFile);
      Alert.alert('Document resubmitted', 'Your corrected KYC document was uploaded successfully.');
      await loadData(activeApplicationId);
    } catch (error) {
      if (isErrorWithCode(error) && error.code === errorCodes.OPERATION_CANCELED) return;
      Alert.alert('Resubmission failed', toApiError(error).message);
    } finally {
      setResubmittingDocId(null);
    }
  };

  const handleWithdrawApplication = (applicationId: string) => {
    Alert.alert('Withdraw application?', 'This will withdraw your tenant application.', [
      { text: 'Keep application', style: 'cancel' },
      {
        text: 'Withdraw',
        style: 'destructive',
        onPress: () => {
          setLoading(true);
          withdrawTenantApplication(applicationId)
            .then(async () => {
              Alert.alert('Application withdrawn', 'Your application was withdrawn.');
              await loadData();
            })
            .catch(error => Alert.alert('Withdrawal failed', toApiError(error).message))
            .finally(() => setLoading(false));
        },
      },
    ]);
  };

  const handleDownloadDocument = async (documentId: string, record: DataRecord) => {
    setDownloadingDocumentId(documentId);
    try {
      const savedName = await downloadTenantKycDocument(
        documentId,
        getValue(record, ['fileName', 'originalFileName']),
        getValue(record, ['contentType', 'mimeType', 'fileType']),
      );
      Alert.alert('Document saved', `${savedName} was saved to your device.`);
    } catch (error) {
      if (isErrorWithCode(error) && error.code === errorCodes.OPERATION_CANCELED) return;
      Alert.alert('Download failed', toApiError(error).message);
    } finally {
      setDownloadingDocumentId(null);
    }
  };

  const normalizeAgreementFile = (
    rawFile: { uri: string; name?: string | null; type?: string | null; size?: number | null },
    agreementId: string,
  ): TenantKycFile => {
    let name = (rawFile.name || '').trim();
    let type = (rawFile.type || '').trim().toLowerCase();

    if (!name || name.includes('ReactNativeBlobUtil')) {
      name = `signed-agreement-${agreementId}`;
    }

    const lowerName = name.toLowerCase();
    if (lowerName.endsWith('.pdf')) {
      type = 'application/pdf';
    } else if (lowerName.endsWith('.png')) {
      type = 'image/png';
    } else if (lowerName.endsWith('.jpg') || lowerName.endsWith('.jpeg')) {
      type = 'image/jpeg';
    } else if (type === 'image/png') {
      if (!lowerName.endsWith('.png')) name += '.png';
    } else if (type === 'image/jpeg' || type === 'image/jpg') {
      type = 'image/jpeg';
      if (!lowerName.endsWith('.jpg') && !lowerName.endsWith('.jpeg')) name += '.jpg';
    } else if (type === 'application/pdf') {
      if (!lowerName.endsWith('.pdf')) name += '.pdf';
    } else {
      type = 'application/pdf';
      if (!lowerName.endsWith('.pdf')) name += '.pdf';
    }

    return {
      uri: rawFile.uri,
      name,
      type,
      size: rawFile.size ?? undefined,
    };
  };

  const handlePickAgreementFile = async (agreementId: string) => {
    try {
      const [file] = await pick({ type: [types.pdf, types.images], allowVirtualFiles: false });
      if (!file?.uri) {
        Alert.alert('No document selected', 'Choose a PDF, PNG, or JPEG signed agreement file.');
        return;
      }
      if (file.size != null && file.size > 10 * 1024 * 1024) {
        Alert.alert('File too large', 'Agreement file must be 10 MB or smaller.');
        return;
      }
      const normalized = normalizeAgreementFile(file, agreementId);
      setAgreementFiles(current => ({
        ...current,
        [agreementId]: normalized,
      }));
    } catch (error) {
      if (isErrorWithCode(error) && error.code === errorCodes.OPERATION_CANCELED) return;
      Alert.alert('Document selection failed', toApiError(error).message);
    }
  };

  const handleAgreementFileAction = async (agreementId: string, action: 'upload' | 'edit') => {
    const onboardingId = user?.onboardingId ?? effectiveOnboardingId;
    const file = agreementFiles[agreementId];
    if (!onboardingId || !file) {
      Alert.alert('Signed agreement required', 'Choose the signed agreement file first.');
      return;
    }
    setAgreementActionId(agreementId);
    try {
      if (action === 'upload') {
        await uploadTenantAgreement(onboardingId, agreementId, file);
        Alert.alert('Agreement uploaded', 'Your signed agreement was uploaded.');
      } else {
        await editTenantAgreementSubmission(onboardingId, agreementId, file);
        Alert.alert('Agreement updated', 'Your agreement submission was updated.');
      }
      setAgreementFiles(current => {
        const next = { ...current };
        delete next[agreementId];
        return next;
      });
      await loadAgreements(onboardingId);
    } catch (error) {
      Alert.alert(action === 'upload' ? 'Upload failed' : 'Update failed', toApiError(error).message);
    } finally {
      setAgreementActionId(null);
    }
  };

  const handleSubmitAgreement = async (agreementId: string, action: 'submit' | 'acknowledge') => {
    const onboardingId = user?.onboardingId ?? effectiveOnboardingId;
    if (!onboardingId) {
      Alert.alert('Onboarding unavailable', 'Your account does not have an onboarding ID linked yet.');
      return;
    }
    setAgreementActionId(agreementId);
    try {
      if (action === 'submit') {
        await submitTenantAgreement(onboardingId, agreementId);
        Alert.alert('Agreement submitted', 'Your agreement was submitted for review.');
      } else {
        await acknowledgeTenantAgreement(onboardingId, agreementId);
        setAgreementStatuses(current => ({
          ...current,
          [agreementId]: {
            ...(typeof current[agreementId] === 'object' && current[agreementId] !== null ? (current[agreementId] as Record<string, unknown>) : {}),
            userAcknowledged: true,
            acknowledged: true,
            status: 'ACKNOWLEDGED',
          },
        }));
        Alert.alert('Agreement acknowledged', 'Your acknowledgement was recorded.');
      }
      await loadAgreements(onboardingId);
    } catch (error) {
      Alert.alert(action === 'submit' ? 'Submission failed' : 'Acknowledgement failed', toApiError(error).message);
    } finally {
      setAgreementActionId(null);
    }
  };

  const handleDownloadAgreement = async (agreementId: string, kind: 'original' | 'uploaded', record: DataRecord) => {
    const onboardingId = user?.onboardingId ?? effectiveOnboardingId;
    if (!onboardingId) return;
    setAgreementActionId(agreementId);
    try {
      let fileName = getValue(record, kind === 'original'
        ? ['fileName', 'originalFileName', 'documentName']
        : ['userFileName', 'uploadedFileName', 'fileName']);
      if (!fileName || typeof fileName !== 'string' || fileName.includes('ReactNativeBlobUtil')) {
        fileName = kind === 'original' ? `agreement-${agreementId}.pdf` : `signed-agreement-${agreementId}.pdf`;
      } else if (!/\.(pdf|png|jpe?g)$/i.test(fileName)) {
        fileName += '.pdf';
      }
      const mimeType = getValue(record, ['contentType', 'mimeType', 'fileType']) || 'application/pdf';
      const savedName = kind === 'original'
        ? await downloadTenantAgreementDocument(onboardingId, agreementId, fileName, mimeType)
        : await downloadTenantAgreementUpload(onboardingId, agreementId, fileName, mimeType);
      Alert.alert('Document saved', `${savedName} was saved to your device.`);
    } catch (error) {
      if (isErrorWithCode(error) && error.code === errorCodes.OPERATION_CANCELED) return;
      Alert.alert('Download failed', toApiError(error).message);
    } finally {
      setAgreementActionId(null);
    }
  };

  const confirmAcknowledgeAgreement = (agreementId: string) => {
    Alert.alert('Acknowledge agreement?', 'Confirm that you have reviewed this agreement.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Acknowledge', onPress: () => handleSubmitAgreement(agreementId, 'acknowledge') },
    ]);
  };

  const handleSelectApplication = async (applicationId: string) => {
    if (applicationId === activeApplicationId) return;
    const seq = ++selectSeqRef.current;
    const matchedLocal = applications.find(
      record => getValue(record, ['applicationId', 'id']) === applicationId,
    );
    activeApplicationIdRef.current = applicationId;
    setActiveApplicationId(applicationId);
    setApplication(matchedLocal ?? null);
    setOnboarding(null);
    setDocuments(null);
    setKycSummary(null);
    setKycRequests([]);
    setAgreements(null);
    setAgreementStatuses({});
    setTenantPayments([]);
    setPaymentsSummary(null);
    setRentPayments([]);
    setLeaseDetails(null);
    setPaymentHistory(null);
    setTimeline(null);
    setMoveInStage(null);
    setKeyHandovers([]);
    setErrors(current => {
      const remaining = { ...current };
      delete remaining.application;
      delete remaining.documents;
      delete remaining.kycRequests;
      delete remaining.onboarding;
      delete remaining.agreements;
      return remaining;
    });
    setLoading(true);
    const [applicationResult, documentsResult, kycRequestsResult, kycSummaryResult] =
      await Promise.allSettled([
        getTenantApplication(applicationId),
        getTenantKycDocuments(applicationId),
        getTenantKycRequests(applicationId),
        getTenantKycSummary(applicationId),
      ]);
    if (selectSeqRef.current !== seq) return;
    let resolvedOnbId: string | undefined;
    if (applicationResult.status === 'fulfilled') {
      setApplication(applicationResult.value);
      const appObj = isRecord(unwrap(applicationResult.value))
        ? (unwrap(applicationResult.value) as DataRecord)
        : undefined;
      resolvedOnbId = appObj
        ? getValue(appObj, ['onboardingId', 'tenantOnboardingId', 'onboardingCaseId', 'onboardingRecordId'])
        : undefined;
    } else {
      setErrors(current => ({ ...current, application: toApiError(applicationResult.reason).message }));
      if (matchedLocal) setApplication(matchedLocal);
    }
    if (!resolvedOnbId && matchedLocal) {
      resolvedOnbId = getValue(matchedLocal, ['onboardingId', 'tenantOnboardingId', 'onboardingCaseId', 'onboardingRecordId']);
    }
    if (documentsResult.status === 'fulfilled') setDocuments(documentsResult.value);
    else setErrors(current => ({ ...current, documents: toApiError(documentsResult.reason).message }));
    if (kycRequestsResult.status === 'fulfilled') {
      setKycRequests(toRecords(kycRequestsResult.value, ['requests', 'kycRequests', 'items', 'content']));
    } else {
      setErrors(current => ({ ...current, kycRequests: toApiError(kycRequestsResult.reason).message }));
    }
    if (kycSummaryResult.status === 'fulfilled') {
      setKycSummary(kycSummaryResult.value);
    }
    const onboardingKey = resolvedOnbId || applicationId;
    try {
      const freshOnboarding = await getTenantOnboarding(onboardingKey);
      if (selectSeqRef.current !== seq) return;
      if (freshOnboarding) setOnboarding(freshOnboarding);
    } catch {
      // ignore if onboarding not created yet
    }
    if (selectSeqRef.current !== seq) return;
    setLoading(false);
  };

  const beginEmailVerification = useCallback(async (
    target: { type: 'invitation'; invitation: TenantApplicationInvitation } | { type: 'token'; token: string },
  ) => {
    setPendingInvitationAcceptance(target);
    setEmailOtp('');
    setEmailOtpSent(false);
    setEmailOtpVerified(false);
    setEmailOtpError('');
    setInvitationError('');
    const email = user?.email.trim();
    if (!email) {
      setEmailOtpError('Your account does not have an email address. Update your account email before accepting this invitation.');
      return;
    }

    setSendingEmailOtp(true);
    try {
      const response = await sendEmailOtp({ email });
      if (response.success === false) {
        throw new Error(response.message || response.error || 'Could not send the verification code.');
      }
      setEmailOtpSent(true);
    } catch (error) {
      setEmailOtpError(toApiError(error).message);
    } finally {
      setSendingEmailOtp(false);
    }
  }, [user?.email]);

  const completeInvitationAcceptance = useCallback(async (
    target: { type: 'invitation'; invitation: TenantApplicationInvitation } | { type: 'token'; token: string },
  ) => {
    if (target.type === 'invitation') {
      const invitation = target.invitation;
      const accepted = await acceptTenantInvitation(invitation.invitationId, invitation);
      const acceptedInvitation = { ...invitation, ...accepted, status: 'ACCEPTED' };
      setSelectedInvitation(acceptedInvitation);
      setInvitations(previous => previous.map(item =>
        item.invitationId === invitation.invitationId ? acceptedInvitation : item,
      ));
      setAcceptingInvitationId(null);
    } else {
      const accepted = await acceptTenantInvitationByToken(safeDecodeToken(target.token));
      setSelectedInvitation(accepted);
      setValidatedTokenPreview(null);
      setInvitations(previous => previous.map(item =>
        item.invitationId === accepted.invitationId ? { ...item, status: 'ACCEPTED' } : item,
      ));
    }
    setPendingInvitationAcceptance(null);
    setEmailOtpSent(false);
    setEmailOtpVerified(false);
    setEmailOtp('');
    setInvitationError('');
  }, []);

  const handleAcceptInvitation = useCallback(async (invitation: TenantApplicationInvitation) => {
    setAcceptingInvitationId(invitation.invitationId);
    setInvitationError('');
    try {
      await completeInvitationAcceptance({ type: 'invitation', invitation });
    } catch (error) {
      const message = toApiError(error).message;
      if (/verify.{0,30}e-?mail|e-?mail.{0,30}verif/i.test(message)) {
        await beginEmailVerification({ type: 'invitation', invitation });
      } else {
        setInvitationError(message);
      }
    } finally {
      setAcceptingInvitationId(null);
    }
  }, [beginEmailVerification, completeInvitationAcceptance]);

  const handleAcceptInvitationToken = useCallback(async (token: string) => {
    setInvitationError('');
    try {
      await completeInvitationAcceptance({ type: 'token', token });
    } catch (error) {
      const message = toApiError(error).message;
      if (/verify.{0,30}e-?mail|e-?mail.{0,30}verif/i.test(message)) {
        await beginEmailVerification({ type: 'token', token });
      } else {
        setInvitationError(message);
      }
    }
  }, [beginEmailVerification, completeInvitationAcceptance]);

  const handleVerifyEmailAndContinue = async () => {
    const email = user?.email.trim();
    if (!email) {
      setEmailOtpError('Your account does not have an email address. Update your account email before accepting this invitation.');
      return;
    }
    if (!/^\d{6}$/.test(emailOtp.trim())) {
      setEmailOtpError('Enter the 6-digit code sent to your email.');
      return;
    }
    if (!pendingInvitationAcceptance) {
      setEmailOtpError('The invitation could not be found. Open the invitation again to continue.');
      return;
    }

    setVerifyingEmailOtp(true);
    setEmailOtpError('');
    try {
      const response = await verifyEmailOtp({ email, otp: emailOtp.trim() });
      if (response.success === false) {
        throw new Error(response.message || response.error || 'Email verification failed.');
      }
    } catch (error) {
      setEmailOtpError(toApiError(error).message);
      setVerifyingEmailOtp(false);
      return;
    }

    setEmailOtpVerified(true);
    try {
      await completeInvitationAcceptance(pendingInvitationAcceptance);
    } catch (error) {
      setInvitationError(toApiError(error).message);
    } finally {
      setVerifyingEmailOtp(false);
    }
  };

  const handleRetryInvitationAcceptance = async () => {
    if (!pendingInvitationAcceptance) return;
    setVerifyingEmailOtp(true);
    setInvitationError('');
    try {
      await completeInvitationAcceptance(pendingInvitationAcceptance);
    } catch (error) {
      const message = toApiError(error).message;
      if (/verify.{0,30}e-?mail|e-?mail.{0,30}verif/i.test(message)) {
        setEmailOtpVerified(false);
        setEmailOtpSent(false);
        setEmailOtpError(message);
      } else {
        setInvitationError(message);
      }
    } finally {
      setVerifyingEmailOtp(false);
    }
  };

  const handleResendEmailOtp = async () => {
    const email = user?.email.trim();
    if (!email) {
      setEmailOtpError('Your account does not have an email address. Update your account email before accepting this invitation.');
      return;
    }
    setSendingEmailOtp(true);
    setEmailOtpError('');
    try {
      const response = await resendEmailOtp({ email });
      if (response.success === false) {
        throw new Error(response.message || response.error || 'Could not resend the verification code.');
      }
      setEmailOtpSent(true);
    } catch (error) {
      setEmailOtpError(toApiError(error).message);
    } finally {
      setSendingEmailOtp(false);
    }
  };

  useEffect(() => {
    const rawToken = route.params?.invitationToken ?? (route.params as { token?: string } | undefined)?.token;
    if (!rawToken) return;
    const cleanToken = safeDecodeToken(rawToken);
    if (!cleanToken.trim()) return;
    let active = true;
    setActiveSection('APPLICATION');
    setValidatedTokenLoading(true);
    setValidatedTokenError('');
    validateTenantInvitationToken(cleanToken)
      .then(res => {
        if (!active) return;
        const unwrapped = unwrap(res);
        const rawRec = isRecord(unwrapped) ? (unwrapped as DataRecord) : null;
        const propRec = rawRec && isRecord(rawRec.property) ? (rawRec.property as DataRecord) : null;
        const invRec = rawRec && isRecord(rawRec.invitation) ? (rawRec.invitation as DataRecord) : rawRec;
        const normalizedId = Number(invRec?.invitationId ?? invRec?.id ?? 0);
        const normalizedPropId = Number(invRec?.propertyId ?? propRec?.id ?? propRec?.propertyId ?? 0);
        const parsedInvitation: TenantApplicationInvitation | null =
          Number.isSafeInteger(normalizedId) && normalizedId > 0 && Number.isSafeInteger(normalizedPropId) && normalizedPropId > 0
            ? {
                invitationId: normalizedId,
                invitationReference: String(invRec?.invitationReference ?? invRec?.reference ?? normalizedId),
                propertyId: normalizedPropId,
                feedbackToken: typeof invRec?.feedbackToken === 'string' ? invRec.feedbackToken : undefined,
                propertyType: String(invRec?.propertyType ?? propRec?.listingType ?? '').toUpperCase() === 'LEASE' ? 'LEASE' : 'RENT',
                propertyTitle: getValue(invRec ?? {}, ['propertyTitle', 'propertyName']) ?? getValue(propRec ?? {}, ['title', 'propertyTitle', 'propertyType']),
                propertyLocation: getValue(invRec ?? {}, ['propertyLocation']) ?? [getValue(propRec ?? {}, ['area', 'locality']), getValue(propRec ?? {}, ['city'])].filter(Boolean).join(', '),
                status: String(invRec?.status ?? 'SENT'),
                expiresAt: getValue(invRec ?? {}, ['expiresAt', 'expiryDate', 'validUntil']),
                message: getValue(invRec ?? {}, ['message']),
              }
            : null;
        setValidatedTokenPreview({
          token: cleanToken,
          invitation: parsedInvitation,
          raw: rawRec,
        });
      })
      .catch(error => {
        if (!active) return;
        setValidatedTokenError(toApiError(error).message);
        setValidatedTokenPreview({ token: cleanToken, invitation: null, raw: null });
      })
      .finally(() => {
        if (active) setValidatedTokenLoading(false);
      });
    return () => {
      active = false;
    };
  }, [route.params]);

  useEffect(() => {
    const invitationId = route.params?.invitationId;
    if (invitationId == null) return;
    const invitation = invitations.find(item => String(item.invitationId) === String(invitationId));
    if (!invitation) return;

    setActiveSection('APPLICATION');
    if (invitation.status.toUpperCase() === 'ACCEPTED') {
      setSelectedInvitation(invitation);
    }
    nav.setParams({ invitationId: undefined, invitationToken: undefined, section: undefined });
  }, [invitations, nav, route.params?.invitationId]);

  const handleStartRazorpayPayment = async (mode: 'entry' | 'rent', targetId: string, description: string) => {
    const appId = activeApplicationId ?? effectiveOnboardingId ?? user?.onboardingId;
    if (!appId && mode === 'entry') {
      Alert.alert('Onboarding missing', 'No linked application or onboarding record was found.');
      return;
    }
    if (mode === 'entry') {
      const targetEntry = tenantPayments.find(p => String(p.entryId || p.id) === targetId);
      if (targetEntry) {
        if (String(targetEntry.status ?? '').toUpperCase() === 'PAID') {
          Alert.alert('Already paid', 'This payment entry is already marked PAID.');
          return;
        }
        if (String(targetEntry.collectionMethod ?? '').toUpperCase() !== 'RAZORPAY') {
          Alert.alert('Offline cash collection', 'This payment is configured for offline cash collection at the PMS office.');
          return;
        }
      }
    } else {
      const targetRent = rentPayments.find(r => String(r.rentPaymentId ?? r.id ?? '') === targetId);
      if (targetRent) {
        if (String(targetRent.status ?? '').toUpperCase() === 'PAID') {
          Alert.alert('Already paid', 'This rent payment is already marked PAID.');
          return;
        }
        if (String(targetRent.collectionMethod ?? '').toUpperCase() === 'CASH') {
          Alert.alert('Offline cash collection', 'This rent payment is configured for offline cash collection.');
          return;
        }
      }
    }
    setPaymentActionId(targetId);
    setPaymentError('');
    try {
      const order = mode === 'entry'
        ? await createTenantRazorpayOrder(appId!, targetId)
        : await createTenantRentRazorpayOrder(targetId);
      if (!order.orderId || !order.keyId) {
        throw new Error('The server did not return valid Razorpay order details.');
      }
      setRazorpayCheckout({ mode, targetId, order, description });
    } catch (error) {
      const msg = toApiError(error).message;
      setPaymentError(msg);
      Alert.alert('Payment could not start', msg);
    } finally {
      setPaymentActionId(null);
    }
  };

  const executeVerifyPayment = async (verification: {
    mode: 'entry' | 'rent';
    targetId: string;
    appId?: string | number;
    description: string;
    payload: {
      razorpayOrderId: string;
      razorpayPaymentId: string;
      razorpaySignature: string;
    };
  }) => {
    const alreadyPaid = verification.mode === 'entry'
      ? tenantPayments.some(
          p => String(p.entryId || p.id) === verification.targetId && String(p.status ?? '').toUpperCase() === 'PAID',
        )
      : rentPayments.some(
          r => String(r.rentPaymentId ?? r.id ?? '') === verification.targetId && String(r.status ?? '').toUpperCase() === 'PAID',
        );
    if (alreadyPaid) {
      await persistPendingVerification(null);
      return;
    }
    setPaymentActionId(verification.targetId);
    setPaymentError('');
    try {
      if (verification.mode === 'entry') {
        if (!verification.appId) {
          throw new Error('Application ID is required to verify payment.');
        }
        await verifyTenantPayment(verification.appId, verification.targetId, verification.payload);
      } else {
        await verifyTenantRentPayment(verification.targetId, verification.payload);
      }
      await persistPendingVerification(null);
      Alert.alert('Payment verified', 'Your online payment was verified and recorded.');
      await Promise.all([
        loadPayments(),
        loadData(),
        loadMoveInStage(),
        loadTimeline(),
        loadKeyHandovers(),
      ]);
    } catch (error) {
      const msg = toApiError(error).message;
      setPaymentError(msg);
      await persistPendingVerification({
        ...verification,
        errorMessage: msg,
      });
      Alert.alert(
        'Verification pending',
        `Your Razorpay payment (${verification.payload.razorpayPaymentId}) was received, but server verification failed:\n${msg}\n\nTap Retry Verify to complete verification without paying again.`,
        [
          { text: 'Later', style: 'cancel' },
          {
            text: 'Retry Verify',
            onPress: () => {
              void executeVerifyPayment(verification);
            },
          },
        ],
      );
    } finally {
      setPaymentActionId(null);
    }
  };

  const handleRazorpayMessage = async (rawData: string) => {
    const session = razorpayCheckout;
    if (!session) return;
    let parsed: {
      type?: string;
      razorpayOrderId?: string;
      razorpayPaymentId?: string;
      razorpaySignature?: string;
      message?: string;
    };
    try {
      parsed = JSON.parse(rawData);
    } catch {
      return;
    }
    if (parsed.type === 'DISMISSED') {
      setRazorpayCheckout(null);
      return;
    }
    if (parsed.type === 'FAILED') {
      setRazorpayCheckout(null);
      const failMsg = parsed.message || 'Your Razorpay payment did not complete.';
      setPaymentError(failMsg);
      Alert.alert('Payment failed', failMsg);
      return;
    }
    if (parsed.type === 'SUCCESS') {
      const appId = activeApplicationId ?? effectiveOnboardingId ?? user?.onboardingId;
      setRazorpayCheckout(null);
      await executeVerifyPayment({
        mode: session.mode,
        targetId: session.targetId,
        appId,
        description: session.description,
        payload: {
          razorpayOrderId: String(parsed.razorpayOrderId ?? session.order.orderId),
          razorpayPaymentId: String(parsed.razorpayPaymentId ?? ''),
          razorpaySignature: String(parsed.razorpaySignature ?? ''),
        },
      });
    }
  };

  const handleSubmitApplication = async () => {
    const selectedProperty = availableProperties.find(
      property => `${property.listingType === 'LEASE' ? 'LEASE' : 'RENT'}:${property.id}` === applicationPropertyKey,
    );
    const propertyId = selectedProperty ? Number(selectedProperty.id) : NaN;
    const visitFeedbackToken = propertyVisits
      .filter(visit => Number(visit.propertyId) === propertyId)
      .map(visit =>
        visit.feedbackToken ||
        feedbackRequests.find(request =>
          Number(request.visitBookingId) === Number(visit.id) ||
          Number(request.propertyId) === Number(visit.propertyId),
        )?.feedbackToken,
      )
      .find((token): token is string => !!token);
    const feedbackToken = selectedInvitation?.feedbackToken || visitFeedbackToken;
    const adults = Number(numberOfAdults);
    const children = Number(numberOfChildren);
    const dateParts = moveInDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    const parsedDate = dateParts
      ? new Date(Number(dateParts[1]), Number(dateParts[2]) - 1, Number(dateParts[3]))
      : null;
    const validDate = !!parsedDate && !!dateParts
      && parsedDate.getFullYear() === Number(dateParts[1])
      && parsedDate.getMonth() === Number(dateParts[2]) - 1
      && parsedDate.getDate() === Number(dateParts[3]);
    const nowLocal = new Date();
    const todayMidnight = new Date(nowLocal.getFullYear(), nowLocal.getMonth(), nowLocal.getDate()).getTime();
    const isFutureOrToday = validDate && parsedDate!.getTime() >= todayMidnight;

    if (!selectedInvitation && (!selectedProperty || !Number.isSafeInteger(propertyId) || propertyId <= 0)) {
      Alert.alert('Choose a property', 'Select a rental or lease property or accept an invitation before applying.');
      return;
    }
    if (!selectedInvitation?.invitationId && !feedbackToken) {
      Alert.alert(
        'Invitation required',
        'A tenant application must be linked to an accepted property invitation or a site-visit feedback link. Open the invitation notification and accept it before submitting.',
      );
      return;
    }
    if (!validDate) {
      Alert.alert('Check move-in date', 'Enter a valid date in YYYY-MM-DD format.');
      return;
    }
    if (!isFutureOrToday) {
      Alert.alert('Check move-in date', 'Intended move-in date cannot be in the past.');
      return;
    }
    if (!expectedDuration.trim()) {
      Alert.alert('Duration required', 'Enter how long you expect to rent or lease the property.');
      return;
    }
    if (!Number.isSafeInteger(adults) || adults < 1 || !Number.isSafeInteger(children) || children < 0) {
      Alert.alert('Check occupants', 'Enter at least one adult and a valid non-negative number of children.');
      return;
    }
    const trimmedPincode = currentPincode.trim();
    if (trimmedPincode && !/^\d{6}$/.test(trimmedPincode)) {
      Alert.alert('Invalid PIN code', 'PIN code must be exactly 6 numeric digits.');
      return;
    }
    const trimmedAltPhone = alternateContactNumber.trim();
    if (trimmedAltPhone && !/^[6-9]\d{9}$/.test(trimmedAltPhone)) {
      Alert.alert('Invalid alternate contact', 'Enter a valid 10-digit Indian mobile number.');
      return;
    }
    if (!privacyConsentAccepted || !accuracyDeclarationAccepted) {
      Alert.alert('Confirm declarations', 'Accept the privacy consent and accuracy declaration to submit.');
      return;
    }

    setSubmittingApplication(true);
    try {
      const propType = selectedInvitation?.propertyType || (selectedProperty?.listingType === 'LEASE' ? 'LEASE' : 'RENT');
      const trimmedMessage = customerMessage.trim();
      const payload: TenantApplicationPayload = {
        propertyType: propType,
        intendedMoveInDate: moveInDate,
        expectedDuration: expectedDuration.trim(),
        numberOfOccupants: adults + children,
        numberOfAdults: adults,
        numberOfChildren: children,
        privacyConsentAccepted: true,
        accuracyDeclarationAccepted: true,
        privacyConsentVersion: '1.0',
      };
      if (selectedInvitation?.invitationId) {
        payload.invitationId = selectedInvitation.invitationId;
        if (selectedInvitation.propertyId) {
          payload.propertyId = selectedInvitation.propertyId;
        }
      } else if (Number.isSafeInteger(propertyId) && propertyId > 0) {
        payload.propertyId = propertyId;
      }
      if (feedbackToken) payload.feedbackToken = feedbackToken;
      if (currentAddress.trim()) payload.currentAddress = currentAddress.trim();
      if (currentLocality.trim()) payload.currentLocality = currentLocality.trim();
      if (currentCity.trim()) payload.currentCity = currentCity.trim();
      if (currentState.trim()) payload.currentState = currentState.trim();
      if (currentPincode.trim()) payload.currentPincode = currentPincode.trim();
      if (preferredContactMethod) payload.preferredContactMethod = preferredContactMethod;
      if (alternateContactNumber.trim()) payload.alternateContactNumber = alternateContactNumber.trim();
      if (preferredFor) payload.preferredFor = preferredFor;
      if (requiredAmenities.trim()) payload.requiredAmenities = requiredAmenities.trim();
      if (employmentStatus) payload.employmentStatus = employmentStatus;
      if (companyOrBusinessName.trim()) payload.companyOrBusinessName = companyOrBusinessName.trim();
      if (occupationOrDesignation.trim()) payload.occupationOrDesignation = occupationOrDesignation.trim();
      if (monthlyIncomeRange.trim()) payload.monthlyIncomeRange = monthlyIncomeRange.trim();
      if (trimmedMessage) {
        payload.customerMessage = trimmedMessage;
        payload.additionalNotes = trimmedMessage;
      }

      const response = await submitTenantApplication(payload);
      setMoveInDate('');
      setExpectedDuration('12 months');
      setNumberOfAdults('1');
      setNumberOfChildren('0');
      setCustomerMessage('');
      setPrivacyConsentAccepted(false);
      setAccuracyDeclarationAccepted(false);
      setSelectedInvitation(null);
      setShowNewApplication(false);
      Alert.alert('Application submitted', 'Your tenant application was submitted successfully.');
      const responseRecord = isRecord(unwrap(response)) ? unwrap(response) as DataRecord : {};
      await loadData(getValue(responseRecord, ['applicationId', 'id']), true);
    } catch (error) {
      Alert.alert('Application failed', toApiError(error).message);
    } finally {
      setSubmittingApplication(false);
    }
  };

  const handleOpenPropertySearch = async (forceReload = false) => {
    setPropertySearchOpen(true);
    if ((!forceReload && propertySearchLoaded) || propertySearchLoading) return;

    setPropertySearchLoading(true);
    setErrors(current => {
      const next = { ...current };
      delete next.properties;
      delete next.visits;
      return next;
    });
    const [propertiesResult, visitsResult] = await Promise.allSettled([
      getAllRentalListings(),
      getMyPropertyVisits(),
    ]);
    if (propertiesResult.status === 'fulfilled') {
      setAvailableProperties(propertiesResult.value);
    } else {
      setErrors(current => ({ ...current, properties: toApiError(propertiesResult.reason).message }));
    }
    if (visitsResult.status === 'fulfilled') {
      setPropertyVisits(visitsResult.value);
    } else {
      setErrors(current => ({ ...current, visits: toApiError(visitsResult.reason).message }));
    }
    setPropertySearchLoaded(
      propertiesResult.status === 'fulfilled' && visitsResult.status === 'fulfilled',
    );
    setPropertySearchLoading(false);
  };

  if (!user) {
    const previewInv = validatedTokenPreview?.invitation;
    return (
      <Screen
        padded={false}
        contentContainerStyle={{
          paddingTop: Math.max(insets.top + spacing.xs, Platform.select({ ios: 48, default: 20 })),
          paddingBottom: Math.max(insets.bottom + 96, spacing.xxl),
          paddingHorizontal: spacing.md,
        }}>
        {validatedTokenPreview ? (
          <Card style={[styles.mainCard, { borderColor: '#F59E0B', borderWidth: 1.5 }]}>
            <SectionTitle title="Tenant Application Invitation" subtitle="Public invitation preview" icon="inbox" />
            {validatedTokenLoading ? (
              <AppText variant="caption" color={colors.muted}>Validating invitation link…</AppText>
            ) : validatedTokenError ? (
              <AppText variant="caption" color={colors.error}>{validatedTokenError}</AppText>
            ) : previewInv ? (
              <View style={{ gap: 6, marginBottom: spacing.md }}>
                <AppText variant="label" color={colors.ink}>
                  {previewInv.propertyTitle || `Property #${previewInv.propertyId}`} ({previewInv.propertyType || 'RENT'})
                </AppText>
                {previewInv.propertyLocation ? (
                  <AppText variant="caption" color={colors.muted}>{previewInv.propertyLocation}</AppText>
                ) : null}
                <AppText variant="caption" color={colors.muted}>
                  Ref: {previewInv.invitationReference}
                  {previewInv.expiresAt ? ` · Expires ${previewInv.expiresAt.slice(0, 10)}` : ''}
                </AppText>
                {previewInv.message ? (
                  <AppText variant="caption" color={colors.body}>"{previewInv.message}"</AppText>
                ) : null}
              </View>
            ) : null}
            <Button
              label="Sign In to Accept Invitation"
              onPress={() => nav.navigate('UserLogin', { returnScreen: 'MyTenancy' })}
            />
          </Card>
        ) : (
          <Card style={styles.accessCard}>
            <View style={styles.heroIcon}><Icon name="shield" size={26} color={colors.primary} /></View>
            <AppText variant="h2" color={colors.ink} align="center">Sign In Required</AppText>
            <AppText variant="body" color={colors.muted} align="center" style={styles.accessDescription}>
              Sign in to view your rental applications, tenancy agreements, and KYC onboarding updates.
            </AppText>
            <Button
              label="Log In"
              onPress={() => nav.navigate('UserLogin', { returnScreen: 'MyTenancy' })}
              fullWidth={false}
            />
          </Card>
        )}
      </Screen>
    );
  }

  const onboardingRecord = isRecord(unwrap(onboarding)) ? unwrap(onboarding) as DataRecord : null;
  const applicationRecord = isRecord(unwrap(application))
    ? unwrap(application) as DataRecord
    : (activeApplicationId
        ? applications.find(record => getValue(record, ['applicationId', 'id']) === activeApplicationId) ?? null
        : applications[0] ?? null);
  const applicationStatus = getValue(applicationRecord ?? {}, ['status', 'applicationStatus'])?.toUpperCase();
  const applicationApproved = applicationStatus === 'APPROVED';
  const canWithdraw = !!activeApplicationId && !!applicationStatus
    && ['SUBMITTED', 'UNDER_REVIEW', 'INFORMATION_REQUESTED'].includes(applicationStatus);
  const trackerRecord = onboardingRecord && isRecord(onboardingRecord.tracker)
    ? onboardingRecord.tracker
    : onboardingRecord;
  const onboardingStatus = getValue(trackerRecord ?? {}, ['status', 'onboardingStatus', 'applicationStatus', 'currentStage', 'stage']);
  const documentRecords = toRecords(documents, ['documents', 'kycDocuments', 'items', 'content']);
  const openKycRequests = kycRequests.filter(request => {
    const reqStatus = String(getValue(request, ['status', 'requestStatus']) ?? 'OPEN')
      .trim()
      .toUpperCase();
    return ['OPEN', 'PENDING', 'REQUESTED', 'RESUBMISSION_REQUIRED'].includes(reqStatus);
  });
  const requestedKycTypes = Array.from(new Set(openKycRequests.flatMap(request => {
    const docTypes = request.documentTypes;
    const values = Array.isArray(docTypes)
      ? docTypes.filter((value): value is string => typeof value === 'string')
      : typeof request.documentType === 'string'
        ? [request.documentType]
        : [];
    return values.map(value => normalizeKycDocumentType(value.trim())).filter(Boolean);
  }))).map(value => ({
    value,
    label: value === 'ADDRESS_PROOF'
      ? 'Address proof'
      : value === 'IDENTITY'
        ? 'Identity'
        : value === 'INCOME_PROOF'
          ? 'Income proof'
          : value === 'EMPLOYMENT_PROOF'
            ? 'Employment proof'
            : value.replace(/[_-]+/g, ' ').toLowerCase().replace(/\b\w/g, letter => letter.toUpperCase()),
  }));
  const kycDocumentTypes = requestedKycTypes;
  const filteredProperties = availableProperties.filter(property => {
    const query = propertySearch.trim().toLowerCase();
    if (!query) return true;
    return [
      property.aboutProperty,
      property.propertyTitle,
      property.bedroomType,
      property.propertyType,
      property.area,
      property.city,
    ].some(value => typeof value === 'string' && value.toLowerCase().includes(query));
  });
  const selectedPropertyForApplication = availableProperties.find(property =>
    `${property.listingType === 'LEASE' ? 'LEASE' : 'RENT'}:${property.id}` === applicationPropertyKey,
  );
  const selectedVisitFeedbackToken = selectedPropertyForApplication
    ? propertyVisits
      .filter(visit => Number(visit.propertyId) === Number(selectedPropertyForApplication.id))
      .map(visit =>
        visit.feedbackToken ||
        feedbackRequests.find(request =>
          Number(request.visitBookingId) === Number(visit.id) ||
          Number(request.propertyId) === Number(visit.propertyId),
        )?.feedbackToken,
      )
      .find((token): token is string => !!token)
    : undefined;
  const canSubmitLinkedApplication =
    !!selectedInvitation?.invitationId ||
    !!selectedInvitation?.feedbackToken ||
    !!selectedVisitFeedbackToken;
  const sentInvitationGroups = Array.from(invitations.reduce((groups, invitation) => {
    if (invitation.status.toUpperCase() !== 'SENT') return groups;
    const key = `${invitation.propertyType || 'RENT'}:${invitation.propertyId}`;
    groups.set(key, [...(groups.get(key) ?? []), invitation]);
    return groups;
  }, new Map<string, TenantApplicationInvitation[]>()).entries()).map(([key, groupedInvitations]) => {
    const sortedInvitations = [...groupedInvitations].sort((left, right) => {
      const leftCreatedAt = left.createdAt ? Date.parse(left.createdAt) : NaN;
      const rightCreatedAt = right.createdAt ? Date.parse(right.createdAt) : NaN;
      if (Number.isFinite(leftCreatedAt) && Number.isFinite(rightCreatedAt) && leftCreatedAt !== rightCreatedAt) {
        return rightCreatedAt - leftCreatedAt;
      }
      return right.invitationId - left.invitationId;
    });
    return { key, invitations: groupedInvitations, primary: sortedInvitations[0] };
  });

  const hasStackHeader = (route.name as string) === 'MyTenancy';
  const firstName = String(user.name || '').trim().split(/\s+/)[0] || 'Resident';
  const activeSectionMeta = PORTAL_SECTIONS.find(s => s.id === activeSection);

  // Derived Hub status values for the app-native Overview Dashboard
  const propertyTitleDisplay =
    getValue(applicationRecord ?? {}, ['propertyTitle', 'aboutProperty', 'propertyName']) ??
    getValue(trackerRecord ?? {}, ['propertyTitle', 'propertyName']) ??
    (getValue(applicationRecord ?? {}, ['propertyId'])
      ? `Property #${getValue(applicationRecord ?? {}, ['propertyId'])}`
      : 'No Active Property');
  const propertyTypeDisplay = (
    getValue(applicationRecord ?? {}, ['propertyType', 'listingType']) ??
    getValue(trackerRecord ?? {}, ['propertyType', 'listingType']) ??
    ''
  ).toUpperCase();
  const moveInDateDisplay =
    getValue(applicationRecord ?? {}, ['moveInDate', 'intendedMoveInDate']) ??
    getValue(trackerRecord ?? {}, ['moveInDate']) ??
    'Flexible';
  const durationDisplay =
    getValue(applicationRecord ?? {}, ['expectedDuration', 'duration']) ??
    (leaseDetails?.durationMonths ? `${String(leaseDetails.durationMonths)} mo` : '—');
  const adultsCount = Number(getValue(applicationRecord ?? {}, ['numberOfAdults']) ?? 0);
  const childrenCount = Number(getValue(applicationRecord ?? {}, ['numberOfChildren']) ?? 0);
  const occupantsDisplay =
    adultsCount + childrenCount > 0 ? `${adultsCount + childrenCount} Guests` : '—';

  const summaryRecHub = kycSummary && isRecord(unwrap(kycSummary)) ? (unwrap(kycSummary) as DataRecord) : {};
  const overallKycStatusHub = (getKycSummaryStatus(summaryRecHub) ?? '').toUpperCase();
  const kycCompletedHub =
    applicationApproved &&
    (overallKycStatusHub === 'VERIFIED' || overallKycStatusHub === 'APPROVED' || overallKycStatusHub === 'COMPLETED');

  const rawAgreementsHub = toRecords(agreements, ['agreements', 'items', 'content']);
  const agreementsWithStatusHub = rawAgreementsHub.map(rec => {
    const aid = getValue(rec, ['agreementId', 'id']);
    const st = aid ? agreementStatuses[aid] : undefined;
    const stRec = isRecord(unwrap(st)) ? (unwrap(st) as DataRecord) : {};
    return { ...rec, ...stRec };
  });
  const agreementsCompletedHub =
    agreementsWithStatusHub.length > 0 && areActiveAgreementsAcknowledged(agreementsWithStatusHub);
  const agreementsActionNeededHub = agreementsWithStatusHub.some(rec => {
    const st = extractTenantAgreementStatus(rec);
    return ['AVAILABLE_TO_USER', 'USER_DRAFT', 'CORRECTION_REQUIRED', 'VERIFIED'].includes(st);
  });

  const paidStatusesHub = new Set(['PAID', 'CLEARED', 'COMPLETED', 'SETTLED', 'COLLECTED']);
  const paymentsSettledHub =
    Boolean(paymentsSummary?.paymentComplete || paymentsSummary?.depositPaid || paymentsSummary?.leasePaid) ||
    (tenantPayments.length > 0 && tenantPayments.every(p => paidStatusesHub.has(p.status.toUpperCase())));
  const duePaymentsCountHub =
    tenantPayments.filter(p => !paidStatusesHub.has(p.status.toUpperCase()) && p.status.toUpperCase() !== 'REFUNDED').length +
    (rentPayments as DataRecord[]).filter(r => !paidStatusesHub.has(String(r.status ?? '').toUpperCase())).length;

  const pendingHandoverHubCount = keyHandovers.filter(h =>
    ['PENDING', 'PENDING_TENANT_ACKNOWLEDGEMENT', 'AWAITING_TENANT_ACK'].includes(
      String(h.status ?? '').toUpperCase(),
    ),
  ).length;
  const moveInStageStrHub = String(
    moveInStage?.stage ||
      moveInStage?.status ||
      getValue(trackerRecord ?? {}, ['currentStage', 'stage']) ||
      onboardingStatus ||
      '',
  ).toUpperCase();
  const moveInCompletedHub =
    moveInStageStrHub.includes('COMPLETED') || moveInStageStrHub === 'READY_FOR_MOVE_IN';

  const journeyStepsHub: Array<{
    key: string;
    label: string;
    section: PortalSection;
    done: boolean;
    active: boolean;
  }> = [
    {
      key: 'APP',
      label: 'Applied',
      section: 'APPLICATION',
      done: applicationApproved,
      active: !applicationApproved && (!!activeApplicationId || applications.length > 0),
    },
    {
      key: 'KYC',
      label: 'KYC',
      section: 'KYC',
      done: kycCompletedHub,
      active: applicationApproved && !kycCompletedHub,
    },
    {
      key: 'AGR',
      label: 'Agreement',
      section: 'AGREEMENTS',
      done: agreementsCompletedHub,
      active: applicationApproved && kycCompletedHub && !agreementsCompletedHub,
    },
    {
      key: 'PAY',
      label: 'Payment',
      section: 'PAYMENTS',
      done: paymentsSettledHub && duePaymentsCountHub === 0,
      active: applicationApproved && agreementsCompletedHub && !(paymentsSettledHub && duePaymentsCountHub === 0),
    },
    {
      key: 'MOV',
      label: 'Move-In',
      section: 'PROGRESS',
      done: moveInCompletedHub,
      active: paymentsSettledHub && !moveInCompletedHub,
    },
  ];

  const nextActionHub: {
    title: string;
    subtitle: string;
    cta: string;
    section: PortalSection;
    tone: 'teal' | 'navy' | 'amber';
  } = (() => {
    if (sentInvitationGroups.length > 0 || validatedTokenPreview) {
      return {
        title: 'Property Invitation Received',
        subtitle: 'Tap to review and accept your official invitation to apply.',
        cta: 'Review Invitation',
        section: 'APPLICATION',
        tone: 'amber',
      };
    }
    if (!activeApplicationId && applications.length === 0) {
      return {
        title: 'Start Your Tenancy Application',
        subtitle: 'Search verified properties and submit an application in minutes.',
        cta: 'Apply Now',
        section: 'APPLICATION',
        tone: 'teal',
      };
    }
    if (!applicationApproved) {
      return {
        title: `Application ${applicationStatus ? humanizeKey(applicationStatus) : 'In Review'}`,
        subtitle: 'Track verification progress or review submitted details.',
        cta: 'View Status',
        section: 'APPLICATION',
        tone: 'navy',
      };
    }
    if (openKycRequests.length > 0) {
      return {
        title: `${openKycRequests.length} KYC Document${openKycRequests.length > 1 ? 's' : ''} Requested`,
        subtitle: 'Upload your requested ID or proof documents to keep onboarding moving.',
        cta: 'Upload KYC',
        section: 'KYC',
        tone: 'amber',
      };
    }
    if (agreementsActionNeededHub || (rawAgreementsHub.length > 0 && !agreementsCompletedHub)) {
      return {
        title: 'Tenancy Agreement Waiting',
        subtitle: 'Download, sign, or acknowledge your agreement to unlock payments.',
        cta: 'Open Agreements',
        section: 'AGREEMENTS',
        tone: 'teal',
      };
    }
    if (duePaymentsCountHub > 0) {
      return {
        title: `${duePaymentsCountHub} Payment${duePaymentsCountHub > 1 ? 's' : ''} Pending`,
        subtitle: 'Complete deposit, lease, or monthly rent securely online.',
        cta: 'Pay Now',
        section: 'PAYMENTS',
        tone: 'amber',
      };
    }
    if (pendingHandoverHubCount > 0) {
      return {
        title: 'Confirm Key Handover',
        subtitle: 'Acknowledge received keys and access devices for your unit.',
        cta: 'Verify Keys',
        section: 'PROGRESS',
        tone: 'teal',
      };
    }
    return {
      title: 'Everything Is Up to Date',
      subtitle: 'Manage maintenance tickets, rent receipts, or lease renewals anytime.',
      cta: 'Move-In & Keys',
      section: 'PROGRESS',
      tone: 'teal',
    };
  })();

  const hubServices: Array<{
    id: PortalSection;
    title: string;
    subtitle: string;
    badge?: string;
    badgeTone?: 'teal' | 'amber' | 'navy' | 'muted';
    icon: 'fileText' | 'inbox' | 'check' | 'creditCard' | 'key' | 'tool' | 'calendar' | 'send';
    iconTint: string;
    iconBg: string;
  }> = [
    {
      id: 'APPLICATION',
      title: 'My Application',
      subtitle: activeApplicationId ? `App #${activeApplicationId}` : 'Apply & track',
      badge: applicationStatus ? humanizeKey(applicationStatus) : 'Start',
      badgeTone: applicationApproved ? 'teal' : activeApplicationId ? 'navy' : 'muted',
      icon: 'fileText',
      iconTint: '#17365D',
      iconBg: '#EEF4FA',
    },
    {
      id: 'KYC',
      title: 'KYC & Docs',
      subtitle: `${documentRecords.length} uploaded`,
      badge: openKycRequests.length > 0 ? `${openKycRequests.length} Needed` : kycCompletedHub ? 'Verified' : 'Status',
      badgeTone: openKycRequests.length > 0 ? 'amber' : kycCompletedHub ? 'teal' : 'muted',
      icon: 'inbox',
      iconTint: '#940106',
      iconBg: '#FDF2F2',
    },
    {
      id: 'AGREEMENTS',
      title: 'Agreements',
      subtitle: rawAgreementsHub.length > 0 ? `${rawAgreementsHub.length} document${rawAgreementsHub.length > 1 ? 's' : ''}` : 'Review & sign',
      badge: agreementsCompletedHub ? 'Signed' : agreementsActionNeededHub ? 'Action' : 'View',
      badgeTone: agreementsCompletedHub ? 'teal' : agreementsActionNeededHub ? 'amber' : 'muted',
      icon: 'check',
      iconTint: '#17365D',
      iconBg: '#EEF4FA',
    },
    {
      id: 'PAYMENTS',
      title: 'Payments & Rent',
      subtitle: duePaymentsCountHub > 0 ? `${duePaymentsCountHub} item${duePaymentsCountHub > 1 ? 's' : ''} due` : 'Schedule & history',
      badge: duePaymentsCountHub > 0 ? 'Due' : paymentsSettledHub ? 'Paid' : 'Open',
      badgeTone: duePaymentsCountHub > 0 ? 'amber' : paymentsSettledHub ? 'teal' : 'muted',
      icon: 'creditCard',
      iconTint: '#940106',
      iconBg: '#FDF2F2',
    },
    {
      id: 'PROGRESS',
      title: 'Move-In & Keys',
      subtitle: pendingHandoverHubCount > 0 ? 'Handover pending' : 'Readiness & log',
      badge: moveInCompletedHub ? 'Ready' : pendingHandoverHubCount > 0 ? 'Ack Keys' : 'Stage',
      badgeTone: moveInCompletedHub ? 'teal' : pendingHandoverHubCount > 0 ? 'amber' : 'navy',
      icon: 'key',
      iconTint: '#17365D',
      iconBg: '#EEF4FA',
    },
    {
      id: 'MAINTENANCE',
      title: 'Maintenance',
      subtitle: 'Report unit issue',
      badge: maintenanceList.length > 0 ? `${maintenanceList.length} Tickets` : 'New',
      badgeTone: maintenanceList.length > 0 ? 'navy' : 'muted',
      icon: 'tool',
      iconTint: '#B45309',
      iconBg: '#FEF3C7',
    },
    {
      id: 'RENEWAL',
      title: 'Lease Renewal',
      subtitle: 'Extend your stay',
      badge: renewalList.length > 0 ? `${renewalList.length} Sent` : 'Request',
      badgeTone: renewalList.length > 0 ? 'teal' : 'muted',
      icon: 'calendar',
      iconTint: '#17365D',
      iconBg: '#EEF4FA',
    },
    {
      id: 'VACATE',
      title: 'Notice to Vacate',
      subtitle: 'Move-out request',
      badge: vacateList.length > 0 ? `${vacateList.length} Active` : 'Submit',
      badgeTone: vacateList.length > 0 ? 'amber' : 'muted',
      icon: 'send',
      iconTint: '#B91C1C',
      iconBg: '#FEE2E2',
    },
  ];

  return (
    <View style={styles.screenRoot}>
      <View
        style={[
          styles.fixedTopBar,
          {
            paddingTop: hasStackHeader
              ? spacing.md
              : Math.max(insets.top + spacing.sm, Platform.select({ ios: 54, default: 22 })),
          },
        ]}>
        <View style={styles.topAppBarRow}>
          <View style={{ flex: 1 }}>
            {activeSection === 'OVERVIEW' ? (
              <>
                <View style={styles.brandRow}>
                  <View style={styles.brandDot} />
                  <AppText variant="caption" color="#86EFDC" style={styles.eyebrow}>
                    INFONEST RESIDENT HUB
                  </AppText>
                </View>
                <AppText variant="h2" color="#FFFFFF" style={styles.title}>
                  Hello, {firstName}
                </AppText>
                <AppText variant="caption" color="#CBD5E1" style={styles.headerSubtitle} numberOfLines={1}>
                  Manage your home, KYC, agreements & payments
                </AppText>
              </>
            ) : (
              <View style={styles.subHeaderRow}>
                <Pressable
                  onPress={() => setActiveSection('OVERVIEW')}
                  style={styles.backToHubPill}
                  accessibilityRole="button"
                  accessibilityLabel="Back to Tenant Hub">
                  <Icon name="chevronLeft" size={16} color="#FFFFFF" />
                  <AppText variant="caption" color="#FFFFFF" style={styles.backToHubText}>
                    Hub
                  </AppText>
                </Pressable>
                <View style={{ flex: 1 }}>
                  <AppText variant="caption" color="#86EFDC" style={styles.eyebrow}>
                    TENANT PORTAL
                  </AppText>
                  <AppText variant="h3" color="#FFFFFF" numberOfLines={1} style={{ fontWeight: '800' }}>
                    {activeSectionMeta?.title ?? 'Tenancy'}
                  </AppText>
                </View>
              </View>
            )}
          </View>
          <Pressable
            onPress={handleRefresh}
            style={styles.headerRefreshBtn}
            accessibilityRole="button"
            accessibilityLabel="Refresh tenant portal">
            {refreshing || loading ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Icon name="refresh" size={17} color="#FFFFFF" />
            )}
          </Pressable>
        </View>

        {activeSection !== 'OVERVIEW' ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.portalTabs}>
            {PORTAL_SECTIONS.map(section => {
              const selected = activeSection === section.id;
              return (
                <Pressable
                  key={section.id}
                  onPress={() => setActiveSection(section.id)}
                  style={[styles.portalTab, selected && styles.portalTabSelected]}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  accessibilityLabel={section.title}>
                  <Icon name={section.icon} size={13} color={selected ? '#17365D' : '#CBD5E1'} />
                  <AppText
                    variant="caption"
                    color={selected ? '#17365D' : '#E2E8F0'}
                    style={[styles.portalTabText, selected && styles.portalTabTextSelected]}>
                    {section.shortTitle}
                  </AppText>
                </Pressable>
              );
            })}
          </ScrollView>
        ) : null}
      </View>

      <Screen
        padded={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} colors={[colors.primary]} />}
        contentContainerStyle={{
          paddingTop: spacing.md,
          paddingBottom: Math.max(insets.bottom + 96, spacing.xxl),
          paddingHorizontal: spacing.md,
        }}>
      {errors.screen ? (
        <View style={styles.errorBox}>
          <AppText variant="caption" color={colors.error}>{errors.screen}</AppText>
          <Button label="Retry" variant="outline" onPress={handleRefresh} fullWidth={false} style={styles.smallButton} />
        </View>
      ) : null}

      {activeSection === 'OVERVIEW' ? (
        <>
          {/* Pending Invitation Alert on Overview Hub */}
          {sentInvitationGroups.length > 0 || validatedTokenPreview ? (
            <Pressable
              onPress={() => setActiveSection('APPLICATION')}
              style={styles.hubInviteBanner}
              accessibilityRole="button"
              accessibilityLabel="View pending property invitation">
              <View style={styles.hubInviteIcon}>
                <Icon name="bell" size={18} color="#B45309" />
              </View>
              <View style={{ flex: 1 }}>
                <AppText variant="label" color="#78350F" style={{ fontWeight: '800' }}>
                  {validatedTokenPreview
                    ? 'Invitation Link Ready to Accept'
                    : `${sentInvitationGroups.length} Property Invitation${sentInvitationGroups.length > 1 ? 's' : ''} Pending`}
                </AppText>
                <AppText variant="caption" color="#92400E" numberOfLines={2}>
                  Tap to review property terms and accept your invitation.
                </AppText>
              </View>
              <Icon name="chevronRight" size={18} color="#B45309" />
            </Pressable>
          ) : null}

          {/* Multi-Application Switcher right inside Overview Hub */}
          {applications.length > 1 ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.hubAppSwitcher}>
              {applications.map((record, index) => {
                const id = getValue(record, ['applicationId', 'id']);
                if (!id) return null;
                const selected = id === activeApplicationId;
                const st = getValue(record, ['status', 'applicationStatus']);
                return (
                  <Pressable
                    key={`hub-app-${id}-${index}`}
                    onPress={() => handleSelectApplication(id)}
                    style={[styles.hubAppChip, selected && styles.hubAppChipSelected]}>
                    <View style={[styles.hubAppChipDot, selected && { backgroundColor: '#940106' }]} />
                    <AppText
                      variant="caption"
                      color={selected ? '#FFFFFF' : '#17365D'}
                      style={{ fontWeight: '700', fontSize: 11.5 }}>
                      #{id}{st ? ` · ${humanizeKey(st)}` : ''}
                    </AppText>
                  </Pressable>
                );
              })}
            </ScrollView>
          ) : null}

          {/* Main Residency Status Card */}
          <View style={styles.residencyCard}>
            <View style={styles.residencyCardTop}>
              <View style={{ flex: 1 }}>
                <View style={styles.residencyTagRow}>
                  {propertyTypeDisplay ? (
                    <View style={[styles.residencyTypeTag, propertyTypeDisplay === 'LEASE' && styles.residencyTypeTagTeal]}>
                      <AppText
                        variant="caption"
                        color={propertyTypeDisplay === 'LEASE' ? '#940106' : '#17365D'}
                        style={{ fontSize: 10, fontWeight: '800', letterSpacing: 0.5 }}>
                        {propertyTypeDisplay}
                      </AppText>
                    </View>
                  ) : null}
                  <AppText variant="caption" color="#64748B" style={{ fontWeight: '700' }}>
                    {effectiveOnboardingId
                      ? `Tenancy #${effectiveOnboardingId}`
                      : activeApplicationId
                        ? `Application #${activeApplicationId}`
                        : 'Getting Started'}
                  </AppText>
                </View>
                <AppText variant="h3" color="#0F172A" style={styles.residencyTitle} numberOfLines={2}>
                  {propertyTitleDisplay}
                </AppText>
              </View>
              <View
                style={[
                  styles.residencyStatusPill,
                  applicationApproved
                    ? { backgroundColor: '#FDF2F2', borderColor: '#CBEAE3' }
                    : applicationStatus
                      ? { backgroundColor: '#EEF4FA', borderColor: '#DCE5F0' }
                      : { backgroundColor: '#F1F5F9', borderColor: '#E2E8F0' },
                ]}>
                <AppText
                  variant="caption"
                  color={applicationApproved ? '#940106' : applicationStatus ? '#17365D' : '#64748B'}
                  style={{ fontSize: 10.5, fontWeight: '800' }}>
                  {applicationStatus ? humanizeKey(applicationStatus) : 'NEW'}
                </AppText>
              </View>
            </View>

            {/* 3 Clean Glance Stats */}
            <View style={styles.residencyStatsRow}>
              <View style={styles.residencyStatBox}>
                <AppText variant="caption" color="#64748B" style={styles.residencyStatLabel}>Move-In</AppText>
                <AppText variant="caption" color="#0F172A" style={styles.residencyStatValue} numberOfLines={1}>
                  {moveInDateDisplay}
                </AppText>
              </View>
              <View style={styles.residencyStatBox}>
                <AppText variant="caption" color="#64748B" style={styles.residencyStatLabel}>Duration</AppText>
                <AppText variant="caption" color="#0F172A" style={styles.residencyStatValue} numberOfLines={1}>
                  {durationDisplay}
                </AppText>
              </View>
              <View style={styles.residencyStatBox}>
                <AppText variant="caption" color="#64748B" style={styles.residencyStatLabel}>Occupancy</AppText>
                <AppText variant="caption" color="#0F172A" style={styles.residencyStatValue} numberOfLines={1}>
                  {occupantsDisplay}
                </AppText>
              </View>
            </View>

            {/* Interactive 5-Step Onboarding Journey Bar */}
            <View style={styles.journeyWrap}>
              <View style={styles.journeyHeader}>
                <AppText variant="caption" color="#64748B" style={{ fontSize: 10.5, fontWeight: '800', letterSpacing: 0.6 }}>
                  ONBOARDING JOURNEY · TAP ANY STEP
                </AppText>
              </View>
              <View style={styles.journeyStepsRow}>
                {journeyStepsHub.map(step => (
                  <Pressable
                    key={step.key}
                    onPress={() => setActiveSection(step.section)}
                    style={styles.journeyStepItem}
                    accessibilityRole="button"
                    accessibilityLabel={`Open ${step.label}`}>
                    <View
                      style={[
                        styles.journeyCircle,
                        step.done && styles.journeyCircleDone,
                        step.active && styles.journeyCircleActive,
                      ]}>
                      {step.done ? (
                        <Icon name="check" size={12} color="#FFFFFF" strokeWidth={2.5} />
                      ) : (
                        <View
                          style={[
                            styles.journeyInnerDot,
                            step.active && { backgroundColor: '#940106' },
                          ]}
                        />
                      )}
                    </View>
                    <AppText
                      variant="caption"
                      numberOfLines={1}
                      color={step.done ? '#940106' : step.active ? '#17365D' : '#64748B'}
                      style={{ fontSize: 10, fontWeight: step.active || step.done ? '800' : '600', marginTop: 4 }}>
                      {step.label}
                    </AppText>
                  </Pressable>
                ))}
              </View>
            </View>

            {/* Smart Recommended Next Action Banner */}
            <Pressable
              onPress={() => {
                if (!activeApplicationId && applications.length === 0 && nextActionHub.section === 'APPLICATION') {
                  setShowNewApplication(true);
                }
                setActiveSection(nextActionHub.section);
              }}
              style={[
                styles.nextActionBanner,
                nextActionHub.tone === 'amber'
                  ? styles.nextActionAmber
                  : nextActionHub.tone === 'navy'
                    ? styles.nextActionNavy
                    : styles.nextActionTeal,
              ]}
              accessibilityRole="button"
              accessibilityLabel={nextActionHub.cta}>
              <View style={{ flex: 1 }}>
                <AppText
                  variant="label"
                  color={nextActionHub.tone === 'amber' ? '#78350F' : nextActionHub.tone === 'navy' ? '#17365D' : '#0F5132'}
                  style={{ fontWeight: '800', fontSize: 13 }}>
                  {nextActionHub.title}
                </AppText>
                <AppText
                  variant="caption"
                  color={nextActionHub.tone === 'amber' ? '#92400E' : nextActionHub.tone === 'navy' ? '#334155' : '#940106'}
                  style={{ marginTop: 2, lineHeight: 16 }}>
                  {nextActionHub.subtitle}
                </AppText>
              </View>
              <View
                style={[
                  styles.nextActionCtaPill,
                  nextActionHub.tone === 'amber'
                    ? { backgroundColor: '#D97706' }
                    : nextActionHub.tone === 'navy'
                      ? { backgroundColor: '#17365D' }
                      : { backgroundColor: '#940106' },
                ]}>
                <AppText variant="caption" color="#FFFFFF" style={{ fontWeight: '800', fontSize: 11 }}>
                  {nextActionHub.cta}
                </AppText>
                <Icon name="arrowRight" size={12} color="#FFFFFF" />
              </View>
            </Pressable>
          </View>

          {/* App Services 2-Column Grid */}
          <View style={styles.hubSectionHeader}>
            <View style={styles.hubSectionBar} />
            <AppText variant="h3" color="#0F172A" style={{ fontWeight: '800', fontSize: 16 }}>
              Tenancy Services
            </AppText>
          </View>
          <View style={styles.serviceGrid}>
            {hubServices.map(service => {
              const badgeColors =
                service.badgeTone === 'teal'
                  ? { bg: '#FDF2F2', fg: '#940106' }
                  : service.badgeTone === 'amber'
                    ? { bg: '#FEF3C7', fg: '#B45309' }
                    : service.badgeTone === 'navy'
                      ? { bg: '#EEF4FA', fg: '#17365D' }
                      : { bg: '#F1F5F9', fg: '#64748B' };
              return (
                <Pressable
                  key={service.id}
                  onPress={() => setActiveSection(service.id)}
                  style={({ pressed }) => [styles.serviceTile, pressed && { opacity: 0.88 }]}
                  accessibilityRole="button"
                  accessibilityLabel={service.title}>
                  <View style={styles.serviceTileTop}>
                    <View style={[styles.serviceIconSquircle, { backgroundColor: service.iconBg }]}>
                      <Icon name={service.icon} size={19} color={service.iconTint} />
                    </View>
                    {service.badge ? (
                      <View style={[styles.serviceMicroBadge, { backgroundColor: badgeColors.bg }]}>
                        <AppText variant="caption" color={badgeColors.fg} style={{ fontSize: 9.5, fontWeight: '800' }} numberOfLines={1}>
                          {service.badge}
                        </AppText>
                      </View>
                    ) : null}
                  </View>
                  <AppText variant="label" color="#0F172A" style={styles.serviceTileTitle} numberOfLines={1}>
                    {service.title}
                  </AppText>
                  <AppText variant="caption" color="#64748B" style={styles.serviceTileSub} numberOfLines={1}>
                    {service.subtitle}
                  </AppText>
                </Pressable>
              );
            })}
          </View>

          {/* Compact Account & Profile Row */}
          <Pressable
            onPress={() => setActiveSection('SETTINGS')}
            style={styles.hubAccountRow}
            accessibilityRole="button"
            accessibilityLabel="Account & Tenancy Details">
            <View style={[styles.serviceIconSquircle, { backgroundColor: '#EEF4FA' }]}>
              <Icon name="user" size={18} color="#17365D" />
            </View>
            <View style={{ flex: 1 }}>
              <AppText variant="label" color="#0F172A" style={{ fontWeight: '800' }}>
                Account & Tenancy Details
              </AppText>
              <AppText variant="caption" color="#64748B" numberOfLines={1}>
                {user.email || user.phone || 'Customer Profile'} · ID {effectiveOnboardingId || activeApplicationId || '—'}
              </AppText>
            </View>
            <Icon name="chevronRight" size={18} color="#64748B" />
          </Pressable>
        </>
      ) : null}

      {activeSection === 'APPLICATION' ? (
        <>
          {pendingInvitationAcceptance ? (
            <Card style={styles.mainCard}>
              <SectionTitle
                title="Verify your email"
                subtitle={`A verification code is required before accepting this invitation. We sent it to ${user.email}.`}
                icon="shield"
              />
              {emailOtpError ? (
                <View style={styles.errorBox}>
                  <AppText variant="caption" color={colors.error}>{emailOtpError}</AppText>
                </View>
              ) : null}
              {emailOtpSent && !emailOtpVerified ? (
                <>
                  <TextField
                    label="6-digit email verification code"
                    value={emailOtp}
                    onChangeText={value => setEmailOtp(value.replace(/\D/g, '').slice(0, 6))}
                    keyboardType="number-pad"
                    maxLength={6}
                    placeholder="Enter code"
                    autoComplete="one-time-code"
                  />
                  <Button
                    label="Verify email & continue"
                    onPress={handleVerifyEmailAndContinue}
                    loading={verifyingEmailOtp}
                    disabled={verifyingEmailOtp || sendingEmailOtp}
                  />
                </>
              ) : null}
              {emailOtpVerified ? (
                <Button
                  label="Retry invitation acceptance"
                  onPress={handleRetryInvitationAcceptance}
                  loading={verifyingEmailOtp}
                  disabled={verifyingEmailOtp}
                />
              ) : (
                <Button
                  label={emailOtpSent ? 'Resend verification code' : 'Send verification code'}
                  variant="outline"
                  onPress={() => {
                    if (emailOtpSent) {
                      handleResendEmailOtp();
                    } else {
                      beginEmailVerification(pendingInvitationAcceptance);
                    }
                  }}
                  loading={sendingEmailOtp}
                  disabled={sendingEmailOtp || verifyingEmailOtp}
                />
              )}
              {invitationError ? (
                <View style={styles.errorBox}>
                  <AppText variant="caption" color={colors.error}>{invitationError}</AppText>
                </View>
              ) : null}
            </Card>
          ) : null}
          {/* Validated Deep-Link / Notification Invitation Preview */}
          {validatedTokenPreview && !selectedInvitation ? (
            <Card style={[styles.mainCard, { borderColor: '#2563EB', borderWidth: 1.5, backgroundColor: '#F8FAFC' }]}>
              <SectionTitle title="Invitation Link" subtitle="Review invitation details before accepting" icon="inbox" />
              {validatedTokenLoading ? (
                <AppText variant="caption" color={colors.muted}>Validating invitation token…</AppText>
              ) : validatedTokenError ? (
                <View style={styles.errorBox}>
                  <AppText variant="caption" color={colors.error}>{validatedTokenError}</AppText>
                </View>
              ) : validatedTokenPreview.invitation ? (() => {
                const inv = validatedTokenPreview.invitation!;
                const isExpired = inv.status.toUpperCase() === 'EXPIRED' || (!!inv.expiresAt && !Number.isNaN(Date.parse(inv.expiresAt)) && Date.parse(inv.expiresAt) < Date.now());
                return (
                  <View style={{ gap: 6 }}>
                    <AppText variant="label" color={colors.ink}>
                      {inv.propertyTitle || `Property #${inv.propertyId}`} ({inv.propertyType || 'RENT'})
                    </AppText>
                    {inv.propertyLocation ? (
                      <AppText variant="caption" color={colors.muted}>{inv.propertyLocation}</AppText>
                    ) : null}
                    <AppText variant="caption" color={colors.muted}>
                      Ref: {inv.invitationReference}
                      {inv.expiresAt ? ` · Expires ${inv.expiresAt.slice(0, 10)}` : ''}
                    </AppText>
                    {inv.message ? (
                      <AppText variant="caption" color={colors.body}>"{inv.message}"</AppText>
                    ) : null}
                    {isExpired ? (
                      <AppText variant="caption" color={colors.error} style={{ fontWeight: '700' }}>
                        This invitation has expired.
                      </AppText>
                    ) : null}
                    <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
                      <Button
                        label="Accept Invitation"
                        onPress={() => handleAcceptInvitationToken(validatedTokenPreview.token)}
                        loading={!!pendingInvitationAcceptance}
                        disabled={isExpired || !!pendingInvitationAcceptance}
                        style={{ flex: 1 }}
                      />
                      <Button
                        label="Dismiss"
                        variant="outline"
                        fullWidth={false}
                        onPress={() => setValidatedTokenPreview(null)}
                      />
                    </View>
                  </View>
                );
              })() : (
                <Button
                  label="Accept Invitation"
                  onPress={() => handleAcceptInvitationToken(validatedTokenPreview.token)}
                />
              )}
            </Card>
          ) : null}

          {errors.invitations ? (
            <View style={styles.errorBox}>
              <AppText variant="caption" color={colors.error}>{errors.invitations}</AppText>
              <Button label="Retry" variant="outline" onPress={handleRefresh} fullWidth={false} style={styles.smallButton} />
            </View>
          ) : null}

          {/* Pending Invitations Banner (API 5 & 6) */}
          {!selectedInvitation && sentInvitationGroups.length > 0 ? (
            <Card style={[styles.mainCard, { borderColor: '#F59E0B', borderWidth: 1.5, backgroundColor: '#FFFBEB' }]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginBottom: spacing.xs }}>
                <Icon name="bell" size={18} color="#D97706" />
                <AppText variant="label" style={{ color: '#92400E', fontWeight: '800' }}>
                  Property Application Invitation
                </AppText>
              </View>
              <AppText variant="caption" color="#78350F" style={{ marginBottom: spacing.sm }}>
                You have received an official invitation from property management to apply for a verified rental property.
              </AppText>
              {sentInvitationGroups.map(group => {
                const invitation = group.primary;
                const invExpired =
                  invitation.status.toUpperCase() === 'EXPIRED' ||
                  (!!invitation.expiresAt &&
                    !Number.isNaN(Date.parse(invitation.expiresAt)) &&
                    Date.parse(invitation.expiresAt) < Date.now());
                const invPrice =
                  invitation.propertyType === 'LEASE'
                    ? invitation.leaseAmount ?? invitation.monthlyRent
                    : invitation.monthlyRent ?? invitation.leaseAmount;
                return (
                  <View key={`invitation-property-${group.key}`} style={{ backgroundColor: '#FFFFFF', padding: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: '#FDE68A', marginBottom: spacing.sm }}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4, gap: 6, flexWrap: 'wrap' }}>
                      <AppText variant="label" color={colors.ink}>
                        Ref: {invitation.invitationReference}
                      </AppText>
                      <View style={{ backgroundColor: '#EFF6FF', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 12 }}>
                        <AppText variant="caption" color="#2563EB" style={{ fontWeight: '700' }}>
                          {invitation.propertyType || 'RENT'} • ID {invitation.propertyId}
                        </AppText>
                      </View>
                    </View>
                    {invitation.propertyTitle || invitation.propertyLocation || invPrice ? (
                      <View style={{ marginBottom: spacing.xs, gap: 2 }}>
                        {invitation.propertyTitle ? (
                          <AppText variant="caption" color={colors.ink} style={{ fontWeight: '700' }}>
                            {invitation.propertyTitle}
                            {invPrice ? ` · ₹${invPrice.toLocaleString('en-IN')}` : ''}
                          </AppText>
                        ) : null}
                        {invitation.propertyLocation ? (
                          <AppText variant="caption" color={colors.muted}>
                            {invitation.propertyLocation}
                          </AppText>
                        ) : null}
                      </View>
                    ) : null}
                    {invitation.expiresAt ? (
                      <AppText variant="caption" color={invExpired ? colors.error : '#92400E'} style={{ marginBottom: spacing.xs, fontWeight: '600' }}>
                        {invExpired
                          ? `Expired on ${invitation.expiresAt.slice(0, 10)}`
                          : `Expires: ${invitation.expiresAt.slice(0, 10)}`}
                      </AppText>
                    ) : null}
                    {group.invitations.length > 1 ? (
                      <AppText variant="caption" color={colors.muted} style={{ marginBottom: spacing.sm }}>
                        {group.invitations.length} invitations are for this property ({group.invitations.map(item => item.invitationReference).join(', ')}). Continuing with the latest: {invitation.invitationReference}.
                      </AppText>
                    ) : null}
                    {invitation.message ? (
                      <AppText variant="caption" color={colors.muted} style={{ marginBottom: spacing.sm }}>
                        "{invitation.message}"
                      </AppText>
                    ) : null}
                    {invitationError && !pendingInvitationAcceptance ? (
                      <AppText variant="caption" color={colors.error} style={{ marginBottom: spacing.sm }}>
                        {invitationError}
                      </AppText>
                    ) : null}
                    <Button
                      label={invExpired ? 'Invitation Expired' : 'Accept Invitation & Apply'}
                      onPress={() => handleAcceptInvitation(invitation)}
                      loading={acceptingInvitationId === invitation.invitationId}
                      disabled={invExpired || !!acceptingInvitationId || !!pendingInvitationAcceptance}
                    />
                  </View>
                );
              })}
            </Card>
          ) : null}

          <Card style={[styles.mainCard, selectedInvitation && { display: 'none' }]}>
            <SectionTitle title="My Application" subtitle="Your submitted tenant applications" icon="fileText" />
            {applications.length > 1 ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.applicationTabs}>
                {applications.map((record, index) => {
                  const id = getValue(record, ['applicationId', 'id']);
                  if (!id) return null;
                  const selected = id === activeApplicationId;
                  const st = getValue(record, ['status', 'applicationStatus']);
                  const propType = getValue(record, ['propertyType', 'listingType']);
                  return (
                    <Pressable
                      key={`${id}-${index}`}
                      onPress={() => handleSelectApplication(id)}
                      style={[
                        styles.applicationTab,
                        selected && { backgroundColor: '#17365D', borderColor: '#17365D' },
                      ]}
                      accessibilityRole="button"
                      accessibilityState={{ selected }}>
                      <AppText
                        variant="caption"
                        color={selected ? '#FFFFFF' : '#17365D'}
                        style={{ fontWeight: selected ? '800' : '700' }}>
                        {`App #${id}${propType ? ` · ${propType.toUpperCase()}` : ''}${st ? ` · ${humanizeKey(st)}` : ''}`}
                      </AppText>
                    </Pressable>
                  );
                })}
              </ScrollView>
            ) : null}
            {errors.application ? (
              <View style={styles.errorBox}>
                <AppText variant="caption" color={colors.error}>{errors.application}</AppText>
                <Button label="Retry" variant="outline" onPress={handleRefresh} fullWidth={false} style={styles.smallButton} />
              </View>
            ) : loading && application === null ? (
              <AppText variant="caption" color={colors.muted} style={styles.message}>Loading your application…</AppText>
            ) : applicationRecord ? (
              <View style={styles.onboardingContent}>
                {applicationStatus ? (
                  <View style={styles.statusBadge}>
                    <AppText variant="caption" color={colors.primary} style={styles.statusText}>{humanizeKey(applicationStatus)}</AppText>
                  </View>
                ) : null}
                {getValue(applicationRecord, ['customerMessage']) ? (
                  <View style={[styles.noticeBox, { backgroundColor: '#EFF6FF', borderColor: '#BFDBFE', marginVertical: spacing.sm }]}>
                    <Icon name="fileText" size={16} color="#2563EB" />
                    <AppText variant="caption" color="#1E40AF" style={{ flex: 1, fontWeight: '600' }}>
                      {getValue(applicationRecord, ['customerMessage'])}
                    </AppText>
                  </View>
                ) : null}
                {getValue(applicationRecord, ['rejectionReason']) ? (
                  <View style={[styles.noticeBox, { backgroundColor: '#FEE2E2', borderColor: '#FECACA', marginVertical: spacing.sm }]}>
                    <Icon name="alert" size={16} color="#DC2626" />
                    <View style={{ flex: 1 }}>
                      <AppText variant="caption" style={{ fontWeight: '700', color: '#991B1B' }}>
                        Rejection Reason
                      </AppText>
                      <AppText variant="caption" color="#7F1D1D">
                        {getValue(applicationRecord, ['rejectionReason'])}
                      </AppText>
                    </View>
                  </View>
                ) : null}
                <DataFields record={applicationRecord} />

                {/* Admin Verification Flags */}
                {(getValue(applicationRecord, ['identityVerified']) !== undefined ||
                  getValue(applicationRecord, ['addressVerified']) !== undefined ||
                  getValue(applicationRecord, ['incomeVerified']) !== undefined ||
                  getValue(applicationRecord, ['employmentVerified']) !== undefined) ? (
                  <View style={[styles.noticeBox, { flexDirection: 'column', alignItems: 'stretch', backgroundColor: '#F8FAFC', marginVertical: spacing.sm }]}>
                    <AppText variant="caption" style={{ fontWeight: '700', color: colors.ink, marginBottom: 4 }}>
                      Verification Status
                    </AppText>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                      {[
                        { label: 'Identity', verified: getValue(applicationRecord, ['identityVerified']) === 'true' || getValue(applicationRecord, ['identityVerified']) === '1' || (applicationRecord.identityVerified === true) },
                        { label: 'Address', verified: getValue(applicationRecord, ['addressVerified']) === 'true' || getValue(applicationRecord, ['addressVerified']) === '1' || (applicationRecord.addressVerified === true) },
                        { label: 'Income', verified: getValue(applicationRecord, ['incomeVerified']) === 'true' || getValue(applicationRecord, ['incomeVerified']) === '1' || (applicationRecord.incomeVerified === true) },
                        { label: 'Employment', verified: getValue(applicationRecord, ['employmentVerified']) === 'true' || getValue(applicationRecord, ['employmentVerified']) === '1' || (applicationRecord.employmentVerified === true) },
                      ].map((item, idx) => (
                        <View key={`flag-${idx}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: item.verified ? '#FDF2F2' : '#F1F5F9', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 12 }}>
                          <Icon name={item.verified ? 'check' : 'clock'} size={12} color={item.verified ? '#940106' : '#64748B'} />
                          <AppText variant="caption" style={{ fontSize: 11, fontWeight: '700', color: item.verified ? '#940106' : '#64748B' }}>
                            {item.label}: {item.verified ? 'Verified' : 'Pending'}
                          </AppText>
                        </View>
                      ))}
                    </View>
                  </View>
                ) : null}

                {canWithdraw ? (
                  <Button
                    label="Withdraw application"
                    variant="outline"
                    onPress={() => handleWithdrawApplication(activeApplicationId)}
                    disabled={loading}
                  />
                ) : null}
              </View>
            ) : (
              <View style={styles.emptyState}>
                <Icon name="fileText" size={26} color={colors.muted} />
                <AppText variant="label" color={colors.ink} align="center" style={styles.emptyTitle}>
                  {user.applicationId ? 'No application details returned' : 'No applications yet'}
                </AppText>
                <AppText variant="caption" color={colors.muted} align="center" style={styles.emptyDescription}>
                  {user.applicationId
                    ? 'Your application could not be loaded. Pull down to retry.'
                    : 'Your submitted tenant applications will appear here.'}
                </AppText>
              </View>
            )}
            {applications.length > 0 && !selectedInvitation && !showNewApplication ? (
              <Button
                label="Apply for another property"
                variant="outline"
                onPress={() => {
                  setShowNewApplication(true);
                  handleOpenPropertySearch();
                }}
              />
            ) : null}
          </Card>

          {(selectedInvitation || applications.length === 0 || showNewApplication) ? (
            <Card style={styles.mainCard}>
              <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}>
                <View style={{ flex: 1 }}>
                  <SectionTitle
                    title={selectedInvitation ? 'Tenant application' : 'Apply for a property'}
                    subtitle={selectedInvitation
                      ? 'Complete your application using this property invitation'
                      : 'Submit a tenant application'}
                    icon="fileText"
                  />
                </View>
                {(selectedInvitation || showNewApplication) ? (
                  <Button
                    label="Cancel"
                    variant="ghost"
                    fullWidth={false}
                    onPress={() => {
                      setSelectedInvitation(null);
                      setShowNewApplication(false);
                    }}
                  />
                ) : null}
              </View>
              {!selectedInvitation ? (
                <Button
                  label={propertySearchOpen ? 'Close property search' : 'Search property'}
                  variant="outline"
                  onPress={() => {
                    if (propertySearchOpen) {
                      setPropertySearchOpen(false);
                    } else {
                      handleOpenPropertySearch();
                    }
                  }}
                  loading={propertySearchLoading}
                  style={styles.searchPropertyButton}
                />
              ) : null}
              {selectedInvitation ? (
                <View style={styles.formSection}>
                  <SectionTitle title="Application details" subtitle="Invitation-linked property" icon="fileText" />
                  <View style={styles.invitationDetails}>
                    <AppText variant="caption" color={colors.muted}>Property type</AppText>
                    <AppText variant="label" color={colors.ink}>{selectedInvitation.propertyType || 'RENT'}</AppText>
                    <AppText variant="caption" color={colors.muted}>Application source</AppText>
                    <AppText variant="label" color={colors.ink}>Application invitation</AppText>
                  </View>
                  <SectionTitle title="Contact details" subtitle="Your account contact information" icon="shield" />
                  <View style={styles.invitationDetails}>
                    <AppText variant="caption" color={colors.muted}>Email address</AppText>
                    <AppText variant="label" color={colors.ink}>{user.email || 'Not provided'}</AppText>
                    <AppText variant="caption" color={colors.muted}>Phone number</AppText>
                    <AppText variant="label" color={colors.ink}>{user.phone || 'Not provided'}</AppText>
                  </View>
                </View>
              ) : null}
              {selectedInvitation ? (
                <View style={[styles.selectedProperty, { backgroundColor: '#FDF2F2', borderColor: '#940106', borderWidth: 1 }]}>
                  <Icon name="check" size={18} color="#940106" />
                  <View style={{ flex: 1 }}>
                    <AppText variant="caption" style={{ fontWeight: '800', color: '#940106' }}>
                      Applying via Invitation: {selectedInvitation.invitationReference}
                    </AppText>
                    <AppText variant="caption" color="#940106">
                      Property: {selectedInvitation.propertyType || 'RENT'} • ID {selectedInvitation.propertyId}
                    </AppText>
                  </View>
                </View>
              ) : null}
              {errors.feedback ? (
                <View style={styles.errorBox}>
                  <AppText variant="caption" color={colors.error}>
                    Could not load your site-visit feedback links: {errors.feedback}
                  </AppText>
                  <Button
                    label="Retry"
                    variant="outline"
                    onPress={handleRefresh}
                    fullWidth={false}
                    style={styles.smallButton}
                  />
                </View>
              ) : null}
              {!selectedInvitation && !selectedVisitFeedbackToken ? (
                <View style={styles.accountNotice}>
                  <Icon name="alert" size={18} color={colors.warning} />
                  <AppText variant="caption" color={colors.body} style={styles.accountNoticeText}>
                    To apply, open and accept a property invitation or use a property with a site-visit feedback link.
                  </AppText>
                </View>
              ) : null}

              {applicationPropertyKey ? (
                <View style={styles.selectedProperty}>
                  <Icon name="check" size={18} color={colors.primary} />
                  <AppText variant="caption" color={colors.body} style={styles.selectedPropertyText}>
                    {(() => {
                      const selected = availableProperties.find(property =>
                        `${property.listingType === 'LEASE' ? 'LEASE' : 'RENT'}:${property.id}` === applicationPropertyKey,
                      );
                      return selected
                        ? `${selected.aboutProperty || selected.propertyTitle || selected.propertyType || 'Property'} · ${selected.listingType === 'LEASE' ? 'LEASE' : 'RENT'} · ID ${selected.id}`
                        : 'Selected property';
                    })()}
                  </AppText>
                  <Pressable
                    onPress={() => setApplicationPropertyKey('')}
                    accessibilityRole="button"
                    accessibilityLabel="Clear selected property">
                    <Icon name="x" size={18} color={colors.muted} />
                  </Pressable>
                </View>
              ) : null}
              {propertySearchOpen ? (
                <>
                  <TextField
                    label="Search rentals and leases"
                    placeholder="Search by property, area, or city"
                    value={propertySearch}
                    onChangeText={setPropertySearch}
                    autoCapitalize="none"
                  />
                  {propertySearchLoading ? (
                    <AppText variant="caption" color={colors.muted} style={styles.message}>Loading properties and your visit bookings…</AppText>
                  ) : null}
                  {errors.properties ? (
                    <View style={styles.errorBox}>
                      <AppText variant="caption" color={colors.error}>{errors.properties}</AppText>
                      <Button label="Search again" variant="outline" onPress={handleOpenPropertySearch} fullWidth={false} style={styles.smallButton} />
                    </View>
                  ) : null}
                  {errors.visits ? (
                    <View style={styles.errorBox}>
                      <AppText variant="caption" color={colors.error}>
                        {`Your site-visit bookings couldn't be loaded: ${errors.visits}`}
                      </AppText>
                      <Button
                        label="Retry visits"
                        variant="outline"
                        onPress={() => handleOpenPropertySearch(true)}
                        fullWidth={false}
                        style={styles.smallButton}
                      />
                    </View>
                  ) : null}
                  {!propertySearchLoading && !errors.properties && availableProperties.length === 0 ? (
                    <AppText variant="caption" color={colors.muted} style={styles.message}>No rental or lease properties are currently available.</AppText>
                  ) : null}
                  {!propertySearchLoading && availableProperties.length > 0 && filteredProperties.length === 0 ? (
                    <AppText variant="caption" color={colors.muted} style={styles.message}>No properties match your search.</AppText>
                  ) : null}
                  {!propertySearchLoading && filteredProperties.length > 0 ? (
                    <View style={styles.propertyOptions}>
                      {filteredProperties.slice(0, 20).map(property => {
                        const id = String(property.id);
                        const type = property.listingType === 'LEASE' ? 'LEASE' : 'RENT';
                        const propertyKey = `${type}:${id}`;
                        const selected = applicationPropertyKey === propertyKey;
                        const title = property.aboutProperty || property.propertyTitle || property.bedroomType || property.propertyType || 'Rental property';
                        const location = [property.area, property.city].filter(Boolean).join(', ');
                        const matchingVisits = propertyVisits.filter(visit =>
                          String(visit.propertyId) === id
                          && visit.propertyType?.toUpperCase() === type,
                        );
                        return (
                          <Pressable
                            key={propertyKey}
                            onPress={() => setApplicationPropertyKey(propertyKey)}
                            style={[styles.propertyOption, selected && styles.propertyOptionSelected]}
                            accessibilityRole="button"
                            accessibilityState={{ selected }}
                            accessibilityLabel={`${type}, ${title}${location ? `, ${location}` : ''}`}>
                            <View style={styles.propertyOptionHeader}>
                              <AppText variant="caption" color={colors.primary} style={styles.propertyKind}>{type}</AppText>
                              {selected ? <Icon name="check" size={17} color={colors.primary} /> : null}
                            </View>
                            <AppText variant="label" color={colors.ink}>{title}</AppText>
                            {location ? <AppText variant="caption" color={colors.muted}>{location}</AppText> : null}
                            {matchingVisits.length > 0 ? (
                              <View style={styles.visitInfo}>
                                <Icon name="calendar" size={15} color={colors.ink} />
                                <AppText variant="caption" color={colors.ink} style={styles.visitInfoText}>
                                  {matchingVisits.map(visit =>
                                    `Visit ${visit.status || 'booked'}${visit.preferredVisitDate ? ` · ${visit.preferredVisitDate}` : ''}`,
                                  ).join(' / ')}
                                </AppText>
                              </View>
                            ) : null}
                          </Pressable>
                        );
                      })}
                      {filteredProperties.length > 20 ? (
                        <AppText variant="caption" color={colors.muted}>
                          Showing 20 matches. Refine your search to find another property.
                        </AppText>
                      ) : null}
                    </View>
                  ) : null}
                </>
              ) : null}
              <View style={styles.formSection}>
                <SectionTitle title="Stay details" subtitle="Tell us about your planned stay" icon="calendar" />
                <TextField
                  label="Intended move-in date"
                  placeholder="YYYY-MM-DD"
                  pickerMode="date"
                  minDate={new Date()}
                  value={moveInDate}
                  onChangeText={setMoveInDate}
                  keyboardType="numbers-and-punctuation"
                  required
                />
                <TextField
                  label="Expected duration"
                  placeholder="For example: 12 months"
                  value={expectedDuration}
                  onChangeText={setExpectedDuration}
                  required
                />
                <AppText variant="caption" color={colors.body} style={{ fontWeight: '600', marginBottom: 4 }}>
                  Preferred for
                </AppText>
                <View style={styles.categoryPillsWrap}>
                  {(['FAMILY', 'BOYS', 'GIRLS'] as const).map(option => (
                    <Pressable
                      key={option}
                      onPress={() => setPreferredFor(option)}
                      style={[styles.categoryPill, preferredFor === option && styles.categoryPillActive]}>
                      <AppText variant="caption" color={preferredFor === option ? colors.white : colors.body} style={{ fontWeight: '700' }}>
                        {humanizeKey(option)}
                      </AppText>
                    </Pressable>
                  ))}
                </View>
                <TextField
                  label="Required amenities"
                  placeholder="e.g. Parking, lift, power backup"
                  value={requiredAmenities}
                  onChangeText={setRequiredAmenities}
                />
              </View>
              <View style={styles.occupantFields}>
                <TextField
                  label="Adults"
                  value={numberOfAdults}
                  onChangeText={setNumberOfAdults}
                  keyboardType="number-pad"
                  required
                  style={styles.occupantInput}
                />
                <TextField
                  label="Children"
                  value={numberOfChildren}
                  onChangeText={setNumberOfChildren}
                  keyboardType="number-pad"
                  style={styles.occupantInput}
                />
              </View>
              <AppText variant="caption" color={colors.muted} style={styles.message}>
                Total occupants: {Number(numberOfAdults || 0) + Number(numberOfChildren || 0)}
              </AppText>
              <View style={styles.formSection}>
                <SectionTitle title="Current address" subtitle="Where you currently live" icon="inbox" />
                <TextField
                  label="Address"
                  value={currentAddress}
                  onChangeText={setCurrentAddress}
                />
                <TextField
                  label="Locality"
                  placeholder="Area or neighbourhood"
                  value={currentLocality}
                  onChangeText={setCurrentLocality}
                />
                <TextField label="City" value={currentCity} onChangeText={setCurrentCity} />
                <TextField label="State" value={currentState} onChangeText={setCurrentState} />
                <TextField
                  label="PIN code"
                  placeholder="6-digit PIN code"
                  keyboardType="number-pad"
                  maxLength={6}
                  value={currentPincode}
                  onChangeText={t => setCurrentPincode(t.replace(/\D/g, '').slice(0, 6))}
                  error={
                    currentPincode.length > 0 && currentPincode.length < 6
                      ? 'PIN code must be exactly 6 numeric digits'
                      : undefined
                  }
                />
              </View>
              <View style={styles.formSection}>
                <SectionTitle title="Employment details" subtitle="Income and employment information" icon="fileText" />
                <AppText variant="caption" color={colors.body} style={{ fontWeight: '600', marginBottom: 4 }}>
                  Employment status
                </AppText>
                <View style={styles.categoryPillsWrap}>
                  {(['EMPLOYED', 'SELF_EMPLOYED', 'BUSINESS', 'STUDENT', 'OTHER'] as const).map(option => (
                    <Pressable
                      key={option}
                      onPress={() => setEmploymentStatus(option)}
                      style={[styles.categoryPill, employmentStatus === option && styles.categoryPillActive]}>
                      <AppText variant="caption" color={employmentStatus === option ? colors.white : colors.body} style={{ fontWeight: '700' }}>
                        {humanizeKey(option)}
                      </AppText>
                    </Pressable>
                  ))}
                </View>
                <TextField
                  label="Company / Business"
                  value={companyOrBusinessName}
                  onChangeText={setCompanyOrBusinessName}
                />
                <TextField
                  label="Occupation / Designation"
                  value={occupationOrDesignation}
                  onChangeText={setOccupationOrDesignation}
                />
                <TextField
                  label="Monthly income range"
                  placeholder="e.g. ₹50,000–75,000"
                  value={monthlyIncomeRange}
                  onChangeText={setMonthlyIncomeRange}
                />
              </View>
              {selectedInvitation ? (
                <View style={styles.formSection}>
                  <SectionTitle title="Contact preferences" subtitle="How should we contact you?" icon="shield" />
                  <AppText variant="caption" color={colors.body} style={{ fontWeight: '600', marginBottom: 4 }}>
                    Preferred contact method
                  </AppText>
                  <View style={styles.categoryPillsWrap}>
                    {(['PHONE', 'EMAIL', 'SMS', 'WHATSAPP'] as const).map(option => (
                      <Pressable
                        key={option}
                        onPress={() => setPreferredContactMethod(option)}
                        style={[styles.categoryPill, preferredContactMethod === option && styles.categoryPillActive]}>
                        <AppText variant="caption" color={preferredContactMethod === option ? colors.white : colors.body} style={{ fontWeight: '700' }}>
                          {humanizeKey(option)}
                        </AppText>
                      </Pressable>
                    ))}
                  </View>
                  <TextField
                    label="Alternate contact number"
                    placeholder="10-digit mobile number"
                    keyboardType="phone-pad"
                    maxLength={10}
                    value={alternateContactNumber}
                    onChangeText={t => setAlternateContactNumber(t.replace(/\D/g, '').slice(0, 10))}
                    error={
                      alternateContactNumber.length > 0 && !/^[6-9]\d{9}$/.test(alternateContactNumber)
                        ? 'Enter a valid 10-digit Indian mobile number'
                        : undefined
                    }
                  />
                </View>
              ) : null}
              <TextField
                label="Additional information"
                placeholder="Notes for the property team (optional)"
                value={customerMessage}
                onChangeText={setCustomerMessage}
                multiline
              />
              <Pressable
                onPress={() => setPrivacyConsentAccepted(value => !value)}
                style={styles.consentRow}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: privacyConsentAccepted }}>
                <View style={[styles.checkbox, privacyConsentAccepted && styles.checkboxActive]}>
                  {privacyConsentAccepted ? <Icon name="check" size={14} color={colors.white} /> : null}
                </View>
                <AppText variant="caption" color={colors.body} style={styles.consentText}>
                  I accept the Privacy Policy (version 1.0).
                </AppText>
              </Pressable>
              <Pressable
                onPress={() => nav.navigate('Legal', { doc: 'privacy-policy' })}
                style={styles.privacyLink}
                accessibilityRole="button">
                <AppText variant="caption" color={colors.primary}>Read Privacy Policy</AppText>
              </Pressable>
              <Pressable
                onPress={() => setAccuracyDeclarationAccepted(value => !value)}
                style={styles.consentRow}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: accuracyDeclarationAccepted }}>
                <View style={[styles.checkbox, accuracyDeclarationAccepted && styles.checkboxActive]}>
                  {accuracyDeclarationAccepted ? <Icon name="check" size={14} color={colors.white} /> : null}
                </View>
                <AppText variant="caption" color={colors.body} style={styles.consentText}>
                  I confirm the information in this application is accurate.
                </AppText>
              </Pressable>
              <Button
                label="Submit tenant application"
                onPress={handleSubmitApplication}
                loading={submittingApplication}
                disabled={
                  submittingApplication ||
                  loading ||
                  propertySearchLoading ||
                  (!selectedInvitation && !applicationPropertyKey) ||
                  !canSubmitLinkedApplication
                }
              />
            </Card>
          ) : null}

        </>
      ) : null}

      {activeSection === 'KYC' ? (
        !activeApplicationId ? (
          <Card style={styles.mainCard}>
            <SectionTitle title="Documents / KYC locked" subtitle="Submit a tenant application to begin KYC" icon="shield" />
            <View style={styles.kycLocked}>
              <Icon name="shield" size={28} color={colors.muted} />
              <AppText variant="label" color={colors.ink} align="center">Submit a tenant application first</AppText>
              <AppText variant="caption" color={colors.muted} align="center">
                You can view this section after your application has been submitted.
              </AppText>
              <Button label="Go to My Application" onPress={() => setActiveSection('APPLICATION')} />
            </View>
          </Card>
        ) : (
          <Card style={styles.mainCard}>
            <SectionTitle title="Documents / KYC" subtitle="Uploaded documents and verification status" icon="inbox" />
            {kycSummary ? (() => {
              const summaryRec = isRecord(unwrap(kycSummary)) ? (unwrap(kycSummary) as DataRecord) : {};
              const overallStatus = getKycSummaryStatus(summaryRec);
              return overallStatus ? (
                <View style={[styles.noticeBox, { backgroundColor: '#F8FAFC', borderColor: '#CBD5E1' }]}>
                  <Icon name="shield" size={16} color={colors.primary} />
                  <AppText variant="caption" color={colors.ink} style={{ flex: 1, fontWeight: '700' }}>
                    Overall KYC Status: {humanizeKey(overallStatus)}
                  </AppText>
                </View>
              ) : null;
            })() : null}
            {errors.documents ? (
              <View style={styles.errorBox}>
                <AppText variant="caption" color={colors.error}>{errors.documents}</AppText>
                <Button label="Retry" variant="outline" onPress={handleRefresh} fullWidth={false} style={styles.smallButton} />
              </View>
            ) : (
              <RecordList
                records={documentRecords}
                emptyTitle={loading ? 'Loading uploaded documents…' : activeApplicationId ? 'No documents uploaded yet' : 'Submit an application to upload KYC documents'}
                onDownload={handleDownloadDocument}
                downloadingId={downloadingDocumentId}
                onResubmit={applicationApproved ? handleResubmitKyc : undefined}
                resubmittingId={resubmittingDocId}
              />
            )}
            {applicationApproved ? (
              <>
                <View style={styles.sectionDivider} />
                <SectionTitle title="Upload document" subtitle="Choose a document type and attach a file" icon="fileText" />
                <AppText variant="caption" color={colors.muted} style={styles.message}>Accepted: PDF, JPEG, or PNG up to 5 MB.</AppText>
                {errors.kycRequests ? (
                  <View style={styles.errorBox}>
                    <AppText variant="caption" color={colors.error}>
                      Requested document types could not be loaded: {errors.kycRequests}
                    </AppText>
                    <Button label="Retry" variant="outline" onPress={handleRefresh} fullWidth={false} style={styles.smallButton} />
                  </View>
                ) : requestedKycTypes.length === 0 ? (
                  <View style={[styles.kycLocked, { marginBottom: spacing.sm }]}>
                    <Icon name="clock" size={22} color={colors.warning} />
                    <AppText variant="label" color={colors.ink} align="center">
                      No OPEN KYC request found
                    </AppText>
                    <AppText variant="caption" color={colors.muted} align="center">
                      Property management must send an OPEN KYC request for specific document types before you can upload documents here.
                    </AppText>
                    <Button label="Refresh KYC requests" variant="outline" onPress={handleRefresh} loading={refreshing} fullWidth={false} />
                  </View>
                ) : null}
                {requestedKycTypes.length > 0 ? (
                  <>
                    <View style={styles.documentTypes}>
                      {kycDocumentTypes.map(option => {
                        const selected = documentType === option.value;
                        return (
                          <Pressable
                            key={option.value}
                            onPress={() => setDocumentType(option.value)}
                            style={[styles.documentType, selected && styles.documentTypeSelected]}
                            accessibilityRole="button"
                            accessibilityState={{ selected }}>
                            <AppText variant="caption" color={selected ? colors.primary : colors.body}>
                              {option.label}
                            </AppText>
                          </Pressable>
                        );
                      })}
                    </View>
                    <Pressable
                      style={styles.pickFile}
                      onPress={handlePickDocument}
                      accessibilityRole="button"
                      accessibilityLabel="Choose a KYC document file">
                      {selectedFile?.uri && selectedFile.type.startsWith('image/') ? (
                        <Image source={{ uri: selectedFile.uri }} style={styles.preview} />
                      ) : (
                        <View style={styles.pickIcon}><Icon name="fileText" size={22} color={colors.primary} /></View>
                      )}
                      <View style={styles.pickText}>
                        <AppText variant="label" color={colors.ink}>{selectedFile?.name || 'Choose document file'}</AppText>
                        <AppText variant="caption" color={colors.muted}>PDF, JPEG, or PNG · max 5 MB</AppText>
                      </View>
                      <Icon name="chevronRight" size={18} color={colors.primary} />
                    </Pressable>
                    <Button
                      label="Upload Document"
                      onPress={handleUpload}
                      loading={uploading}
                      disabled={uploading || loading || !activeApplicationId || !documentType || !selectedFile}
                    />
                  </>
                ) : null}
              </>
            ) : (
              <View style={[styles.kycLocked, { marginTop: spacing.md }]}>
                <Icon name="shield" size={24} color={colors.warning} />
                <AppText variant="label" color={colors.ink} align="center">
                  {applicationStatus ? `Application ${humanizeKey(applicationStatus)}` : 'Application approval required'}
                </AppText>
                <AppText variant="caption" color={colors.muted} align="center">
                  Your application must be approved by property management before you can upload or resubmit KYC documents. Refresh this page after you receive an approval update.
                </AppText>
                <Button label="Refresh application status" variant="outline" onPress={handleRefresh} loading={refreshing} />
              </View>
            )}
          </Card>
        )
      ) : null}

      {activeSection === 'PROGRESS' ? (
        <Card style={styles.mainCard}>
          <SectionTitle title="Move-In & Key Handover" subtitle="Live move-in readiness, key handover checklist & onboarding progress" icon="layers" />
          {/* 5-Step Progress Tracker: Application -> KYC -> Agreement -> Payments -> Move-In */}
          {(() => {
            const rawStage = String(
              getValue(trackerRecord ?? {}, ['currentStage', 'stage']) ??
              timeline?.currentStage ??
              onboardingStatus ??
              'APPLICATION',
            ).toUpperCase();
            const steps = [
              { key: 'APPLICATION', label: 'Application' },
              { key: 'KYC', label: 'KYC' },
              { key: 'AGREEMENT', label: 'Agreement' },
              { key: 'PAYMENT', label: 'Payments' },
              { key: 'MOVE_IN', label: 'Move-In' },
            ];
            const stageIdx =
              rawStage.includes('COMPLETED') || rawStage.includes('ONBOARDED')
                ? 5
                : rawStage.includes('MOVE') || rawStage.includes('HANDOVER')
                  ? 4
                  : rawStage.includes('PAY')
                    ? 3
                    : rawStage.includes('AGREEMENT')
                      ? 2
                      : rawStage.includes('KYC')
                        ? 1
                        : 0;
            const nextActionText =
              getValue(trackerRecord ?? {}, ['nextAction']) ??
              timeline?.outstandingTasks?.[0];
            return (
              <View style={[styles.recordCard, { backgroundColor: '#F8FAFC', borderColor: '#E2E8F0', marginBottom: 12 }]}>
                <View style={[styles.recordTitleRow, { marginBottom: 8 }]}>
                  <AppText variant="caption" color={colors.muted} style={{ fontWeight: '800', letterSpacing: 0.6 }}>
                    ONBOARDING PROGRESS
                  </AppText>
                  <View style={styles.statusBadge}>
                    <AppText variant="caption" color={colors.primary} style={styles.statusText}>
                      {humanizeKey(rawStage)}
                    </AppText>
                  </View>
                </View>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                  {steps.map((step, idx) => {
                    const completed = idx < stageIdx || stageIdx === 5;
                    const current = idx === stageIdx;
                    return (
                      <View
                        key={step.key}
                        style={{
                          flexGrow: 1,
                          flexBasis: 60,
                          alignItems: 'center',
                          paddingVertical: 8,
                          paddingHorizontal: 4,
                          borderRadius: 10,
                          borderWidth: 1,
                          borderColor: completed ? '#F5C2C4' : current ? colors.primary : '#E2E8F0',
                          backgroundColor: completed ? '#FDF2F2' : current ? colors.primaryLight : colors.white,
                          gap: 4,
                        }}>
                        <View
                          style={{
                            width: 22,
                            height: 22,
                            borderRadius: 11,
                            alignItems: 'center',
                            justifyContent: 'center',
                            backgroundColor: completed ? '#940106' : current ? colors.primary : '#E2E8F0',
                          }}>
                          {completed ? (
                            <Icon name="check" size={12} color={colors.white} />
                          ) : (
                            <AppText variant="caption" color={current ? colors.white : colors.muted} style={{ fontSize: 11, fontWeight: '800' }}>
                              {idx + 1}
                            </AppText>
                          )}
                        </View>
                        <AppText
                          variant="caption"
                          color={completed ? '#940106' : current ? colors.primary : colors.muted}
                          numberOfLines={1}
                          style={{ fontSize: 10.5, fontWeight: '700' }}>
                          {step.label}
                        </AppText>
                      </View>
                    );
                  })}
                </View>
                {nextActionText ? (
                  <View style={[styles.noticeBox, { marginTop: 10, marginBottom: 0, backgroundColor: '#EFF6FF', borderColor: '#BFDBFE' }]}>
                    <Icon name="clock" size={15} color="#2563EB" />
                    <AppText variant="caption" color="#1E40AF" style={{ flex: 1, fontWeight: '700' }}>
                      Next Action: {nextActionText}
                    </AppText>
                  </View>
                ) : null}
              </View>
            );
          })()}
          {moveInStageError ? (
            <View style={styles.errorBox}>
              <AppText variant="caption" color={colors.error}>{moveInStageError}</AppText>
              <Button label="Retry" variant="outline" onPress={loadMoveInStage} fullWidth={false} style={styles.smallButton} />
            </View>
          ) : null}
          {/* Live Move-In Stage Readiness Banner */}
          {moveInStage ? (
            <View
              style={[
                styles.recordCard,
                {
                  borderColor:
                    String(moveInStage.stage || moveInStage.status) === 'READY_FOR_MOVE_IN'
                      ? '#F5C2C4'
                      : String(moveInStage.stage || moveInStage.status) === 'COMPLETED'
                        ? '#93C5FD'
                        : '#FED7AA',
                  backgroundColor:
                    String(moveInStage.stage || moveInStage.status) === 'READY_FOR_MOVE_IN'
                      ? '#FDF2F2'
                      : String(moveInStage.stage || moveInStage.status) === 'COMPLETED'
                        ? '#EFF6FF'
                        : '#FFFBEB',
                  marginBottom: 12,
                },
              ]}>
              <View style={styles.recordTitleRow}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                  <Icon
                    name={
                      String(moveInStage.stage || moveInStage.status) === 'COMPLETED'
                        ? 'check'
                        : String(moveInStage.stage || moveInStage.status) === 'READY_FOR_MOVE_IN'
                          ? 'check'
                          : 'clock'
                    }
                    size={18}
                    color={
                      String(moveInStage.stage || moveInStage.status) === 'READY_FOR_MOVE_IN'
                        ? '#940106'
                        : String(moveInStage.stage || moveInStage.status) === 'COMPLETED'
                          ? '#2563EB'
                          : '#D97706'
                    }
                  />
                  <AppText
                    variant="label"
                    color={
                      String(moveInStage.stage || moveInStage.status) === 'READY_FOR_MOVE_IN'
                        ? '#940106'
                        : String(moveInStage.stage || moveInStage.status) === 'COMPLETED'
                          ? '#1E40AF'
                          : '#92400E'
                    }
                    style={{ fontWeight: '700' }}>
                    Move-In Status: {humanizeKey(String(moveInStage.stage || moveInStage.status || 'PENDING'))}
                  </AppText>
                </View>
                <Button
                  label="Refresh"
                  variant="ghost"
                  fullWidth={false}
                  onPress={loadMoveInStage}
                  loading={moveInStageLoading}
                  disabled={moveInStageLoading}
                />
              </View>
              <AppText
                variant="caption"
                color={
                  String(moveInStage.stage || moveInStage.status) === 'READY_FOR_MOVE_IN'
                    ? '#940106'
                    : String(moveInStage.stage || moveInStage.status) === 'COMPLETED'
                      ? '#1E40AF'
                      : '#92400E'
                }
                style={{ marginTop: 4 }}>
                {String(moveInStage.stage || moveInStage.status) === 'READY_FOR_MOVE_IN' || moveInStage.eligible === true
                  ? 'All payments & agreements complete. Waiting for admin/staff key handover confirmation.'
                  : String(moveInStage.stage || moveInStage.status) === 'COMPLETED'
                    ? 'Physical handover and move-in completed. Welcome home!'
                    : String(moveInStage.message || 'Move-in is locked until your application is approved, agreements are verified, deposit is paid, and first rent/lease payment is cleared.')}
              </AppText>
              {String(moveInStage.stage || moveInStage.status) === 'COMPLETED' ? (
                <View style={{ marginTop: 8, gap: 3 }}>
                  {moveInStage.moveInDate ? (
                    <AppText variant="caption" color="#1E40AF">
                      Move-in date: {String(moveInStage.moveInDate)}
                    </AppText>
                  ) : null}
                  {moveInStage.completedAt ? (
                    <AppText variant="caption" color="#1E40AF">
                      Completed at: {String(moveInStage.completedAt)}
                    </AppText>
                  ) : null}
                  {moveInStage.handoverNotes ? (
                    <AppText variant="caption" color="#1E40AF">
                      Handover notes: {String(moveInStage.handoverNotes)}
                    </AppText>
                  ) : null}
                </View>
              ) : null}
              {Array.isArray(moveInStage.blockedReasons) && moveInStage.blockedReasons.length > 0 ? (
                <View style={{ marginTop: 6 }}>
                  {(moveInStage.blockedReasons as string[]).map((reason, idx) => (
                    <AppText key={idx} variant="caption" color="#B42318" style={{ marginTop: 2 }}>
                      • {reason}
                    </AppText>
                  ))}
                </View>
              ) : null}
            </View>
          ) : null}
          {errors.onboarding ? (
            <View style={styles.errorBox}>
              <AppText variant="caption" color={colors.error}>{errors.onboarding}</AppText>
              <Button label="Retry" variant="outline" onPress={handleRefresh} fullWidth={false} style={styles.smallButton} />
            </View>
          ) : loading && onboarding === null ? (
            <AppText variant="caption" color={colors.muted} style={styles.message}>Loading onboarding progress…</AppText>
          ) : trackerRecord ? (
            <View style={styles.onboardingContent}>
              {onboardingStatus ? (
                <View style={styles.statusBadge}>
                  <AppText variant="caption" color={colors.primary} style={styles.statusText}>{humanizeKey(onboardingStatus)}</AppText>
                </View>
              ) : null}
              <DataFields record={trackerRecord} />
            </View>
          ) : (
            <View style={styles.emptyState}>
              <Icon name="clock" size={24} color={colors.muted} />
              <AppText variant="label" color={colors.ink} align="center" style={styles.emptyTitle}>No progress data returned</AppText>
            </View>
          )}
          <View style={styles.stepsWrap}>
            <View style={styles.recordTitleRow}>
              <AppText variant="caption" color={colors.muted} style={styles.stepsTitle}>ONBOARDING TIMELINE</AppText>
              <Button
                label="Refresh"
                variant="ghost"
                fullWidth={false}
                onPress={loadTimeline}
                loading={timelineLoading}
                disabled={timelineLoading || !effectiveOnboardingId}
              />
            </View>
            {timelineError ? (
              <View style={styles.errorBox}>
                <AppText variant="caption" color={colors.error}>{timelineError}</AppText>
                <AppText variant="caption" color={colors.muted}>
                  Timeline service is unavailable. The application tracker above remains available.
                </AppText>
              </View>
            ) : timelineLoading && !timeline ? (
              <AppText variant="caption" color={colors.muted}>Loading timeline…</AppText>
            ) : timeline ? (
              <>
                <AppText variant="label" color={colors.ink}>
                  Current stage: {humanizeKey(timeline.currentStage)}
                </AppText>
                <AppText variant="caption" color={colors.muted} style={styles.stepsTitle}>
                  OUTSTANDING TASKS
                </AppText>
                {timeline.outstandingTasks.length ? timeline.outstandingTasks.map((task, index) => (
                  <View key={`task-${index}`} style={styles.stepRow}>
                    <Icon name="clock" size={15} color={colors.warning} />
                    <AppText variant="caption" color={colors.body} style={styles.stepText}>{task}</AppText>
                  </View>
                )) : (
                  <AppText variant="caption" color={colors.success}>No outstanding onboarding tasks.</AppText>
                )}
                <AppText variant="caption" color={colors.muted} style={styles.stepsTitle}>HISTORY</AppText>
                {timeline.events.length ? timeline.events.map(event => (
                  <View key={String(event.id)} style={styles.stepRow}>
                    <Icon name="check" size={15} color={colors.primary} />
                    <View style={styles.stepText}>
                      <AppText variant="caption" color={colors.ink}>
                        {humanizeKey(event.stage)} · {humanizeKey(event.action)}
                      </AppText>
                      <AppText variant="caption" color={colors.muted}>
                        {formatTimelineTimestamp(event.createdAt)}
                        {event.status ? ` · ${humanizeKey(event.status)}` : ''}
                      </AppText>
                      {event.message ? (
                        <AppText variant="caption" color={colors.body}>{event.message}</AppText>
                      ) : null}
                    </View>
                  </View>
                )) : (
                  <AppText variant="caption" color={colors.muted}>No timeline events have been recorded.</AppText>
                )}
              </>
            ) : (
              <AppText variant="caption" color={colors.muted}>
                {effectiveOnboardingId ? 'No timeline data returned.' : 'Your onboarding timeline will appear after your application is approved.'}
              </AppText>
            )}
            <View style={styles.handoverSection}>
              <View style={styles.recordTitleRow}>
                <AppText variant="caption" color={colors.muted} style={styles.stepsTitle}>KEY HANDOVER</AppText>
                <Button
                  label="Refresh"
                  variant="ghost"
                  fullWidth={false}
                  onPress={loadKeyHandovers}
                  loading={keyHandoverLoading}
                  disabled={!effectiveOnboardingId || !!acknowledgingHandoverId || keyHandoverLoading}
                />
              </View>
              {keyHandoverError ? (
                <View style={styles.errorBox}>
                  <AppText variant="caption" color={colors.error}>{keyHandoverError}</AppText>
                  <AppText variant="caption" color={colors.muted}>
                    Key handover status is unavailable; contact property management if you are expecting a handover.
                  </AppText>
                </View>
              ) : keyHandoverLoading ? (
                <AppText variant="caption" color={colors.muted}>Loading key handovers…</AppText>
              ) : keyHandovers.length ? keyHandovers.map(handover => {
                const status = String(handover.status ?? '').toUpperCase();
                const needsAcknowledgement = [
                  'PENDING',
                  'PENDING_TENANT_ACKNOWLEDGEMENT',
                  'AWAITING_TENANT_ACK',
                ].includes(status);
                return (
                  <View key={String(handover.id)} style={styles.recordCard}>
                    <AppText variant="label" color={colors.ink}>
                      Handover {String(handover.id)} · {humanizeKey(status)}
                    </AppText>
                    <AppText variant="caption" color={colors.muted}>
                      Recorded {formatTimelineTimestamp(handover.createdAt)}
                    </AppText>
                    {(handover.items || []).map((item, index) => (
                      <AppText key={`${item.deviceType}-${index}`} variant="caption" color={colors.body}>
                        {humanizeKey(item.deviceType)}: {item.quantity} · {humanizeKey(item.status)}
                      </AppText>
                    ))}
                    {needsAcknowledgement ? (
                      <Button
                        label="Acknowledge received items"
                        onPress={() => confirmKeyHandover(handover)}
                        loading={acknowledgingHandoverId === String(handover.id)}
                        disabled={!!acknowledgingHandoverId}
                      />
                    ) : null}
                  </View>
                );
              }) : (
                <AppText variant="caption" color={colors.muted}>
                  {effectiveOnboardingId ? 'No key handover has been recorded.' : 'Key handover details will appear after onboarding.'}
                </AppText>
              )}
            </View>
          </View>
        </Card>
      ) : null}

      {activeSection === 'AGREEMENTS' || activeSection === 'PAYMENTS' ? (
        activeSection === 'AGREEMENTS' ? (
          <Card style={styles.mainCard}>
            <SectionTitle title="Agreements" subtitle="Review, sign, and track your tenancy agreements" icon="fileText" />
            <View style={styles.noticeBox}>
              <Icon name="shield" size={16} color={colors.warning} />
              <AppText variant="caption" color={colors.body}>
                Uploaded agreement files are not verified electronic signatures. No e-sign provider is configured in this app.
              </AppText>
            </View>
            {agreementLoading ? (
              <AppText variant="caption" color={colors.muted} style={styles.message}>Loading your agreements…</AppText>
            ) : null}
            {errors.agreements ? (
              <View style={styles.errorBox}>
                <AppText variant="caption" color={colors.error}>{errors.agreements}</AppText>
                {effectiveOnboardingId ? (
                  <Button label="Retry" variant="outline" onPress={() => loadAgreements(effectiveOnboardingId)} fullWidth={false} style={styles.smallButton} />
                ) : null}
              </View>
            ) : null}
            {errors.agreementStatus ? (
              <View style={styles.errorBox}>
                <AppText variant="caption" color={colors.error}>
                  {`Some agreement statuses could not be loaded: ${errors.agreementStatus}`}
                </AppText>
              </View>
            ) : null}
            {!effectiveOnboardingId ? (
              <View style={[styles.noticeBox, { backgroundColor: '#EFF6FF', borderColor: '#BFDBFE' }]}>
                <Icon name="fileText" size={18} color="#2563EB" />
                <View style={{ flex: 1 }}>
                  <AppText variant="caption" style={{ fontWeight: '700', color: '#1E40AF' }}>
                    {applicationApproved
                      ? 'Your application is approved, but no tenancy onboarding ID is linked to this login.'
                      : applicationStatus
                        ? `Agreement access is waiting for application approval (current status: ${humanizeKey(applicationStatus)}).`
                        : 'No tenancy onboarding record is linked to your account yet.'}
                  </AppText>
                  <AppText variant="caption" color="#1E3A8A">
                    {applicationApproved
                      ? 'Sign out and sign in again to refresh your account link. If the ID is still missing, contact property management.'
                      : 'Agreements become available after property management approves your application and creates your onboarding record.'}
                  </AppText>
                </View>
              </View>
            ) : null}
            {!effectiveOnboardingId ? (
              <Button
                label="Refresh application status"
                variant="outline"
                onPress={handleRefresh}
                loading={refreshing}
                disabled={refreshing}
              />
            ) : null}
            {!agreementLoading && !errors.agreements && effectiveOnboardingId ? (
              (() => {
                const agreementRecords = toRecords(agreements, ['agreements', 'items', 'content']);
                if (agreementRecords.length === 0) {
                  return (
                    <View style={styles.emptyState}>
                      <Icon name="fileText" size={25} color={colors.muted} />
                      <AppText variant="label" color={colors.ink} align="center" style={styles.emptyTitle}>
                        No agreements available
                      </AppText>
                    </View>
                  );
                }
                return (
                  <View style={styles.recordList}>
                    {agreementRecords.map((record, index) => {
                      const agreementId = getValue(record, ['agreementId', 'id']);
                      if (!agreementId) {
                        return (
                          <View key={`agreement-invalid-${index}`} style={styles.recordCard}>
                            <AppText variant="caption" color={colors.error}>This agreement has no valid ID and cannot be opened.</AppText>
                            <DataFields record={record} />
                          </View>
                        );
                      }
                      const status = agreementStatuses[agreementId];
                      const statusRecord = isRecord(unwrap(status)) ? unwrap(status) as DataRecord : {};
                      const combined = { ...record, ...statusRecord };
                      const title = getValue(record, ['title', 'agreementName', 'name', 'agreementType']) || `Agreement ${agreementId}`;
                      const agreementType = getValue(record, ['agreementType']);
                      const selectedAgreementFile = agreementFiles[agreementId];
                      const busy = agreementActionId === agreementId;
                      const effectiveStatus = extractTenantAgreementStatus(combined);
                      const remarks = getValue(combined, ['remarks', 'reviewRemarks', 'adminRemarks', 'rejectionReason']);

                      const badgeStyle =
                        effectiveStatus === 'VERIFIED' || effectiveStatus === 'ACKNOWLEDGED'
                          ? { backgroundColor: '#FDF2F2', borderColor: '#F5C2C4' }
                          : effectiveStatus === 'AVAILABLE_TO_USER'
                            ? { backgroundColor: '#EFF6FF', borderColor: '#BFDBFE' }
                            : effectiveStatus === 'USER_DRAFT'
                              ? { backgroundColor: '#FEF3C7', borderColor: '#FDE68A' }
                              : effectiveStatus === 'SUBMITTED'
                                ? { backgroundColor: '#EEF2FF', borderColor: '#C7D2FE' }
                                : effectiveStatus === 'CORRECTION_REQUIRED'
                                  ? { backgroundColor: '#FFF7ED', borderColor: '#FED7AA' }
                                  : effectiveStatus === 'REJECTED'
                                    ? { backgroundColor: '#FEE2E2', borderColor: '#FECACA' }
                                    : { backgroundColor: colors.primaryLight, borderColor: colors.primary };

                      const badgeTextColor =
                        effectiveStatus === 'VERIFIED' || effectiveStatus === 'ACKNOWLEDGED'
                          ? '#940106'
                          : effectiveStatus === 'AVAILABLE_TO_USER'
                            ? '#1D4ED8'
                            : effectiveStatus === 'USER_DRAFT'
                              ? '#B45309'
                              : effectiveStatus === 'SUBMITTED'
                                ? '#4338CA'
                                : effectiveStatus === 'CORRECTION_REQUIRED'
                                  ? '#C2410C'
                                  : effectiveStatus === 'REJECTED'
                                    ? '#B91C1C'
                                    : colors.primary;

                      return (
                        <View key={`agreement-${agreementId}-${index}`} style={styles.recordCard}>
                          <View style={styles.recordTitleRow}>
                            <View style={{ flex: 1, marginRight: spacing.sm }}>
                              <AppText variant="label" color={colors.ink} style={styles.recordTitle}>{title}</AppText>
                              {agreementType ? (
                                <AppText variant="caption" color={colors.muted}>Type: {agreementType}</AppText>
                              ) : null}
                            </View>
                            {effectiveStatus ? (
                              <View style={[styles.statusBadge, badgeStyle, { borderWidth: 1 }]}>
                                <AppText variant="caption" style={[styles.statusText, { color: badgeTextColor }]}>
                                  {humanizeKey(effectiveStatus)}
                                </AppText>
                              </View>
                            ) : null}
                          </View>

                          <DataFields record={combined} />

                          {/* Lifecycle Status Guidance & Remarks */}
                          {effectiveStatus === 'AVAILABLE_TO_USER' ? (
                            <View style={[styles.noticeBox, { backgroundColor: '#EFF6FF', borderColor: '#BFDBFE' }]}>
                              <Icon name="fileText" size={18} color="#2563EB" />
                              <View style={{ flex: 1 }}>
                                <AppText variant="caption" style={{ fontWeight: '700', color: '#1E40AF' }}>Step 1: Download & Sign</AppText>
                                <AppText variant="caption" color="#1E3A8A">
                                  Download the admin-prepared agreement, sign all required pages, and upload your signed copy below.
                                </AppText>
                              </View>
                            </View>
                          ) : effectiveStatus === 'USER_DRAFT' ? (
                            <View style={[styles.noticeBox, { backgroundColor: '#FEF3C7', borderColor: '#FDE68A' }]}>
                              <Icon name="clock" size={18} color="#D97706" />
                              <View style={{ flex: 1 }}>
                                <AppText variant="caption" style={{ fontWeight: '700', color: '#92400E' }}>Step 2: Submit Signed Agreement</AppText>
                                <AppText variant="caption" color="#78350F">
                                  Your signed copy is uploaded as a draft. Tap Submit below to send it to the admin team for review.
                                </AppText>
                              </View>
                            </View>
                          ) : effectiveStatus === 'SUBMITTED' ? (
                            <View style={[styles.noticeBox, { backgroundColor: '#EEF2FF', borderColor: '#C7D2FE' }]}>
                              <Icon name="clock" size={18} color="#4F46E5" />
                              <View style={{ flex: 1 }}>
                                <AppText variant="caption" style={{ fontWeight: '700', color: '#3730A3' }}>Step 3: Awaiting Admin Review</AppText>
                                <AppText variant="caption" color="#312E81">
                                  Your signed agreement was submitted and is currently being verified by the property team.
                                </AppText>
                              </View>
                            </View>
                          ) : effectiveStatus === 'CORRECTION_REQUIRED' ? (
                            <View style={[styles.noticeBox, { backgroundColor: '#FFF7ED', borderColor: '#FED7AA' }]}>
                              <Icon name="alert" size={18} color="#EA580C" />
                              <View style={{ flex: 1 }}>
                                <AppText variant="caption" style={{ fontWeight: '700', color: '#9A3412' }}>Correction Required</AppText>
                                {remarks ? (
                                  <AppText variant="caption" style={{ fontWeight: '600', color: '#C2410C', marginTop: 2 }}>
                                    Admin Remarks: {remarks}
                                  </AppText>
                                ) : null}
                                <AppText variant="caption" color="#7C2D12" style={{ marginTop: 2 }}>
                                  Please re-upload a corrected copy of your signed agreement.
                                </AppText>
                              </View>
                            </View>
                          ) : effectiveStatus === 'REJECTED' ? (
                            <View style={[styles.noticeBox, { backgroundColor: '#FEE2E2', borderColor: '#FECACA' }]}>
                              <Icon name="alert" size={18} color="#DC2626" />
                              <View style={{ flex: 1 }}>
                                <AppText variant="caption" style={{ fontWeight: '700', color: '#991B1B' }}>Agreement Rejected</AppText>
                                {remarks ? (
                                  <AppText variant="caption" color="#7F1D1D" style={{ marginTop: 2 }}>
                                    Reason: {remarks}
                                  </AppText>
                                ) : null}
                              </View>
                            </View>
                          ) : effectiveStatus === 'VERIFIED' ? (
                            <View style={[styles.noticeBox, { backgroundColor: '#FDF2F2', borderColor: '#F5C2C4' }]}>
                              <Icon name="check" size={18} color="#940106" />
                              <View style={{ flex: 1 }}>
                                <AppText variant="caption" style={{ fontWeight: '700', color: '#940106' }}>Step 4: Verified by Admin</AppText>
                                {remarks ? (
                                  <AppText variant="caption" color="#940106" style={{ marginTop: 2 }}>
                                    Remarks: {remarks}
                                  </AppText>
                                ) : null}
                                <AppText variant="caption" color="#940106" style={{ marginTop: 2 }}>
                                  Admin has verified your agreement! Please acknowledge below to finalize your onboarding.
                                </AppText>
                              </View>
                            </View>
                          ) : effectiveStatus === 'ACKNOWLEDGED' ? (
                            <View style={[styles.noticeBox, { backgroundColor: '#FDF2F2', borderColor: '#F5C2C4' }]}>
                              <Icon name="check" size={18} color="#940106" />
                              <View style={{ flex: 1 }}>
                                <AppText variant="caption" style={{ fontWeight: '700', color: '#940106' }}>Step 5: Agreement Completed</AppText>
                                <AppText variant="caption" color="#940106">
                                  Verified and acknowledged. Ready to proceed with payment setup.
                                </AppText>
                              </View>
                            </View>
                          ) : null}

                          {/* Contextual Actions Based on Agreement Lifecycle */}
                          {effectiveStatus === 'AVAILABLE_TO_USER' ? (
                            <>
                              <Button
                                label="Download original agreement PDF"
                                variant="outline"
                                onPress={() => handleDownloadAgreement(agreementId, 'original', record)}
                                loading={busy}
                                disabled={!!agreementActionId && !busy}
                              />
                              <Button
                                label={selectedAgreementFile ? `Selected: ${selectedAgreementFile.name}` : 'Choose signed agreement (PDF, PNG, JPG)'}
                                variant="outline"
                                onPress={() => handlePickAgreementFile(agreementId)}
                                disabled={busy || !!agreementActionId}
                              />
                              {selectedAgreementFile ? (
                                <Button
                                  label="Upload signed agreement"
                                  onPress={() => handleAgreementFileAction(agreementId, 'upload')}
                                  loading={busy}
                                  disabled={!!agreementActionId}
                                />
                              ) : null}
                            </>
                          ) : effectiveStatus === 'USER_DRAFT' ? (
                            <>
                              <Button
                                label="Submit agreement for review"
                                onPress={() => handleSubmitAgreement(agreementId, 'submit')}
                                loading={busy}
                                disabled={!!agreementActionId}
                              />
                              <Button
                                label="Download my uploaded copy"
                                variant="outline"
                                onPress={() => handleDownloadAgreement(agreementId, 'uploaded', record)}
                                loading={busy}
                                disabled={!!agreementActionId && !busy}
                              />
                              <Button
                                label={selectedAgreementFile ? `Selected: ${selectedAgreementFile.name}` : 'Choose replacement file (PDF, PNG, JPG)'}
                                variant="outline"
                                onPress={() => handlePickAgreementFile(agreementId)}
                                disabled={busy || !!agreementActionId}
                              />
                              {selectedAgreementFile ? (
                                <Button
                                  label="Update draft upload"
                                  variant="outline"
                                  onPress={() => handleAgreementFileAction(agreementId, 'upload')}
                                  loading={busy}
                                  disabled={!!agreementActionId}
                                />
                              ) : null}
                            </>
                          ) : effectiveStatus === 'SUBMITTED' ? (
                            <>
                              <Button
                                label="Download submitted agreement"
                                variant="outline"
                                onPress={() => handleDownloadAgreement(agreementId, 'uploaded', record)}
                                loading={busy}
                                disabled={!!agreementActionId && !busy}
                              />
                              <Button
                                label="Download original agreement"
                                variant="ghost"
                                onPress={() => handleDownloadAgreement(agreementId, 'original', record)}
                                loading={busy}
                                disabled={!!agreementActionId && !busy}
                              />
                            </>
                          ) : effectiveStatus === 'CORRECTION_REQUIRED' ? (
                            <>
                              <Button
                                label={selectedAgreementFile ? `Selected: ${selectedAgreementFile.name}` : 'Choose corrected signed agreement (PDF, PNG, JPG)'}
                                variant="outline"
                                onPress={() => handlePickAgreementFile(agreementId)}
                                disabled={busy || !!agreementActionId}
                              />
                              {selectedAgreementFile ? (
                                <Button
                                  label="Submit corrected agreement"
                                  onPress={() => handleAgreementFileAction(agreementId, 'edit')}
                                  loading={busy}
                                  disabled={!!agreementActionId}
                                />
                              ) : null}
                              <Button
                                label="Download original agreement"
                                variant="outline"
                                onPress={() => handleDownloadAgreement(agreementId, 'original', record)}
                                loading={busy}
                                disabled={!!agreementActionId && !busy}
                              />
                              <Button
                                label="Download my uploaded copy"
                                variant="ghost"
                                onPress={() => handleDownloadAgreement(agreementId, 'uploaded', record)}
                                loading={busy}
                                disabled={!!agreementActionId && !busy}
                              />
                            </>
                          ) : effectiveStatus === 'VERIFIED' ? (
                            <>
                              <Button
                                label="Acknowledge agreement"
                                onPress={() => confirmAcknowledgeAgreement(agreementId)}
                                loading={busy}
                                disabled={!!agreementActionId}
                              />
                              <Button
                                label="Download verified copy"
                                variant="outline"
                                onPress={() => handleDownloadAgreement(agreementId, 'uploaded', record)}
                                loading={busy}
                                disabled={!!agreementActionId && !busy}
                              />
                            </>
                          ) : effectiveStatus === 'ACKNOWLEDGED' || effectiveStatus === 'ARCHIVED' ? (
                            <>
                              <Button
                                label="Download executed agreement"
                                variant="outline"
                                onPress={() => handleDownloadAgreement(agreementId, 'uploaded', record)}
                                loading={busy}
                                disabled={!!agreementActionId && !busy}
                              />
                            </>
                          ) : (
                            <>
                              <Button
                                label="Download original agreement"
                                variant="outline"
                                onPress={() => handleDownloadAgreement(agreementId, 'original', record)}
                                loading={busy}
                                disabled={!!agreementActionId && !busy}
                              />
                              <Button
                                label="Download my uploaded copy"
                                variant="ghost"
                                onPress={() => handleDownloadAgreement(agreementId, 'uploaded', record)}
                                loading={busy}
                                disabled={!!agreementActionId && !busy}
                              />
                              <Button
                                label={selectedAgreementFile ? `Selected: ${selectedAgreementFile.name}` : 'Choose signed agreement (PDF, PNG, JPG)'}
                                variant="outline"
                                onPress={() => handlePickAgreementFile(agreementId)}
                                disabled={busy || !!agreementActionId}
                              />
                              {selectedAgreementFile ? (
                                <Button
                                  label="Upload signed agreement"
                                  onPress={() => handleAgreementFileAction(agreementId, 'upload')}
                                  loading={busy}
                                  disabled={!!agreementActionId}
                                />
                              ) : null}
                              <Button
                                label="Submit agreement"
                                variant="secondary"
                                onPress={() => handleSubmitAgreement(agreementId, 'submit')}
                                loading={busy}
                                disabled={!!agreementActionId}
                              />
                              <Button
                                label="Download my uploaded agreement"
                                variant="outline"
                                onPress={() => handleDownloadAgreement(agreementId, 'uploaded', record)}
                                loading={busy}
                                disabled={!!agreementActionId && !busy}
                              />
                              <Button
                                label="Acknowledge agreement"
                                variant="outline"
                                onPress={() => confirmAcknowledgeAgreement(agreementId)}
                                disabled={!!agreementActionId}
                              />
                            </>
                          )}
                        </View>
                      );
                    })}
                  </View>
                );
              })()
            ) : null}
            <Button
              label="Refresh agreements"
              variant="ghost"
              onPress={() => loadAgreements(effectiveOnboardingId)}
              loading={agreementLoading}
              disabled={agreementLoading || !effectiveOnboardingId}
            />
          </Card>
        ) : (
          <Card style={styles.mainCard}>
            <SectionTitle title="Payment schedule" subtitle="Itemized charges and server-confirmed payment status" icon="calendar" />
            {(() => {
              const rawAgreementRecords = toRecords(agreements, ['agreements', 'items', 'content']).map(rec => {
                const aid = getValue(rec, ['agreementId', 'id']);
                const st = aid ? agreementStatuses[aid] : undefined;
                const stRec = isRecord(unwrap(st)) ? (unwrap(st) as DataRecord) : {};
                return { ...rec, ...stRec };
              });
              const agreementsLocked =
                rawAgreementRecords.length > 0 && !areActiveAgreementsAcknowledged(rawAgreementRecords);
              if (!agreementsLocked) return null;
              return (
                <View style={[styles.noticeBox, { backgroundColor: '#FFFBEB', borderColor: '#F59E0B', marginBottom: 14, flexDirection: 'column', alignItems: 'stretch' }]}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Icon name="alert" size={16} color="#D97706" />
                    <AppText variant="label" color="#92400E" style={{ flex: 1 }}>
                      Acknowledge Verified Agreement to Unlock Payments
                    </AppText>
                  </View>
                  <AppText variant="caption" color="#78350F" style={{ marginTop: 4 }}>
                    All active agreements must be verified by admin and acknowledged by you before payment actions unlock.
                  </AppText>
                  <Button
                    label="Review Agreements"
                    variant="outline"
                    onPress={() => setActiveSection('AGREEMENTS')}
                    style={{ marginTop: 8, borderColor: '#D97706' }}
                  />
                </View>
              );
            })()}
            {!effectiveOnboardingId ? (
              <AppText variant="caption" color={colors.muted}>
                Payment details will appear after property management links an onboarding record to your account.
              </AppText>
            ) : paymentError ? (
              <View style={styles.errorBox}>
                <AppText variant="caption" color={colors.error}>{paymentError}</AppText>
                <Button
                  label="Retry payments"
                  variant="outline"
                  onPress={loadPayments}
                  loading={paymentsLoading}
                  disabled={paymentsLoading}
                />
              </View>
            ) : paymentsLoading && tenantPayments.length === 0 && rentPayments.length === 0 ? (
              <AppText variant="caption" color={colors.muted}>Loading payment schedule…</AppText>
            ) : tenantPayments.length === 0 && rentPayments.length === 0 ? (
              <View style={styles.emptyState}>
                <Icon name="calendar" size={24} color={colors.muted} />
                <AppText variant="caption" color={colors.muted} align="center">
                  No payment items have been configured yet. Contact property management.
                </AppText>
              </View>
            ) : (
              <View style={styles.recordList}>
                {paymentsSummary && (paymentsSummary.depositPlan || paymentsSummary.leasePlan) ? (
                  <View style={[styles.recordCard, { backgroundColor: '#F8FAFC', borderColor: '#CBD5E1' }]}>
                    <View style={styles.recordTitleRow}>
                      <AppText variant="label" color={colors.ink}>
                        {paymentsSummary.leasePlan ? 'Lease Payment Plan' : 'Deposit Payment Plan'}
                      </AppText>
                      <View style={[styles.statusBadge, { backgroundColor: (paymentsSummary.paymentComplete || paymentsSummary.depositPaid || paymentsSummary.leasePaid) ? '#FDF2F2' : '#FEF3C7' }]}>
                        <AppText variant="caption" color={(paymentsSummary.paymentComplete || paymentsSummary.depositPaid || paymentsSummary.leasePaid) ? '#940106' : '#B45309'} style={styles.statusText}>
                          {paymentsSummary.paymentComplete ? 'Payment Complete' : paymentsSummary.leasePaid ? 'Lease Paid' : paymentsSummary.depositPaid ? 'Deposit Paid' : 'Pending'}
                        </AppText>
                      </View>
                    </View>
                    <DataFields record={(paymentsSummary.leasePlan ?? paymentsSummary.depositPlan ?? {})} />
                  </View>
                ) : null}
                {(() => {
                  const isLeasePaymentCase =
                    paymentsSummary?.propertyType === 'LEASE' ||
                    String(
                      getValue(activeApplicationRecord ?? {}, ['tenancyType', 'propertyType', 'listingType']) ||
                      getValue(isRecord(unwrap(onboarding)) ? (unwrap(onboarding) as DataRecord) : {}, ['tenancyType', 'propertyType', 'listingType']) ||
                      '',
                    ).toUpperCase() === 'LEASE';
                  const hasPayments = tenantPayments.length > 0 || (!isLeasePaymentCase && rentPayments.length > 0);
                  const depositComplete =
                    Boolean(paymentsSummary?.depositPaid || paymentsSummary?.leasePaid || paymentsSummary?.paymentComplete) ||
                    (tenantPayments.length > 0 && tenantPayments.every(p => {
                      const s = p.status.toUpperCase();
                      return s === 'PAID' || s === 'CLEARED' || s === 'COMPLETED' || s === 'SETTLED' || s === 'COLLECTED';
                    }));
                  const hasPaidRent = (rentPayments as DataRecord[]).some(r => {
                    const s = String(r.status ?? '').toUpperCase();
                    return s === 'PAID' || s === 'CLEARED' || s === 'COMPLETED' || s === 'SETTLED' || s === 'COLLECTED';
                  });
                  const rentInitialPaid = Boolean(
                    paymentsSummary?.raw?.rentInitialPaid === true ||
                    hasPaidRent ||
                    moveInStage?.eligible === true ||
                    String(moveInStage?.status ?? '').toUpperCase() === 'READY_FOR_MOVE_IN' ||
                    String(moveInStage?.status ?? '').toUpperCase() === 'COMPLETED',
                  );
                  const rentComplete = isLeasePaymentCase ? true : rentInitialPaid;
                  const allPaid = hasPayments && depositComplete && rentComplete;

                  if (!allPaid) return null;

                  return (
                    <View style={{ backgroundColor: '#FDF2F2', borderColor: '#940106', borderWidth: 1.5, borderRadius: 10, padding: 16, marginBottom: 16 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 6 }}>
                        <Icon name="check" size={20} color="#940106" />
                        <AppText variant="h3" color="#940106" style={{ marginLeft: 8, fontWeight: '700' }}>
                          Deposit & Initial Payments Settled!
                        </AppText>
                      </View>
                      <AppText variant="caption" color="#940106" style={{ marginBottom: 12 }}>
                        All required payments are cleared. You are ready to move in! Proceed to Move-In & Keys to review readiness and acknowledge your keys.
                      </AppText>
                      <Button
                        label="Go to Move-In & Keys →"
                        onPress={() => setActiveSection('PROGRESS')}
                        style={{ backgroundColor: '#940106' }}
                      />
                    </View>
                  );
                })()}
                {leaseDetails && (leaseDetails.amount || leaseDetails.startDate || leaseDetails.durationMonths) ? (
                  <View style={[styles.recordCard, { backgroundColor: '#F8FAFC', marginBottom: 12, borderColor: '#CBD5E1' }]}>
                    <View style={styles.recordTitleRow}>
                      <AppText variant="label" color={colors.ink} style={styles.recordTitle}>
                        Lease Terms & Details
                      </AppText>
                      <View style={[styles.statusBadge, { backgroundColor: '#FDF2F2' }]}>
                        <AppText variant="caption" color="#940106" style={styles.statusText}>
                          {String(leaseDetails.status ?? 'PAID')}
                        </AppText>
                      </View>
                    </View>
                    {leaseDetails.amount ? (
                      <AppText variant="caption" color={colors.body}>
                        Total Lease Amount: ₹{Number(leaseDetails.amount).toLocaleString()}
                      </AppText>
                    ) : null}
                    {leaseDetails.startDate && leaseDetails.endDate ? (
                      <AppText variant="caption" color={colors.body}>
                        Period: {String(leaseDetails.startDate)} to {String(leaseDetails.endDate)}
                        {leaseDetails.durationMonths ? ` (${String(leaseDetails.durationMonths)} Months)` : ''}
                      </AppText>
                    ) : null}
                    {(leaseDetails.collectionMethod || leaseDetails.dueDate) ? (
                      <AppText variant="caption" color={colors.muted}>
                        {[
                          leaseDetails.collectionMethod ? `Method: ${String(leaseDetails.collectionMethod)}` : null,
                          leaseDetails.dueDate ? `Due: ${String(leaseDetails.dueDate)}` : null,
                        ].filter(Boolean).join(' · ')}
                      </AppText>
                    ) : null}
                  </View>
                ) : null}
                {tenantPayments.map(payment => {
                  const paymentId = String(payment.id);
                  const entryKey = String(payment.entryId || payment.id);
                  const paymentStatus = payment.status.toUpperCase();
                  const collectionMethod = String(payment.collectionMethod ?? '').trim().toUpperCase();
                  const isRazorpay = collectionMethod === 'RAZORPAY';
                  const isCash = collectionMethod === 'CASH';
                  const isPaid =
                    paymentStatus === 'PAID' ||
                    paymentStatus === 'CLEARED' ||
                    paymentStatus === 'COLLECTED' ||
                    paymentStatus === 'SETTLED';
                  const canPay = isRazorpay && !isPaid;
                  const hasPendingRetry =
                    pendingVerification?.mode === 'entry' &&
                    pendingVerification.targetId === entryKey &&
                    !isPaid;
                  return (
                    <View key={paymentId} style={styles.recordCard}>
                      <View style={styles.recordTitleRow}>
                        <View style={{ flex: 1 }}>
                          <AppText variant="label" color={colors.ink} style={styles.recordTitle}>
                            {payment.description}
                          </AppText>
                          <AppText variant="caption" color={colors.primary} style={{ fontWeight: '700', marginTop: 2 }}>
                            Payment Entry ID: #{entryKey}
                            {payment.entryType ? ` · ${payment.entryType}` : ''}
                            {payment.installmentNumber ? ` #${payment.installmentNumber}` : ''}
                          </AppText>
                        </View>
                        <View style={[styles.statusBadge, isPaid ? { backgroundColor: '#FDF2F2' } : undefined]}>
                          <AppText variant="caption" color={isPaid ? '#940106' : colors.primary} style={styles.statusText}>
                            {humanizeKey(isPaid ? 'PAID' : paymentStatus)}
                          </AppText>
                        </View>
                      </View>
                      <AppText variant="caption" color={colors.body}>
                        Amount due: {payment.currency} {payment.amountDue.toLocaleString()}
                      </AppText>
                      <AppText variant="caption" color={colors.body}>
                        Paid: {payment.currency} {payment.amountPaid.toLocaleString()}
                        {payment.dueDate ? ` · Due ${payment.dueDate}` : ''}
                      </AppText>
                      {isPaid ? (
                        <View style={[styles.noticeBox, { backgroundColor: '#FDF2F2', borderColor: '#F5C2C4', marginTop: 8 }]}>
                          <Icon name="check" size={14} color="#940106" />
                          <View style={{ flex: 1, marginLeft: 6 }}>
                            <AppText variant="caption" color="#940106" style={{ fontWeight: '700' }}>
                              Payment Settled
                            </AppText>
                            <AppText variant="caption" color="#940106" style={{ marginTop: 2 }}>
                              Payment received and verified by PMS office.
                            </AppText>
                            {payment.receiptReference ? (
                              <AppText variant="caption" color="#940106" style={{ marginTop: 2 }}>
                                Receipt Ref: {payment.receiptReference}
                              </AppText>
                            ) : null}
                            {payment.paidAt ? (
                              <AppText variant="caption" color="#940106" style={{ marginTop: 2 }}>
                                Paid at: {payment.paidAt}
                              </AppText>
                            ) : null}
                          </View>
                        </View>
                      ) : hasPendingRetry && pendingVerification ? (
                        <View style={[styles.noticeBox, { backgroundColor: '#FFFBEB', borderColor: '#FDE68A', marginTop: 8 }]}>
                          <Icon name="alert" size={14} color="#B45309" />
                          <View style={{ flex: 1, marginLeft: 6 }}>
                            <AppText variant="caption" color="#92400E" style={{ fontWeight: '700' }}>
                              Verification Pending — Retry Required
                            </AppText>
                            <AppText variant="caption" color="#92400E" style={{ marginTop: 2 }}>
                              {pendingVerification.errorMessage}
                            </AppText>
                            <Button
                              label="Retry Verification"
                              onPress={() => executeVerifyPayment(pendingVerification)}
                              loading={paymentActionId === entryKey}
                              disabled={!!paymentActionId}
                              style={{ marginTop: 8 }}
                            />
                          </View>
                        </View>
                      ) : canPay ? (
                        <Button
                          label="Pay Now (Razorpay)"
                          onPress={() => {
                            const rawAgreementRecs = toRecords(agreements, ['agreements', 'items', 'content']).map(rec => {
                              const aid = getValue(rec, ['agreementId', 'id']);
                              const st = aid ? agreementStatuses[aid] : undefined;
                              const stRec = isRecord(unwrap(st)) ? (unwrap(st) as DataRecord) : {};
                              return { ...rec, ...stRec };
                            });
                            if (rawAgreementRecs.length > 0 && !areActiveAgreementsAcknowledged(rawAgreementRecs)) {
                              Alert.alert(
                                'Agreements required',
                                'Please review and acknowledge all verified agreements before making payments.',
                              );
                              return;
                            }
                            void handleStartRazorpayPayment('entry', entryKey, payment.description);
                          }}
                          loading={paymentActionId === entryKey}
                          disabled={!!paymentActionId}
                          style={{ marginTop: 8 }}
                        />
                      ) : isCash ? (
                        <View style={[styles.noticeBox, { backgroundColor: '#FDF2F2', borderColor: '#F5C2C4', marginTop: 8 }]}>
                          <Icon name="check" size={14} color="#940106" />
                          <View style={{ flex: 1, marginLeft: 6 }}>
                            <AppText variant="caption" color="#940106" style={{ fontWeight: '700' }}>
                              Cash payment pending admin confirmation
                            </AppText>
                            <AppText variant="caption" color="#940106" style={{ marginTop: 2 }}>
                              Pay at PMS office quoting Entry ID #{entryKey}. Receipt reference and settlement timestamp will appear once confirmed.
                            </AppText>
                          </View>
                        </View>
                      ) : (
                        <View style={[styles.noticeBox, { backgroundColor: '#F8FAFC', borderColor: '#E2E8F0', marginTop: 8 }]}>
                          <Icon name="alert" size={14} color={colors.muted} />
                          <View style={{ flex: 1, marginLeft: 6 }}>
                            <AppText variant="caption" color={colors.ink} style={{ fontWeight: '700' }}>
                              Collection Method Pending
                            </AppText>
                            <AppText variant="caption" color={colors.muted} style={{ marginTop: 2 }}>
                              Online payment is available only when collection method is Razorpay.
                            </AppText>
                          </View>
                        </View>
                      )}
                    </View>
                  );
                })}
                {paymentsSummary?.propertyType === 'LEASE' ||
                String(
                  getValue(activeApplicationRecord ?? {}, ['tenancyType', 'propertyType', 'listingType']) ||
                  getValue(isRecord(unwrap(onboarding)) ? (unwrap(onboarding) as DataRecord) : {}, ['tenancyType', 'propertyType', 'listingType']) ||
                  '',
                ).toUpperCase() === 'LEASE' ? null : rentPayments.length > 0 ? (
                  <>
                    <AppText variant="label" color={colors.ink} style={{ marginTop: 12, marginBottom: 4 }}>Monthly Rent</AppText>
                    {(rentPayments as DataRecord[]).map((rent: DataRecord) => {
                      const rentId = String(rent.rentPaymentId ?? rent.id ?? '');
                      const rawRentStatus = String(rent.status ?? '').toUpperCase();

                      const isCashPaidInSchedule = tenantPayments.some(p => {
                        const isR = String(p.description ?? (p as any).type ?? '').toLowerCase().includes('rent');
                        const isMatch = isR || String(p.id) === rentId || String((p as any).entryId) === rentId;
                        const isP = ['PAID', 'CLEARED', 'COMPLETED', 'SETTLED', 'COLLECTED'].includes(String(p.status ?? '').toUpperCase());
                        return isMatch && isP;
                      });
                      const rentPaid =
                        rawRentStatus === 'PAID' ||
                        rawRentStatus === 'CLEARED' ||
                        rawRentStatus === 'COLLECTED' ||
                        rawRentStatus === 'SETTLED' ||
                        isCashPaidInSchedule;
                      const rentStatus = rentPaid ? 'PAID' : rawRentStatus;
                      const isCashRent = String(rent.collectionMethod ?? '').toUpperCase() === 'CASH';
                      const canPayRent = !isCashRent && !rentPaid && ['DUE', 'OVERDUE', 'FAILED', 'PENDING'].includes(rentStatus);
                      const hasPendingRentRetry =
                        pendingVerification?.mode === 'rent' &&
                        pendingVerification.targetId === rentId &&
                        !rentPaid;
                      const rentTitle = String(rent.description ?? rent.title ?? (rent.billingMonth ? `Rent ${rent.billingMonth}` : `Rent #${rentId}`));
                      return (
                        <View key={rentId || String(Math.random())} style={styles.recordCard}>
                          <View style={styles.recordTitleRow}>
                            <AppText variant="label" color={colors.ink} style={styles.recordTitle}>
                              {rentTitle}
                            </AppText>
                            <View style={[styles.statusBadge, rentPaid ? { backgroundColor: '#FDF2F2' } : rentStatus === 'OVERDUE' ? { backgroundColor: '#FDECEC' } : undefined]}>
                              <AppText variant="caption" color={rentPaid ? '#940106' : rentStatus === 'OVERDUE' ? '#B42318' : colors.primary} style={styles.statusText}>
                                {humanizeKey(rentStatus || 'DUE')}
                              </AppText>
                            </View>
                          </View>
                          {rentId ? (
                            <AppText variant="caption" color={colors.primary} style={{ fontWeight: '600', marginTop: 2 }}>
                              Rent Payment ID: #{rentId}
                            </AppText>
                          ) : null}
                          <AppText variant="caption" color={colors.body}>
                            {`₹${Number(rent.amountDue ?? rent.amount ?? 0).toLocaleString()}`}
                            {rent.billingMonth ? ` · ${String(rent.billingMonth)}` : ''}
                            {rent.dueDate ? ` · Due ${String(rent.dueDate)}` : ''}
                          </AppText>
                          {rent.graceEndDate ? (
                            <AppText variant="caption" color={colors.muted} style={{ marginTop: 2 }}>
                              Grace ends: {String(rent.graceEndDate)}
                            </AppText>
                          ) : null}
                          {rentPaid ? (
                            <View style={[styles.noticeBox, { backgroundColor: '#FDF2F2', borderColor: '#F5C2C4', marginTop: 8 }]}>
                              <Icon name="check" size={14} color="#940106" />
                              <View style={{ flex: 1, marginLeft: 6 }}>
                                <AppText variant="caption" color="#940106" style={{ fontWeight: '700' }}>
                                  Rent Payment Settled
                                </AppText>
                                <AppText variant="caption" color="#940106" style={{ marginTop: 2 }}>
                                  Payment received and recorded.
                                </AppText>
                                {rent.paidAt ? (
                                  <AppText variant="caption" color="#940106" style={{ marginTop: 2 }}>
                                    Paid at: {String(rent.paidAt)}
                                  </AppText>
                                ) : null}
                              </View>
                            </View>
                          ) : hasPendingRentRetry && pendingVerification ? (
                            <View style={[styles.noticeBox, { backgroundColor: '#FFFBEB', borderColor: '#FDE68A', marginTop: 8 }]}>
                              <Icon name="alert" size={14} color="#B45309" />
                              <View style={{ flex: 1, marginLeft: 6 }}>
                                <AppText variant="caption" color="#92400E" style={{ fontWeight: '700' }}>
                                  Verification Pending — Retry Required
                                </AppText>
                                <AppText variant="caption" color="#92400E" style={{ marginTop: 2 }}>
                                  {pendingVerification.errorMessage}
                                </AppText>
                                <Button
                                  label="Retry Verification"
                                  onPress={() => executeVerifyPayment(pendingVerification)}
                                  loading={paymentActionId === rentId}
                                  disabled={!!paymentActionId}
                                  style={{ marginTop: 8 }}
                                />
                              </View>
                            </View>
                          ) : canPayRent && rentId ? (
                            <Button
                              label="Pay Rent Online (Razorpay)"
                              onPress={() => handleStartRazorpayPayment('rent', rentId, rentTitle)}
                              loading={paymentActionId === rentId}
                              disabled={!!paymentActionId}
                              style={{ marginTop: 8 }}
                            />
                          ) : (
                            <>
                              <View style={[styles.noticeBox, { backgroundColor: '#FDF2F2', borderColor: '#F5C2C4', marginTop: 8 }]}>
                                <Icon name="check" size={14} color="#940106" />
                                <View style={{ flex: 1, marginLeft: 6 }}>
                                  <AppText variant="caption" color="#940106" style={{ fontWeight: '700' }}>
                                    Cash Rent Payment (In-Office)
                                  </AppText>
                                  <AppText variant="caption" color="#940106" style={{ marginTop: 2 }}>
                                    Please pay cash at the PMS office quoting Rent ID #{rentId}. Staff will update your payment status.
                                  </AppText>
                                </View>
                              </View>
                              <View style={{ marginTop: 8, flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                                <Button
                                  label={paymentsLoading ? 'Checking…' : 'Refresh Status'}
                                  variant="outline"
                                  fullWidth={false}
                                  style={{ paddingVertical: 4, paddingHorizontal: 12, borderColor: '#940106' }}
                                  onPress={() => { void loadPayments(); }}
                                />
                              </View>
                            </>
                          )}
                        </View>
                      );
                    })}
                  </>
                ) : (() => {
                  const onboardingRec = (onboarding && typeof onboarding === 'object' ? onboarding : {}) as Record<string, unknown>;
                  const appRec = (application && typeof application === 'object' ? application : {}) as Record<string, unknown>;
                  const configuredRentAmount = Number(
                    onboardingRec.monthlyRent ??
                    onboardingRec.rentAmount ??
                    appRec.monthlyRent ??
                    appRec.rentAmount ??
                    (leaseDetails as Record<string, unknown> | null)?.monthlyRent ??
                    (leaseDetails as Record<string, unknown> | null)?.amount ??
                    (Array.isArray(agreements) ? (agreements[0] as Record<string, unknown>)?.monthlyRent : undefined) ??
                    0
                  );
                  if (configuredRentAmount <= 0) return null;
                  return (
                    <>
                      <AppText variant="label" color={colors.ink} style={{ marginTop: 12, marginBottom: 4 }}>Monthly Rent</AppText>
                      <View style={styles.recordCard}>
                        <View style={styles.recordTitleRow}>
                          <AppText variant="label" color={colors.ink} style={styles.recordTitle}>
                            Monthly Rent (Current Month)
                          </AppText>
                          <View style={styles.statusBadge}>
                            <AppText variant="caption" color={colors.primary} style={styles.statusText}>
                              Due
                            </AppText>
                          </View>
                        </View>
                        <AppText variant="caption" color={colors.body}>
                          {`₹${configuredRentAmount.toLocaleString()}`}
                        </AppText>
                      </View>
                    </>
                  );
                })()}
                {paymentHistory && paymentHistory.length > 0 ? (
                  <>
                    <AppText variant="label" color={colors.ink} style={{ marginTop: 12, marginBottom: 4 }}>
                      Payment History
                    </AppText>
                    {paymentHistory.map((item, idx) => (
                      <View key={`pay-hist-${idx}`} style={styles.recordCard}>
                        <DataFields record={item} />
                      </View>
                    ))}
                  </>
                ) : null}
              </View>
            )}
            <Button
              label="Refresh payment status"
              variant="ghost"
              onPress={loadPayments}
              loading={paymentsLoading}
              disabled={paymentsLoading || !effectiveOnboardingId}
            />
          </Card>
        )
      ) : null}

      {/* Form 9 — Maintenance Request */}
      {activeSection === 'MAINTENANCE' ? (
        <>
          <Card style={styles.mainCard}>
            <SectionTitle
              title="Maintenance Request"
              subtitle="Report an issue in your rented or leased property"
              icon="tool"
            />

            <View style={styles.noticeBox}>
              <Icon name="shield" size={16} color={colors.primary} />
              <AppText variant="caption" color={colors.ink}>
                Tenancy: {effectiveOnboardingId ? `SIIPL-TNC-${effectiveOnboardingId}` : 'Not linked'} • Customer: {user.name || user.email}
              </AppText>
            </View>
            {!effectiveOnboardingId ? (
              <AppText variant="caption" color={colors.muted}>
                An active tenancy must be linked to your account before you can submit a maintenance request.
              </AppText>
            ) : null}

            <AppText variant="label" color={colors.ink} style={{ marginTop: spacing.xs, marginBottom: spacing.xs }}>
              Issue Category
            </AppText>
            <View style={styles.categoryPillsWrap}>
              {(['Plumbing', 'Electrical', 'Cleaning', 'Structural issue', 'Appliance', 'Other'] as MaintenanceCategory[]).map(cat => (
                <Pressable
                  key={cat}
                  style={[styles.categoryPill, maintenanceCategory === cat && styles.categoryPillActive]}
                  onPress={() => setMaintenanceCategory(cat)}
                  accessibilityRole="button">
                  <AppText
                    variant="caption"
                    color={maintenanceCategory === cat ? colors.white : colors.ink}
                    style={{ fontWeight: maintenanceCategory === cat ? '700' : '500' }}>
                    {cat}
                  </AppText>
                </Pressable>
              ))}
            </View>

            <TextField
              label="Issue Description"
              value={maintenanceDesc}
              onChangeText={setMaintenanceDesc}
              placeholder="Describe the issue in detail (e.g. water leakage, switch repair)..."
              multiline
              numberOfLines={3}
              style={{ minHeight: 70 }}
              required
            />

            <TextField
              label="Preferred Visit Date (Optional)"
              value={maintenanceVisitDate}
              onChangeText={setMaintenanceVisitDate}
              placeholder="YYYY-MM-DD (e.g. 2026-11-15)"
            />

            <View style={{ marginVertical: spacing.sm }}>
              <AppText variant="label" color={colors.ink} style={{ marginBottom: spacing.xs }}>
                Issue Photos (Optional JPG / PNG evidence)
              </AppText>
              <Button
                label={maintenancePhotos.length > 0 ? `+ Attach More Photos (${maintenancePhotos.length} selected)` : 'Attach Photo Evidence'}
                variant="outline"
                onPress={handlePickMaintenancePhoto}
              />
              {maintenancePhotos.length > 0 ? (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
                  {maintenancePhotos.map((f, i) => (
                    <View key={i} style={styles.photoChip}>
                      <Icon name="image" size={14} color={colors.primary} />
                      <AppText variant="caption" color={colors.ink} numberOfLines={1} style={{ maxWidth: 120 }}>
                        {f.name}
                      </AppText>
                    </View>
                  ))}
                </View>
              ) : null}
            </View>

            <Button
              label={submittingMaintenance ? 'Submitting Ticket...' : 'Submit Maintenance Request'}
              variant="primary"
              onPress={handleSubmitMaintenance}
              disabled={submittingMaintenance || !effectiveOnboardingId}
              loading={submittingMaintenance}
            />
          </Card>

          <Card style={styles.mainCard}>
            <SectionTitle
              title="Reported Issues History"
              subtitle="Live status of your maintenance tickets"
              icon="tool"
            />
            {operationErrors.maintenance ? (
              <View style={styles.emptyState}>
                <AppText variant="caption" color={colors.error} align="center">
                  Could not load maintenance history: {operationErrors.maintenance}
                </AppText>
                <Button
                  label="Retry"
                  variant="outline"
                  onPress={() => loadOperationLists(effectiveOnboardingId)}
                  style={styles.smallButton}
                />
              </View>
            ) : maintenanceList.length === 0 ? (
              <View style={styles.emptyState}>
                <Icon name="check" size={24} color={colors.success} />
                <AppText variant="body" color={colors.muted} style={{ marginTop: 8 }}>
                  No maintenance requests reported yet.
                </AppText>
              </View>
            ) : (
              <View style={styles.recordList}>
                {maintenanceList.map(item => (
                  <View key={item.id} style={styles.recordCard}>
                    <View style={styles.recordTitleRow}>
                      <View>
                        <AppText variant="label" color={colors.ink}>
                          {item.reference} • {item.category}
                        </AppText>
                        <AppText variant="caption" color={colors.muted}>
                          Submitted: {item.dateSubmitted} {item.preferredVisitDate ? `• Visit: ${item.preferredVisitDate}` : ''}
                        </AppText>
                      </View>
                      <View style={styles.statusPillBadge}>
                        <AppText variant="caption" color={colors.primary} style={{ fontWeight: '800', fontSize: 10 }}>
                          {item.status}
                        </AppText>
                      </View>
                    </View>
                    <AppText variant="body" color={colors.body} style={{ fontSize: 13, marginTop: 4 }}>
                      {item.description}
                    </AppText>
                  </View>
                ))}
              </View>
            )}
          </Card>
        </>
      ) : null}

      {/* Form 8 — Rent / Lease Renewal Request */}
      {activeSection === 'RENEWAL' ? (
        <>
          <Card style={styles.mainCard}>
            <SectionTitle
              title="Rent / Lease Renewal Request"
              subtitle="Request an extension for your existing residential tenancy"
              icon="clock"
            />

            <View style={styles.noticeBox}>
              <Icon name="shield" size={16} color={colors.primary} />
              <AppText variant="caption" color={colors.ink}>
                Tenancy: {effectiveOnboardingId ? `SIIPL-TNC-${effectiveOnboardingId}` : 'Not linked'} • Tenant: {user.name || user.email}
              </AppText>
            </View>
            {!effectiveOnboardingId ? (
              <AppText variant="caption" color={colors.muted}>
                An active tenancy must be linked to your account before you can request a renewal.
              </AppText>
            ) : null}

            <TextField
              label="Requested Extension Date"
              value={renewalEndDate}
              onChangeText={setRenewalEndDate}
              placeholder="YYYY-MM-DD (e.g. 2027-12-31)"
              required
            />

            <TextField
              label="Reason for Extension (Optional)"
              value={renewalReason}
              onChangeText={setRenewalReason}
              placeholder="E.g. extension by 12 months with mutual consent..."
              multiline
              numberOfLines={3}
              style={{ minHeight: 70 }}
            />

            <Button
              label={submittingRenewal ? 'Submitting Request...' : 'Submit Renewal Request'}
              variant="primary"
              onPress={handleSubmitRenewal}
              disabled={submittingRenewal || !effectiveOnboardingId}
              loading={submittingRenewal}
            />
          </Card>

          <Card style={styles.mainCard}>
            <SectionTitle
              title="Renewal Requests History"
              subtitle="Past and active extension requests"
              icon="clock"
            />
            {operationErrors.renewal ? (
              <View style={styles.emptyState}>
                <AppText variant="caption" color={colors.error} align="center">
                  Could not load renewal history: {operationErrors.renewal}
                </AppText>
                <Button
                  label="Retry"
                  variant="outline"
                  onPress={() => loadOperationLists(effectiveOnboardingId)}
                  style={styles.smallButton}
                />
              </View>
            ) : renewalList.length === 0 ? (
              <View style={styles.emptyState}>
                <AppText variant="body" color={colors.muted}>
                  No renewal requests submitted yet.
                </AppText>
              </View>
            ) : (
              <View style={styles.recordList}>
                {renewalList.map(item => (
                  <View key={item.id} style={styles.recordCard}>
                    <View style={styles.recordTitleRow}>
                      <View>
                        <AppText variant="label" color={colors.ink}>
                          {item.reference}
                        </AppText>
                        <AppText variant="caption" color={colors.muted}>
                          Requested End: {item.requestedExtensionDate} • Submitted: {item.dateSubmitted}
                        </AppText>
                      </View>
                      <View style={styles.statusPillBadge}>
                        <AppText variant="caption" color={colors.primary} style={{ fontWeight: '800', fontSize: 10 }}>
                          {item.status}
                        </AppText>
                      </View>
                    </View>
                    {item.reason ? (
                      <AppText variant="body" color={colors.body} style={{ fontSize: 13, marginTop: 4 }}>
                        Reason: {item.reason}
                      </AppText>
                    ) : null}
                  </View>
                ))}
              </View>
            )}
          </Card>
        </>
      ) : null}

      {/* Form 10 — Notice to Vacate / End Tenancy */}
      {activeSection === 'VACATE' ? (
        <>
          <Card style={styles.mainCard}>
            <SectionTitle
              title="Notice to Vacate"
              subtitle="Notify property management of your intention to end tenancy"
              icon="alert"
            />

            <View style={styles.noticeBox}>
              <Icon name="alert" size={16} color={colors.primary} />
              <AppText variant="caption" color={colors.ink}>
                Notice period is governed by your physical rental/lease agreement terms.
              </AppText>
            </View>
            {!effectiveOnboardingId ? (
              <AppText variant="caption" color={colors.muted}>
                A linked active tenancy is required before you can submit a vacate notice.
              </AppText>
            ) : null}

            <TextField
              label="Intended Vacating Date"
              value={vacateDate}
              onChangeText={setVacateDate}
              placeholder="YYYY-MM-DD (e.g. 2027-02-28)"
              required
            />

            <AppText variant="label" color={colors.ink} style={{ marginTop: spacing.xs, marginBottom: spacing.xs }}>
              Reason for Vacating
            </AppText>
            <View style={styles.categoryPillsWrap}>
              {(['Tenancy ending', 'Relocation', 'Personal reasons', 'Other'] as VacateReason[]).map(r => (
                <Pressable
                  key={r}
                  style={[styles.categoryPill, vacateReason === r && styles.categoryPillActive]}
                  onPress={() => setVacateReason(r)}
                  accessibilityRole="button">
                  <AppText
                    variant="caption"
                    color={vacateReason === r ? colors.white : colors.ink}
                    style={{ fontWeight: vacateReason === r ? '700' : '500' }}>
                    {r}
                  </AppText>
                </Pressable>
              ))}
            </View>

            <TextField
              label="Additional Comments (Optional)"
              value={vacateComments}
              onChangeText={setVacateComments}
              placeholder="Any move-out or key handover details..."
              multiline
              numberOfLines={3}
              style={{ minHeight: 70 }}
            />

            <Button
              label={submittingVacate ? 'Submitting Notice...' : 'Submit Notice to Vacate'}
              variant="primary"
              onPress={handleSubmitVacate}
              disabled={submittingVacate || !effectiveOnboardingId}
              loading={submittingVacate}
            />
          </Card>

          <Card style={styles.mainCard}>
            <SectionTitle
              title="Vacating Notices"
              subtitle="History of submitted move-out notices"
              icon="alert"
            />
            {operationErrors.vacate ? (
              <View style={styles.emptyState}>
                <AppText variant="caption" color={colors.error} align="center">
                  Could not load vacate notices: {operationErrors.vacate}
                </AppText>
                <Button
                  label="Retry"
                  variant="outline"
                  onPress={() => loadOperationLists(effectiveOnboardingId)}
                  style={styles.smallButton}
                />
              </View>
            ) : vacateList.length === 0 ? (
              <View style={styles.emptyState}>
                <AppText variant="body" color={colors.muted}>
                  No active notice to vacate registered.
                </AppText>
              </View>
            ) : (
              <View style={styles.recordList}>
                {vacateList.map(item => (
                  <View key={item.id} style={styles.recordCard}>
                    <View style={styles.recordTitleRow}>
                      <View>
                        <AppText variant="label" color={colors.ink}>
                          {item.reference} • {item.reason}
                        </AppText>
                        <AppText variant="caption" color={colors.muted}>
                          Intended Date: {item.intendedVacatingDate} • Submitted: {item.dateSubmitted}
                        </AppText>
                      </View>
                      <View style={styles.statusPillBadge}>
                        <AppText variant="caption" color={colors.primary} style={{ fontWeight: '800', fontSize: 10 }}>
                          {item.status}
                        </AppText>
                      </View>
                    </View>
                    {item.comments ? (
                      <AppText variant="body" color={colors.body} style={{ fontSize: 13, marginTop: 4 }}>
                        {item.comments}
                      </AppText>
                    ) : null}
                  </View>
                ))}
              </View>
            )}
          </Card>
        </>
      ) : null}

      {activeSection === 'SETTINGS' ? (
        <Card style={styles.mainCard}>
          <SectionTitle title="Account Settings" subtitle="Customer account details" icon="settings" />
          <View style={styles.fields}>
            {[
              ['Full Name', user.name || 'Customer'],
              ['Email Address', user.email || 'Not provided'],
              ['Phone Number', user.phone || 'Not provided'],
              ['Role', user.role || 'CUSTOMER'],
              ['Application ID', activeApplicationId || user.applicationId || 'Not linked'],
              ['Onboarding ID', user.onboardingId || effectiveOnboardingId || 'Not linked'],
            ].map(([label, val]) => (
              <View key={label} style={styles.fieldRow}>
                <AppText variant="caption" color={colors.muted} style={styles.fieldLabel}>{label}</AppText>
                <AppText variant="caption" color={colors.ink} style={styles.fieldValue}>{String(val)}</AppText>
              </View>
            ))}
          </View>
        </Card>
      ) : null}

      {activeSection !== 'OVERVIEW' ? (
        <Pressable
          style={styles.backHome}
          onPress={() => setActiveSection('OVERVIEW')}
          accessibilityRole="button"
          accessibilityLabel="Back to Tenant Hub">
          <Icon name="arrowLeft" size={16} color="#17365D" />
          <AppText variant="label" color="#17365D">Back to Tenant Hub</AppText>
        </Pressable>
      ) : hasStackHeader ? (
        <Pressable
          style={styles.backHome}
          onPress={() => nav.navigate('Tabs', { screen: 'DashboardTab' })}
          accessibilityRole="button"
          accessibilityLabel="Back to Home">
          <Icon name="home" size={16} color="#17365D" />
          <AppText variant="label" color="#17365D">Back to Home</AppText>
        </Pressable>
      ) : null}

      <View style={styles.footerNote}>
        <Icon name="shield" size={15} color={colors.muted} />
        <AppText variant="caption" color={colors.muted} style={styles.footerText}>
          KYC files and payments are protected by encrypted verification APIs.
        </AppText>
      </View>
      </Screen>

      <Modal
        visible={razorpayCheckout !== null}
        animationType="slide"
        onRequestClose={() => setRazorpayCheckout(null)}>
        <View style={{ flex: 1, backgroundColor: colors.white, paddingTop: insets.top, paddingBottom: insets.bottom }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.border }}>
            <AppText variant="h3" color={colors.ink} style={{ flex: 1 }} numberOfLines={1}>
              {razorpayCheckout?.description || 'Razorpay Checkout'}
            </AppText>
            <Pressable
              onPress={() => setRazorpayCheckout(null)}
              accessibilityRole="button"
              accessibilityLabel="Close Razorpay checkout"
              style={{ padding: 6 }}>
              <Icon name="x" size={20} color={colors.ink} />
            </Pressable>
          </View>
          {razorpayCheckout ? (
            <WebView
              originWhitelist={['*']}
              source={{
                html: buildRazorpayCheckoutHtml(
                  razorpayCheckout.order,
                  razorpayCheckout.description,
                  user,
                ),
                baseUrl: 'https://checkout.razorpay.com',
              }}
              javaScriptEnabled
              domStorageEnabled
              startInLoadingState
              renderLoading={() => (
                <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
                  <ActivityIndicator size="large" color={colors.primary} />
                </View>
              )}
              onMessage={event => {
                void handleRazorpayMessage(event.nativeEvent.data);
              }}
            />
          ) : null}
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screenRoot: {
    flex: 1,
    backgroundColor: '#F4F7FB',
  },
  fixedTopBar: {
    backgroundColor: '#17365D',
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.md,
    borderBottomLeftRadius: 22,
    borderBottomRightRadius: 22,
    shadowColor: '#0F2440',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.14,
    shadowRadius: 12,
    elevation: 6,
    zIndex: 10,
  },
  topAppBarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  subHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  backToHubPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.24)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 99,
  },
  backToHubText: {
    fontSize: 12,
    fontWeight: '700',
  },
  headerRefreshBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  header: { marginBottom: spacing.sm },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 2,
  },
  brandDot: {
    width: 7,
    height: 7,
    borderRadius: radius.pill,
    backgroundColor: '#940106',
  },
  eyebrow: { fontWeight: '800', letterSpacing: 0.9, fontSize: 10 },
  title: { fontWeight: '900', marginBottom: 2 },
  headerSubtitle: { fontSize: 12, lineHeight: 16 },
  portalTabs: {
    gap: 8,
    paddingTop: 12,
    paddingHorizontal: 2,
    paddingBottom: 2,
  },
  portalTab: {
    minHeight: 34,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
  },
  portalTabSelected: {
    backgroundColor: '#FFFFFF',
    borderColor: '#FFFFFF',
  },
  portalTabText: { fontSize: 11.5, fontWeight: '600' },
  portalTabTextSelected: { fontWeight: '800' },
  hubInviteBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#FFFBEB',
    borderWidth: 1.5,
    borderColor: '#F59E0B',
    borderRadius: 18,
    padding: 14,
    marginBottom: spacing.md,
  },
  hubInviteIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#FEF3C7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  hubAppSwitcher: {
    gap: 8,
    paddingBottom: spacing.sm,
    marginBottom: spacing.xs,
  },
  hubAppChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 99,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#DCE5F0',
  },
  hubAppChipSelected: {
    backgroundColor: '#17365D',
    borderColor: '#17365D',
  },
  hubAppChipDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#CBD5E1',
  },
  residencyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: '#DCE5F0',
    marginBottom: spacing.md,
    shadowColor: '#17365D',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 4,
  },
  residencyCardTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  residencyTagRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 4,
  },
  residencyTypeTag: {
    backgroundColor: '#EEF4FA',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  residencyTypeTagTeal: {
    backgroundColor: '#FDF2F2',
  },
  residencyTitle: {
    fontSize: 18,
    fontWeight: '800',
    lineHeight: 23,
  },
  residencyStatusPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 99,
    borderWidth: 1,
  },
  residencyStatsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 14,
  },
  residencyStatBox: {
    flex: 1,
    backgroundColor: '#F4F7FB',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  residencyStatLabel: {
    fontSize: 10,
    fontWeight: '600',
  },
  residencyStatValue: {
    fontSize: 12,
    fontWeight: '800',
    marginTop: 2,
  },
  journeyWrap: {
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#EDF2F7',
  },
  journeyHeader: {
    marginBottom: 10,
  },
  journeyStepsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  journeyStepItem: {
    flex: 1,
    alignItems: 'center',
  },
  journeyCircle: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#F1F5F9',
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  journeyCircleDone: {
    backgroundColor: '#940106',
    borderColor: '#940106',
  },
  journeyCircleActive: {
    backgroundColor: '#EEF4FA',
    borderColor: '#17365D',
    borderWidth: 2,
  },
  journeyInnerDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: '#94A3B8',
  },
  nextActionBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 14,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
  },
  nextActionTeal: {
    backgroundColor: '#FDF2F2',
    borderColor: '#CBEAE3',
  },
  nextActionNavy: {
    backgroundColor: '#EEF4FA',
    borderColor: '#DCE5F0',
  },
  nextActionAmber: {
    backgroundColor: '#FFFBEB',
    borderColor: '#FDE68A',
  },
  nextActionCtaPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 99,
  },
  hubSectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
    marginTop: 2,
  },
  hubSectionBar: {
    width: 4,
    height: 18,
    borderRadius: 2,
    backgroundColor: '#940106',
  },
  serviceGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 12,
    marginBottom: spacing.md,
  },
  serviceTile: {
    width: '48.2%',
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: '#DCE5F0',
    shadowColor: '#17365D',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  serviceTileTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
    gap: 6,
  },
  serviceIconSquircle: {
    width: 40,
    height: 40,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  serviceMicroBadge: {
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 99,
    maxWidth: '58%',
  },
  serviceTileTitle: {
    fontSize: 14,
    fontWeight: '800',
  },
  serviceTileSub: {
    fontSize: 11.5,
    marginTop: 2,
  },
  hubAccountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: '#DCE5F0',
    marginBottom: spacing.md,
  },
  mainCard: {
    padding: spacing.md,
    marginBottom: spacing.md,
    borderRadius: 18,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: '#DCE5F0',
    ...shadow.card,
  },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.md },
  formSection: { marginTop: spacing.md },
  invitationDetails: {
    gap: spacing.xs,
    padding: spacing.md,
    marginBottom: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.softBg,
  },
  kycLocked: {
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.lg,
    borderRadius: radius.md,
    backgroundColor: colors.softBg,
  },
  sectionIcon: {
    width: 40,
    height: 40,
    borderRadius: radius.lg,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionHeadingText: { flex: 1 },
  onboardingContent: { gap: spacing.sm },
  statusBadge: {
    alignSelf: 'flex-start',
    backgroundColor: colors.primaryLight,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  statusText: { fontSize: 11, fontWeight: '800' },
  fields: {
    gap: 2,
    marginVertical: 4,
    backgroundColor: colors.white,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
  },
  fieldRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#F1F5F9',
  },
  fieldLabel: {
    fontWeight: '600',
    color: colors.muted,
    flex: 1,
    marginRight: spacing.sm,
  },
  fieldValue: {
    fontWeight: '700',
    color: colors.ink,
    textAlign: 'right',
  },
  stepsWrap: { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: spacing.md, marginTop: spacing.lg },
  handoverSection: { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: spacing.md, marginTop: spacing.md },
  stepsTitle: { fontWeight: '800', letterSpacing: 0.7, marginBottom: spacing.sm },
  stepRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xs },
  stepText: { flex: 1 },
  stepMarker: {
    width: 23,
    height: 23,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyState: { alignItems: 'center', padding: spacing.md },
  emptyTitle: { marginTop: spacing.sm },
  message: { lineHeight: 20 },
  accountNotice: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    padding: spacing.md,
    marginBottom: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.warningBg,
  },
  accountNoticeText: { flex: 1, lineHeight: 19 },
  errorBox: { gap: spacing.sm, alignItems: 'flex-start' },
  smallButton: { minHeight: 38, paddingVertical: spacing.xs },
  recordList: { gap: spacing.sm },
  recordCard: {
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: '#F8FAFC',
    padding: spacing.md,
    gap: spacing.xs,
  },
  recordTitleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: 4,
  },
  recordTitleLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs + 2,
    flex: 1,
  },
  recordDocIcon: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  recordTitle: { flex: 1, fontWeight: '700' },
  recordButton: { marginTop: spacing.xs, minHeight: 40 },
  sectionDivider: { height: 1, backgroundColor: colors.border, marginVertical: spacing.lg },
  searchPropertyButton: { marginBottom: spacing.md },
  selectedProperty: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    marginBottom: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.primaryLight,
  },
  selectedPropertyText: { flex: 1 },
  unavailableCard: { alignItems: 'center', paddingVertical: spacing.xxl },
  unavailableIcon: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.softBg,
    marginBottom: spacing.md,
  },
  emptyDescription: { lineHeight: 20, marginTop: spacing.xs },
  backHome: {
    minHeight: 46,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    marginBottom: spacing.md,
    borderRadius: 14,
    backgroundColor: '#EEF4FA',
    borderWidth: 1,
    borderColor: '#DCE5F0',
  },
  accessCard: {
    alignItems: 'center',
    padding: spacing.xl,
    marginTop: spacing.xl,
    borderRadius: radius.xl,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadow.card,
  },
  heroIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
  },
  accessDescription: { lineHeight: 20, marginTop: spacing.xs, marginBottom: spacing.lg },
  pickFile: {
    minHeight: 72,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    borderStyle: 'dashed',
    borderRadius: radius.md,
    padding: spacing.sm,
    marginBottom: spacing.md,
  },
  pickIcon: {
    width: 46,
    height: 46,
    borderRadius: radius.md,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  preview: { width: 46, height: 46, borderRadius: radius.md, backgroundColor: colors.softBg },
  pickText: { flex: 1 },
  documentTypes: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginVertical: spacing.sm },
  applicationTabs: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginBottom: spacing.md },
  propertyOptions: { gap: spacing.sm, marginBottom: spacing.md },
  propertyOption: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: spacing.xs,
  },
  propertyOptionSelected: { borderColor: colors.primary, backgroundColor: colors.primaryLight },
  propertyOptionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  visitInfo: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginTop: spacing.xs },
  visitInfoText: { flex: 1 },
  propertyKind: { fontWeight: '800', letterSpacing: 0.6 },
  occupantFields: { flexDirection: 'row', gap: spacing.md },
  occupantInput: { minWidth: 0 },
  consentRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.sm },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  consentText: { flex: 1, lineHeight: 19 },
  privacyLink: { alignSelf: 'flex-start', marginLeft: 30, marginBottom: spacing.sm },
  applicationTab: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  documentType: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  documentTypeSelected: { backgroundColor: colors.primaryLight, borderColor: colors.primary },
  noticeBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: '#F8FAFC',
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: spacing.md,
  },
  categoryPillsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
    marginBottom: spacing.md,
  },
  categoryPill: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
  },
  categoryPillActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  photoChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.softBg,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
  },
  statusPillBadge: {
    backgroundColor: '#FFF7ED',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: '#FED7AA',
  },
  footerNote: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: spacing.xs, marginVertical: spacing.md },
  footerText: { flexShrink: 1 },
});
