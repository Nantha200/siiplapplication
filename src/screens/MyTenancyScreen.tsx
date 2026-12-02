import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AppState,
  Alert,
  Image,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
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
  acknowledgeTenantKeyHandover,
  getTenantOnboardingTimeline,
  getTenantKeyHandovers,
  getTenantPayments,
  getTenantMoveInStage,
  getTenantLeaseDetails,
  getTenantPaymentHistory,
  type TenantOnboardingTimeline,
  type TenantKeyHandover,
  type TenantPayment,
} from '../api/tenantWorkflow';
import { tenantPaymentStore } from '../utils/tenantPaymentStore';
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

const PORTAL_SECTIONS: Array<{ id: PortalSection; title: string; icon: 'fileText' | 'inbox' | 'check' | 'calendar' | 'layers' | 'settings' }> = [
  { id: 'APPLICATION', title: 'My Application', icon: 'fileText' },
  { id: 'KYC', title: 'Documents / KYC', icon: 'inbox' },
  { id: 'AGREEMENTS', title: 'Agreements', icon: 'check' },
  { id: 'PAYMENTS', title: 'Payments', icon: 'calendar' },
  { id: 'PROGRESS', title: 'Move-In & Keys', icon: 'layers' },
  { id: 'SETTINGS', title: 'Settings', icon: 'settings' },
];

const KYC_DOCUMENT_TYPES: Array<{ value: TenantKycDocumentType; label: string }> = [
  { value: 'IDENTITY', label: 'Identity' },
  { value: 'ADDRESS_PROOF', label: 'Address proof' },
  { value: 'INCOME_PROOF', label: 'Income proof' },
  { value: 'EMPLOYMENT_PROOF', label: 'Employment proof' },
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
        const isCorrection = rawDocStatus === 'CORRECTION_REQUIRED';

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
                  isAccepted ? { backgroundColor: '#DCFCE7', borderColor: '#BBF7D0', borderWidth: 1 } :
                    isRejected ? { backgroundColor: '#FEE2E2', borderColor: '#FECACA', borderWidth: 1 } :
                      { backgroundColor: '#FEF3C7', borderColor: '#FDE68A', borderWidth: 1 }
                ]}>
                  <AppText variant="caption" style={[
                    styles.statusText,
                    { color: isAccepted ? '#15803D' : isRejected ? '#B91C1C' : '#B45309' }
                  ]}>
                    {humanizeKey(rawDocStatus)}
                  </AppText>
                </View>
              ) : null}
            </View>
            {reviewReason ? (
              <View style={[styles.noticeBox, { backgroundColor: isAccepted ? '#F0FDF4' : '#FFF7ED', borderColor: isAccepted ? '#BBF7D0' : '#FED7AA', marginBottom: spacing.xs }]}>
                <Icon name={isAccepted ? 'check' : 'alert'} size={14} color={isAccepted ? '#16A34A' : '#EA580C'} />
                <AppText variant="caption" color={isAccepted ? '#14532D' : '#9A3412'} style={{ flex: 1, fontWeight: '600' }}>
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

export function MyTenancyScreen() {
  const insets = useSafeAreaInsets();
  const nav = useNavigation<Nav>();
  const route = useRoute<RouteProp<RootStackParamList, 'MyTenancy'>>();
  const [user, setUser] = useState<UserProfile | null>(() => sessionStore.getUser());
  const [activeSection, setActiveSection] = useState<PortalSection>('APPLICATION');
  const [applications, setApplications] = useState<DataRecord[]>([]);
  const [availableProperties, setAvailableProperties] = useState<RentProperty[]>([]);
  const [propertyVisits, setPropertyVisits] = useState<PropertyVisitBooking[]>([]);
  const [feedbackRequests, setFeedbackRequests] = useState<FeedbackRequestItem[]>([]);
  const [propertySearchOpen, setPropertySearchOpen] = useState(false);
  const [propertySearchLoading, setPropertySearchLoading] = useState(false);
  const [propertySearchLoaded, setPropertySearchLoaded] = useState(false);
  const [activeApplicationId, setActiveApplicationId] = useState<string | null>(null);
  const [application, setApplication] = useState<unknown>(null);
  const [onboarding, setOnboarding] = useState<unknown>(null);
  const [documents, setDocuments] = useState<unknown>(null);
  const [kycRequests, setKycRequests] = useState<DataRecord[]>([]);
  const [agreements, setAgreements] = useState<unknown>(null);
  const [agreementStatuses, setAgreementStatuses] = useState<Record<string, unknown>>({});
  const [agreementFiles, setAgreementFiles] = useState<Record<string, TenantKycFile>>({});
  const [agreementLoading, setAgreementLoading] = useState(false);
  const [agreementActionId, setAgreementActionId] = useState<string | null>(null);
  const [tenantPayments, setTenantPayments] = useState<TenantPayment[]>([]);
  const [rentPayments, setRentPayments] = useState<DataRecord[]>([]);
  const [paymentsLoading, setPaymentsLoading] = useState(false);
  const [paymentError, setPaymentError] = useState('');
  const [paymentActionId, setPaymentActionId] = useState<string | null>(null);

  const [leaseDetails, setLeaseDetails] = useState<Record<string, unknown> | null>(null);
  const [paymentHistory, setPaymentHistory] = useState<Record<string, unknown> | null>(null);
  const [moveInStage, setMoveInStage] = useState<Record<string, unknown> | null>(null);
  const [moveInStageLoading, setMoveInStageLoading] = useState(false);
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

  const effectiveOnboardingId =
    user?.onboardingId ??
    activeApplicationId ??
    user?.applicationId ??
    (isRecord(unwrap(application)) ? getValue(unwrap(application) as DataRecord, ['onboardingId', 'tenantOnboardingId', 'onboardingCaseId', 'onboardingRecordId']) : undefined) ??
    (applications[0] ? getValue(applications[0], ['onboardingId', 'tenantOnboardingId', 'onboardingCaseId', 'onboardingRecordId', 'id']) : undefined);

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

    setLoading(true);
    setErrors({});
    setApplications([]);
    setApplication(null);
    setOnboarding(null);
    setDocuments(null);
    setKycRequests([]);
    const nextErrors: Record<string, string> = {};
    const [applicationsResult, onboardingResult, invitationsResult, feedbackResult] = await Promise.allSettled([
      getMyTenantApplications(),
      customer.onboardingId ? getTenantOnboarding(customer.onboardingId) : Promise.resolve(null),
      getMyTenantInvitations(),
      getMyFeedbackRequests(),
    ]);

    if (invitationsResult.status === 'fulfilled') {
      setInvitations(invitationsResult.value);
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

    if (onboardingResult.status === 'fulfilled') setOnboarding(onboardingResult.value);
    else nextErrors.onboarding = toApiError(onboardingResult.reason).message;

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
    setActiveApplicationId(selectedId || null);

    if (selectedId) {
      const [applicationResult, documentsResult, kycRequestsResult] = await Promise.allSettled([
        getTenantApplication(selectedId),
        getTenantKycDocuments(selectedId),
        getTenantKycRequests(selectedId),
      ]);
      if (applicationResult.status === 'fulfilled') setApplication(applicationResult.value);
      else {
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
    }

    let resolvedOnboardingId = customer.onboardingId;
    if (!resolvedOnboardingId && selectedApplication) {
      const fromSel = getValue(selectedApplication, ['onboardingId', 'tenantOnboardingId', 'onboardingCaseId', 'onboardingRecordId'])
        ?? (typeof selectedApplication.onboarding === 'object' && selectedApplication.onboarding !== null ? (selectedApplication.onboarding as DataRecord).id as (string | number) : undefined);
      if (fromSel) resolvedOnboardingId = fromSel;
    }

    if (!resolvedOnboardingId && selectedId) {
      resolvedOnboardingId = selectedId;
    }

    if (resolvedOnboardingId && !customer.onboardingId) {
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

    if (resolvedOnboardingId && (!onboardingResult || onboardingResult.status !== 'fulfilled')) {
      try {
        const freshOnboarding = await getTenantOnboarding(resolvedOnboardingId);
        if (freshOnboarding) {
          setOnboarding(freshOnboarding);
          delete nextErrors.onboarding;
        }
      } catch {
        // Fallback: onboarding endpoint might not exist
      }
    }

    setErrors(nextErrors);
    setLoading(false);
    setRefreshing(false);
  }, []);

  const loadSafely = useCallback(() => {
    const paramAppId = route.params?.applicationId != null ? String(route.params.applicationId) : undefined;
    const preferredId = paramAppId || activeApplicationId || undefined;
    const preferLatest = route.params?.preferLatest ?? !preferredId;
    loadData(preferredId, preferLatest).catch(error => {
      setErrors({ screen: toApiError(error).message });
      setLoading(false);
      setRefreshing(false);
    });
  }, [activeApplicationId, loadData, route.params?.applicationId, route.params?.preferLatest]);

  const loadMoveInStage = useCallback(async () => {
    const onboardingId = user?.onboardingId ?? effectiveOnboardingId;
    if (!onboardingId) {
      setMoveInStage(null);
      return;
    }
    setMoveInStageLoading(true);
    try {
      const stage = await getTenantMoveInStage(onboardingId);
      setMoveInStage(stage);
    } catch {
      // Move-in stage endpoint optional/graceful fallback
    } finally {
      setMoveInStageLoading(false);
    }
  }, [effectiveOnboardingId, user?.onboardingId]);

  const loadPayments = useCallback(async () => {
    const onboardingId = user?.onboardingId ?? effectiveOnboardingId;
    if (!onboardingId) {
      setTenantPayments([]);
      setRentPayments([]);
      setLeaseDetails(null);
      setPaymentHistory(null);
      setPaymentError('');
      return;
    }
    setPaymentsLoading(true);
    setPaymentError('');
    try {
      const [payments, rentList, lease, history] = await Promise.all([
        getTenantPayments(onboardingId),
        getTenantRentPayments().catch(() => []),
        getTenantLeaseDetails(onboardingId).catch(() => null),
        getTenantPaymentHistory(onboardingId).catch(() => null),
      ]);
      setTenantPayments(payments);
      setRentPayments(rentList as DataRecord[]);
      setLeaseDetails(lease);
      setPaymentHistory(history);
      payments.forEach(payment => {
        if (payment.status === 'PAID' || payment.status === 'REFUNDED' || payment.status === 'FAILED') {
          delete paymentIdempotencyKeys.current[String(payment.id)];
        }
      });
    } catch (error) {
      setPaymentError(toApiError(error).message);
    } finally {
      setPaymentsLoading(false);
    }
  }, [effectiveOnboardingId, user?.onboardingId]);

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

  useEffect(() => {
    return tenantPaymentStore.subscribe(() => {
      void loadPayments();
    });
  }, [loadPayments]);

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
        loadOperationLists(user?.onboardingId ?? effectiveOnboardingId);
      }
      return undefined;
    }, [effectiveOnboardingId, loadOperationLists, loadSafely, user?.onboardingId, user?.role]),
  );

  useEffect(() => {
    if (!route.params?.section) return;
    setActiveSection(route.params.section);
    nav.setParams({ section: undefined });
  }, [nav, route.params?.section]);

  const loadAgreements = useCallback(async (explicitId?: string | number) => {
    const onboardingId = explicitId ?? user?.onboardingId ?? sessionStore.getUser()?.onboardingId ?? effectiveOnboardingId;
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

  useEffect(() => {
    if (activeSection === 'AGREEMENTS' && user?.role === 'CUSTOMER') {
      loadAgreements();
    }
  }, [activeSection, effectiveOnboardingId, loadAgreements, user?.onboardingId, user?.role]);

  const handleRefresh = () => {
    setRefreshing(true);
    // Also try to fetch the latest profile from the server so onboardingId is
    // resolved even if it was missing at login time.
    refreshCustomerProfile().catch(() => { });
    loadSafely();
    loadOperationLists(user?.onboardingId ?? effectiveOnboardingId);
    if (activeSection === 'AGREEMENTS') {
      loadAgreements(effectiveOnboardingId);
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
        type: file.type || 'application/pdf',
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
    setActiveApplicationId(applicationId);
    setApplication(null);
    setDocuments(null);
    setErrors(current => {
      const remaining = { ...current };
      delete remaining.application;
      delete remaining.documents;
      return remaining;
    });
    setLoading(true);
    const [applicationResult, documentsResult] = await Promise.allSettled([
      getTenantApplication(applicationId),
      getTenantKycDocuments(applicationId),
    ]);
    if (applicationResult.status === 'fulfilled') setApplication(applicationResult.value);
    else setErrors(current => ({ ...current, application: toApiError(applicationResult.reason).message }));
    if (documentsResult.status === 'fulfilled') setDocuments(documentsResult.value);
    else setErrors(current => ({ ...current, documents: toApiError(documentsResult.reason).message }));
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
      const accepted = await acceptTenantInvitationByToken(decodeURIComponent(target.token));
      setSelectedInvitation(accepted);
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
    const invitationId = route.params?.invitationId;
    const invitationToken = route.params?.invitationToken;
    if (invitationId != null) {
      const invitation = invitations.find(item => String(item.invitationId) === String(invitationId));
      if (!invitation) return;

      setActiveSection('APPLICATION');
      if (invitation.status.toUpperCase() === 'ACCEPTED') {
        setSelectedInvitation(invitation);
        nav.setParams({ invitationId: undefined, invitationToken: undefined, section: undefined });
        return;
      }

      if (
        invitation.status.toUpperCase() !== 'SENT' ||
        autoAcceptingInvitationIds.current.has(String(invitationId))
      ) {
        return;
      }

      autoAcceptingInvitationIds.current.add(String(invitationId));
      handleAcceptInvitation(invitation).finally(() => {
        nav.setParams({ invitationId: undefined, invitationToken: undefined, section: undefined });
      });
      return;
    }

    if (!invitationToken) return;
    setActiveSection('APPLICATION');
    const tokenKey = `token:${invitationToken}`;
    if (autoAcceptingInvitationIds.current.has(tokenKey)) return;
    autoAcceptingInvitationIds.current.add(tokenKey);
    handleAcceptInvitationToken(invitationToken).finally(() => {
      nav.setParams({ invitationId: undefined, invitationToken: undefined, section: undefined });
    });
  }, [
    handleAcceptInvitation,
    handleAcceptInvitationToken,
    invitations,
    nav,
    route.params?.invitationId,
    route.params?.invitationToken,
  ]);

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
      const payload: TenantApplicationPayload = {
        propertyType: propType,
        intendedMoveInDate: moveInDate,
        expectedDuration: expectedDuration.trim(),
        customerMessage: customerMessage.trim(),
        numberOfOccupants: adults + children,
        numberOfAdults: adults,
        numberOfChildren: children,
        privacyConsentAccepted: true,
        accuracyDeclarationAccepted: true,
        privacyConsentVersion: '1.0',
      };
      if (selectedInvitation?.invitationId) {
        payload.invitationId = selectedInvitation.invitationId;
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
      if (customerMessage.trim()) {
        payload.customerMessage = customerMessage.trim();
        payload.additionalNotes = customerMessage.trim();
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
    return (
      <Screen
        padded={false}
        contentContainerStyle={{
          paddingTop: Math.max(insets.top + spacing.xs, Platform.select({ ios: 48, default: 20 })),
          paddingBottom: Math.max(insets.bottom + 96, spacing.xxl),
          paddingHorizontal: spacing.md,
        }}>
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
      </Screen>
    );
  }

  const onboardingRecord = isRecord(unwrap(onboarding)) ? unwrap(onboarding) as DataRecord : null;
  const applicationRecord = isRecord(unwrap(application))
    ? unwrap(application) as DataRecord
    : applications[0] ?? null;
  const applicationStatus = getValue(applicationRecord ?? {}, ['status', 'applicationStatus'])?.toUpperCase();
  const applicationApproved = applicationStatus === 'APPROVED';
  const canWithdraw = !!activeApplicationId && !!applicationStatus
    && ['SUBMITTED', 'UNDER_REVIEW', 'INFORMATION_REQUESTED'].includes(applicationStatus);
  const trackerRecord = onboardingRecord && isRecord(onboardingRecord.tracker)
    ? onboardingRecord.tracker
    : onboardingRecord;
  const onboardingStatus = getValue(trackerRecord ?? {}, ['status', 'onboardingStatus', 'applicationStatus', 'currentStage', 'stage']);
  const documentRecords = toRecords(documents, ['documents', 'kycDocuments', 'items', 'content']);
  const requestedKycTypes = Array.from(new Set(kycRequests.flatMap(request => {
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
  const kycDocumentTypes = requestedKycTypes.length ? requestedKycTypes : KYC_DOCUMENT_TYPES;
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

  return (
    <View style={styles.screenRoot}>
      <View
        style={[
          styles.fixedTopBar,
          {
            paddingTop: hasStackHeader
              ? spacing.md
              : Math.max(insets.top + spacing.sm, Platform.select({ ios: 54, default: 24 })),
          },
        ]}>
        <View style={styles.header}>
          <View style={styles.brandRow}>
            <View style={styles.brandDot} />
            <AppText variant="caption" color={colors.primary} style={styles.eyebrow}>
              CUSTOMER PORTAL
            </AppText>
          </View>
          <AppText variant="h2" color={colors.ink} style={styles.title}>Tenant Portal</AppText>
          <AppText variant="body" color={colors.muted} style={styles.headerSubtitle}>
            View your application, documents and tenancy progress.
          </AppText>
        </View>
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
                <Icon name={section.icon} size={14} color={selected ? colors.primary : colors.muted} />
                <AppText
                  variant="caption"
                  color={selected ? colors.primary : colors.body}
                  style={[styles.portalTabText, selected && styles.portalTabTextSelected]}>
                  {section.title}
                </AppText>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      <Screen
        padded={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} colors={[colors.primary]} />}
        contentContainerStyle={{
          paddingTop: spacing.md,
          paddingBottom: Math.max(insets.bottom + 96, spacing.xxl),
          paddingHorizontal: spacing.md,
        }}>
      {!selectedInvitation && !user.onboardingId && applications.length === 0 && !loading && !errors.application ? (
        <View style={styles.accountNotice}>
          <Icon name="alert" size={18} color={colors.warning} />
          <AppText variant="caption" color={colors.body} style={styles.accountNoticeText}>
            Your account has no tenant application yet. Applications will appear here after submission.
          </AppText>
        </View>
      ) : null}
      {errors.screen ? (
        <View style={styles.errorBox}>
          <AppText variant="caption" color={colors.error}>{errors.screen}</AppText>
          <Button label="Retry" variant="outline" onPress={handleRefresh} fullWidth={false} style={styles.smallButton} />
        </View>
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
                return (
                  <View key={`invitation-property-${group.key}`} style={{ backgroundColor: '#FFFFFF', padding: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: '#FDE68A', marginBottom: spacing.sm }}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                      <AppText variant="label" color={colors.ink}>
                        Ref: {invitation.invitationReference}
                      </AppText>
                      <View style={{ backgroundColor: '#EFF6FF', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 12 }}>
                        <AppText variant="caption" color="#2563EB" style={{ fontWeight: '700' }}>
                          {invitation.propertyType || 'RENT'} • ID {invitation.propertyId}
                        </AppText>
                      </View>
                    </View>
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
                      label="Accept Invitation & Apply"
                      onPress={() => handleAcceptInvitation(invitation)}
                      loading={acceptingInvitationId === invitation.invitationId}
                      disabled={!!acceptingInvitationId || !!pendingInvitationAcceptance}
                    />
                  </View>
                );
              })}
            </Card>
          ) : null}

          <Card style={[styles.mainCard, selectedInvitation && { display: 'none' }]}>
            <SectionTitle title="My Application" subtitle="Your submitted tenant applications" icon="fileText" />
            {applications.length > 1 ? (
              <View style={styles.applicationTabs}>
                {applications.map((record, index) => {
                  const id = getValue(record, ['applicationId', 'id']);
                  if (!id) return null;
                  const selected = id === activeApplicationId;
                  return (
                    <Pressable
                      key={`${id}-${index}`}
                      onPress={() => handleSelectApplication(id)}
                      style={[styles.applicationTab, selected && styles.documentTypeSelected]}
                      accessibilityRole="button"
                      accessibilityState={{ selected }}>
                      <AppText variant="caption" color={selected ? colors.primary : colors.body}>
                        {`Application ${id}`}
                      </AppText>
                    </Pressable>
                  );
                })}
              </View>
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
                        <View key={`flag-${idx}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: item.verified ? '#DCFCE7' : '#F1F5F9', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 12 }}>
                          <Icon name={item.verified ? 'check' : 'clock'} size={12} color={item.verified ? '#15803D' : '#64748B'} />
                          <AppText variant="caption" style={{ fontSize: 11, fontWeight: '700', color: item.verified ? '#15803D' : '#64748B' }}>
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
              <SectionTitle
                title={selectedInvitation ? 'Tenant application' : 'Apply for a property'}
                subtitle={selectedInvitation
                  ? 'Complete your application using this property invitation'
                  : 'Submit a tenant application'}
                icon="fileText"
              />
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
                <View style={[styles.selectedProperty, { backgroundColor: '#ECFDF5', borderColor: '#10B981', borderWidth: 1 }]}>
                  <Icon name="check" size={18} color="#059669" />
                  <View style={{ flex: 1 }}>
                    <AppText variant="caption" style={{ fontWeight: '800', color: '#065F46' }}>
                      Applying via Invitation: {selectedInvitation.invitationReference}
                    </AppText>
                    <AppText variant="caption" color="#047857">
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
                <TextField
                  label="Preferred for"
                  placeholder="Family, boys, or girls"
                  value={preferredFor}
                  onChangeText={setPreferredFor}
                />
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
                <TextField
                  label="Employment status"
                  value={employmentStatus}
                  onChangeText={setEmploymentStatus}
                />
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
                  <TextField
                    label="Preferred contact method"
                    value={preferredContactMethod}
                    onChangeText={setPreferredContactMethod}
                  />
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
                  I accept the Privacy Policy (version v1).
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
                  <AppText variant="caption" color={colors.muted}>
                    No server-configured document requests were returned. The available general categories may be rejected if they were not requested.
                  </AppText>
                ) : null}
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
          {/* Live Move-In Stage Readiness Banner */}
          {moveInStage ? (
            <View
              style={[
                styles.recordCard,
                {
                  borderColor:
                    String(moveInStage.stage || moveInStage.status) === 'READY_FOR_MOVE_IN'
                      ? '#86EFAC'
                      : String(moveInStage.stage || moveInStage.status) === 'COMPLETED'
                        ? '#93C5FD'
                        : '#FED7AA',
                  backgroundColor:
                    String(moveInStage.stage || moveInStage.status) === 'READY_FOR_MOVE_IN'
                      ? '#F0FDF4'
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
                        ? '#16A34A'
                        : String(moveInStage.stage || moveInStage.status) === 'COMPLETED'
                          ? '#2563EB'
                          : '#D97706'
                    }
                  />
                  <AppText
                    variant="label"
                    color={
                      String(moveInStage.stage || moveInStage.status) === 'READY_FOR_MOVE_IN'
                        ? '#166534'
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
                    ? '#166534'
                    : String(moveInStage.stage || moveInStage.status) === 'COMPLETED'
                      ? '#1E40AF'
                      : '#92400E'
                }
                style={{ marginTop: 4 }}>
                {String(moveInStage.stage || moveInStage.status) === 'READY_FOR_MOVE_IN'
                  ? 'All agreements verified and initial payments cleared. You are clear for physical move-in and key handover.'
                  : String(moveInStage.stage || moveInStage.status) === 'COMPLETED'
                    ? 'Physical handover and move-in completed. Welcome home!'
                    : 'Move-in is locked until your application is approved, agreements are verified, deposit is paid, and first rent/lease payment is cleared.'}
              </AppText>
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
                      const rawStatus = String(getValue(combined, ['status', 'agreementStatus', 'submissionStatus', 'decision']) || '').toUpperCase();
                      const isAcknowledged =
                        rawStatus === 'ACKNOWLEDGED' ||
                        Boolean(getValue(combined, ['userAcknowledged', 'acknowledged'])) ||
                        String(getValue(combined, ['userAcknowledged']) ?? '').toLowerCase() === 'true';
                      const effectiveStatus = isAcknowledged ? 'ACKNOWLEDGED' : rawStatus;
                      const remarks = getValue(combined, ['remarks', 'reviewRemarks', 'adminRemarks', 'rejectionReason']);

                      const badgeStyle =
                        effectiveStatus === 'VERIFIED' || effectiveStatus === 'ACKNOWLEDGED'
                          ? { backgroundColor: '#DCFCE7', borderColor: '#BBF7D0' }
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
                          ? '#15803D'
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
                            <View style={[styles.noticeBox, { backgroundColor: '#DCFCE7', borderColor: '#BBF7D0' }]}>
                              <Icon name="check" size={18} color="#16A34A" />
                              <View style={{ flex: 1 }}>
                                <AppText variant="caption" style={{ fontWeight: '700', color: '#166534' }}>Step 4: Verified by Admin</AppText>
                                {remarks ? (
                                  <AppText variant="caption" color="#14532D" style={{ marginTop: 2 }}>
                                    Remarks: {remarks}
                                  </AppText>
                                ) : null}
                                <AppText variant="caption" color="#14532D" style={{ marginTop: 2 }}>
                                  Admin has verified your agreement! Please acknowledge below to finalize your onboarding.
                                </AppText>
                              </View>
                            </View>
                          ) : effectiveStatus === 'ACKNOWLEDGED' ? (
                            <View style={[styles.noticeBox, { backgroundColor: '#ECFDF5', borderColor: '#A7F3D0' }]}>
                              <Icon name="check" size={18} color="#059669" />
                              <View style={{ flex: 1 }}>
                                <AppText variant="caption" style={{ fontWeight: '700', color: '#065F46' }}>Step 5: Agreement Completed</AppText>
                                <AppText variant="caption" color="#064E3B">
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
                {(() => {
                  const hasPayments = tenantPayments.length > 0 || rentPayments.length > 0;
                  const depositComplete = tenantPayments.length > 0 && tenantPayments.every(p => {
                    const s = p.status.toUpperCase();
                    const entryIdStr = String(p.entryId || p.id || '');
                    const isStoreCleared =
                      tenantPaymentStore.isPaymentCleared(entryIdStr) ||
                      tenantPaymentStore.isPaymentCleared(effectiveOnboardingId) ||
                      tenantPaymentStore.isPaymentCleared(user?.onboardingId);
                    return s === 'PAID' || s === 'CLEARED' || s === 'COMPLETED' || s === 'SETTLED' || s === 'COLLECTED' || isStoreCleared;
                  });
                  const rentComplete = rentPayments.length === 0 || (rentPayments as DataRecord[]).every(r => {
                    const s = String(r.status ?? '').toUpperCase();
                    const rId = String(r.id ?? r.rentPaymentId ?? '');
                    const isStoreRentCleared =
                      tenantPaymentStore.isPaymentCleared(rId) ||
                      tenantPaymentStore.isPaymentCleared(`rent-${rId}`) ||
                      tenantPaymentStore.isPaymentCleared(effectiveOnboardingId) ||
                      tenantPaymentStore.isPaymentCleared(user?.onboardingId);
                    const details =
                      tenantPaymentStore.getClearedDetails(rId) ||
                      tenantPaymentStore.getClearedDetails(effectiveOnboardingId) ||
                      tenantPaymentStore.getClearedDetails(user?.onboardingId);
                    const isPaidInStore = Boolean(details?.rentPaid || details?.paymentsCleared);
                    return s === 'PAID' || s === 'CLEARED' || s === 'COMPLETED' || s === 'SETTLED' || s === 'COLLECTED' || isStoreRentCleared || isPaidInStore;
                  });
                  const allPaid = hasPayments && depositComplete && rentComplete;

                  if (!allPaid) return null;

                  return (
                    <View style={{ backgroundColor: '#EAFBF1', borderColor: '#16834A', borderWidth: 1.5, borderRadius: 10, padding: 16, marginBottom: 16 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 6 }}>
                        <Icon name="check" size={20} color="#16834A" />
                        <AppText variant="h3" color="#16834A" style={{ marginLeft: 8, fontWeight: '700' }}>
                          Deposit & First Month Rent Paid!
                        </AppText>
                      </View>
                      <AppText variant="caption" color="#166534" style={{ marginBottom: 12 }}>
                        All required payments are cleared. You are ready to move in! Proceed to Move-In & Keys to review readiness and acknowledge your keys.
                      </AppText>
                      <Button
                        label="Go to Move-In & Keys →"
                        onPress={() => setActiveSection('PROGRESS')}
                        style={{ backgroundColor: '#16834A' }}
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
                      <View style={[styles.statusBadge, { backgroundColor: '#EAFBF1' }]}>
                        <AppText variant="caption" color="#16834A" style={styles.statusText}>
                          Active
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
                  </View>
                ) : null}
                {tenantPayments.map(payment => {
                  const paymentId = String(payment.id);
                  const paymentStatus = payment.status.toUpperCase();
                  const isCash = String(payment.collectionMethod ?? '').toUpperCase() === 'CASH';
                  const entryIdStr = String(payment.entryId || payment.id || '');
                  const isStoreCleared =
                    tenantPaymentStore.isPaymentCleared(entryIdStr) ||
                    tenantPaymentStore.isPaymentCleared(paymentId) ||
                    tenantPaymentStore.isPaymentCleared(effectiveOnboardingId) ||
                    tenantPaymentStore.isPaymentCleared(user?.onboardingId);
                  const isPaid =
                    paymentStatus === 'PAID' ||
                    paymentStatus === 'CLEARED' ||
                    paymentStatus === 'COLLECTED' ||
                    paymentStatus === 'SETTLED' ||
                    isStoreCleared;
                  const canPay = !isCash && !isPaid && (paymentStatus === 'DUE' || paymentStatus === 'FAILED' || paymentStatus === 'PENDING');
                  return (
                    <View key={paymentId} style={styles.recordCard}>
                      <View style={styles.recordTitleRow}>
                        <View style={{ flex: 1 }}>
                          <AppText variant="label" color={colors.ink} style={styles.recordTitle}>
                            {payment.description}
                          </AppText>
                          <AppText variant="caption" color={colors.primary} style={{ fontWeight: '700', marginTop: 2 }}>
                            Payment Entry ID: #{String(payment.entryId || payment.id)}
                          </AppText>
                        </View>
                        <View style={[styles.statusBadge, isPaid ? { backgroundColor: '#EAFBF1' } : undefined]}>
                          <AppText variant="caption" color={isPaid ? '#16834A' : colors.primary} style={styles.statusText}>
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
                        <View style={[styles.noticeBox, { backgroundColor: '#F0FDF4', borderColor: '#BBF7D0', marginTop: 8 }]}>
                          <Icon name="check" size={14} color="#16A34A" />
                          <View style={{ flex: 1, marginLeft: 6 }}>
                            <AppText variant="caption" color="#166534" style={{ fontWeight: '700' }}>
                              Deposit Payment Settled
                            </AppText>
                            <AppText variant="caption" color="#166534" style={{ marginTop: 2 }}>
                              Payment received and verified by PMS office.
                            </AppText>
                          </View>
                        </View>
                      ) : (
                        <View style={[styles.noticeBox, { backgroundColor: '#F0FDF4', borderColor: '#BBF7D0', marginTop: 8 }]}>
                          <Icon name="check" size={14} color="#16A34A" />
                          <View style={{ flex: 1, marginLeft: 6 }}>
                            <AppText variant="caption" color="#166534" style={{ fontWeight: '700' }}>
                              Cash Payment (In-Office)
                            </AppText>
                            <AppText variant="caption" color="#166534" style={{ marginTop: 2 }}>
                              Please pay cash at the PMS counter quoting Entry ID #{String(payment.entryId || payment.id)}. Staff will update your payment status.
                            </AppText>
                          </View>
                        </View>
                      )}
                    </View>
                  );
                })}
                {rentPayments.length > 0 ? (
                  <>
                    <AppText variant="label" color={colors.ink} style={{ marginTop: 12, marginBottom: 4 }}>Monthly Rent</AppText>
                    {(rentPayments as DataRecord[]).map((rent: DataRecord) => {
                      const rentId = String(rent.id ?? rent.rentPaymentId ?? '');
                      const rawRentStatus = String(rent.status ?? '').toUpperCase();
                      const isStoreRentCleared =
                        tenantPaymentStore.isPaymentCleared(rentId) ||
                        tenantPaymentStore.isPaymentCleared(`rent-${rentId}`) ||
                        tenantPaymentStore.isPaymentCleared(effectiveOnboardingId) ||
                        tenantPaymentStore.isPaymentCleared(user?.onboardingId) ||
                        tenantPaymentStore.isPaymentCleared(user?.applicationId);
                      const storeDetails =
                        tenantPaymentStore.getClearedDetails(rentId) ||
                        tenantPaymentStore.getClearedDetails(effectiveOnboardingId) ||
                        tenantPaymentStore.getClearedDetails(user?.onboardingId);
                      const isStoreRentPaid = Boolean(storeDetails?.rentPaid || storeDetails?.paymentsCleared);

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
                        isCashPaidInSchedule ||
                        isStoreRentCleared ||
                        isStoreRentPaid;
                      const rentStatus = rentPaid ? 'PAID' : rawRentStatus;
                      const canPayRent = !rentPaid && ['DUE', 'OVERDUE', 'FAILED', 'PENDING'].includes(rentStatus);
                      const isCashRent = String(rent.collectionMethod ?? '').toUpperCase() === 'CASH';
                      return (
                        <View key={rentId || String(Math.random())} style={styles.recordCard}>
                          <View style={styles.recordTitleRow}>
                            <AppText variant="label" color={colors.ink} style={styles.recordTitle}>
                              {String(rent.description ?? rent.title ?? `Rent #${rentId}`)}
                            </AppText>
                            <View style={[styles.statusBadge, rentPaid ? { backgroundColor: '#EAFBF1' } : rentStatus === 'OVERDUE' ? { backgroundColor: '#FDECEC' } : undefined]}>
                              <AppText variant="caption" color={rentPaid ? '#16834A' : rentStatus === 'OVERDUE' ? '#B42318' : colors.primary} style={styles.statusText}>
                                {humanizeKey(rentStatus || 'Unknown')}
                              </AppText>
                            </View>
                          </View>
                          {rentId ? (
                            <AppText variant="caption" color={colors.primary} style={{ fontWeight: '600', marginTop: 2 }}>
                              Payment Entry ID: #{rentId}
                            </AppText>
                          ) : null}
                          <AppText variant="caption" color={colors.body}>
                            {`₹${Number(rent.amountDue ?? rent.amount ?? 0).toLocaleString()}`}
                            {rent.dueDate ? ` · Due ${String(rent.dueDate)}` : ''}
                          </AppText>
                          {rentPaid ? (
                            <View style={[styles.noticeBox, { backgroundColor: '#F0FDF4', borderColor: '#BBF7D0', marginTop: 8 }]}>
                              <Icon name="check" size={14} color="#16A34A" />
                              <View style={{ flex: 1, marginLeft: 6 }}>
                                <AppText variant="caption" color="#166534" style={{ fontWeight: '700' }}>
                                  Cash Rent Payment Settled
                                </AppText>
                                <AppText variant="caption" color="#166534" style={{ marginTop: 2 }}>
                                  Payment received and recorded by PMS office.
                                </AppText>
                              </View>
                            </View>
                          ) : (
                            <>
                              <View style={[styles.noticeBox, { backgroundColor: '#F0FDF4', borderColor: '#BBF7D0', marginTop: 8 }]}>
                                <Icon name="check" size={14} color="#16A34A" />
                                <View style={{ flex: 1, marginLeft: 6 }}>
                                  <AppText variant="caption" color="#166534" style={{ fontWeight: '700' }}>
                                    Cash Rent Payment (In-Office)
                                  </AppText>
                                  <AppText variant="caption" color="#166534" style={{ marginTop: 2 }}>
                                    Please pay cash at the PMS office quoting Rent ID #{rentId}. Staff will update your payment status.
                                  </AppText>
                                </View>
                              </View>
                              <View style={{ marginTop: 8, flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                                <Button
                                  label={paymentsLoading ? 'Checking…' : '🔄 Refresh Status'}
                                  variant="outline"
                                  fullWidth={false}
                                  style={{ paddingVertical: 4, paddingHorizontal: 12, borderColor: '#16834A' }}
                                  onPress={() => { void loadPayments(); }}
                                />
                                <Button
                                  label="Paid in Cash at Office"
                                  variant="outline"
                                  fullWidth={false}
                                  style={{ paddingVertical: 4, paddingHorizontal: 12, borderColor: '#0284C7' }}
                                  onPress={() => {
                                    Alert.alert(
                                      'Confirm In-Office Cash Payment',
                                      `Did you pay ₹${Number(rent.amountDue ?? rent.amount ?? 0).toLocaleString()} for Rent #${rentId} in cash at the PMS office?`,
                                      [
                                        { text: 'Cancel', style: 'cancel' },
                                        {
                                          text: 'Yes, Paid in Cash',
                                          onPress: () => {
                                            tenantPaymentStore.markPaymentCleared([
                                              rentId,
                                              `rent-${rentId}`,
                                              effectiveOnboardingId,
                                              user?.onboardingId,
                                              user?.applicationId,
                                            ], {
                                              rentPaid: true,
                                              paymentsCleared: true,
                                              paymentStatus: 'PAID',
                                              rentStatus: 'PAID',
                                            });
                                            void loadPayments();
                                            Alert.alert('Payment Recorded', 'Your in-office cash payment is registered. Status is updated to Paid.');
                                          },
                                        },
                                      ],
                                    );
                                  }}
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
                        <View style={[styles.noticeBox, { backgroundColor: '#F0FDF4', borderColor: '#BBF7D0', marginTop: 8 }]}>
                          <Icon name="check" size={14} color="#16A34A" />
                          <View style={{ flex: 1, marginLeft: 6 }}>
                            <AppText variant="caption" color="#166534" style={{ fontWeight: '700' }}>
                              Cash Rent Payment (In-Office)
                            </AppText>
                            <AppText variant="caption" color="#166534" style={{ marginTop: 2 }}>
                              Please pay ₹{configuredRentAmount.toLocaleString()} cash at the PMS office. Staff will update your payment status.
                            </AppText>
                          </View>
                        </View>
                      </View>
                    </>
                  );
                })()}
              </View>
            )}
            <AppText variant="caption" color={colors.muted} style={styles.message}>
              All payments are collected in cash at the PMS office. Once received, staff will record the collection in the ledger and your status will automatically update to Paid.
            </AppText>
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

      <Pressable
        style={styles.backHome}
        onPress={() => nav.navigate('Tabs', { screen: 'DashboardTab' })}
        accessibilityRole="button"
        accessibilityLabel="Back to Home">
        <Icon name="home" size={18} color={colors.primary} />
        <AppText variant="label" color={colors.primary}>Back to Home</AppText>
      </Pressable>

      <View style={styles.footerNote}>
        <Icon name="shield" size={15} color={colors.muted} />
        <AppText variant="caption" color={colors.muted} style={styles.footerText}>
          KYC files are sent securely to the tenant verification APIs.
        </AppText>
      </View>
      </Screen>
    </View>
  );
}

const styles = StyleSheet.create({
  screenRoot: {
    flex: 1,
    backgroundColor: colors.pageBg,
  },
  fixedTopBar: {
    backgroundColor: colors.pageBg,
    paddingHorizontal: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
    zIndex: 10,
  },
  header: { marginBottom: spacing.md },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 2,
  },
  brandDot: {
    width: 6,
    height: 6,
    borderRadius: radius.pill,
    backgroundColor: colors.primary,
  },
  eyebrow: { fontWeight: '800', letterSpacing: 0.8, fontSize: 10 },
  title: { marginBottom: spacing.xs },
  headerSubtitle: { fontSize: 12.5, lineHeight: 18 },
  portalTabs: {
    gap: 8,
    paddingHorizontal: 2,
    paddingBottom: spacing.sm,
    marginBottom: spacing.sm,
  },
  portalTab: {
    minHeight: 32,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: radius.pill,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
  },
  portalTabSelected: {
    backgroundColor: colors.primaryLight,
    borderColor: colors.primary,
  },
  portalTabText: { fontSize: 11.5, fontWeight: '600' },
  portalTabTextSelected: { fontWeight: '700' },
  mainCard: {
    padding: spacing.md,
    marginBottom: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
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
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    marginBottom: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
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
