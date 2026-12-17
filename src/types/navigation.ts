import type { NavigatorScreenParams } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { Id, RentListingType } from './api';

export type ServiceSlug =
  | 'residential'
  | 'interior'
  | 'architects'
  | 'renovation';
export type WorkflowStep =
  | 'consultation'
  | 'planning'
  | 'execution'
  | 'delivery';
export type LegalDoc = 'privacy-policy' | 'terms-and-conditions' | 'refund';
export type ProjectLocation = 'Bengaluru' | 'Coimbatore';

export type TabParamList = {
  DashboardTab: undefined;
  RentTab: undefined;
  WatchlistTab: undefined;
  PostTab: undefined;
  OnboardingTab: undefined;
  LeaseTab: undefined;
  SupportTab: undefined;
};

export type VisitNavParams = {
  search?: string;
  customerName?: string;
  customerPhone?: string;
  customerEmail?: string;
  propertyId?: string | number;
  propertyType?: 'RENT' | 'LEASE' | string;
  bookingId?: string | number;
  visitId?: string | number;
};

export type PmsAdminTabParamList = {
  AdminHomeTab: undefined;
  AdminPropertiesTab: undefined;
  AdminTenantsTab: undefined;
  AdminVisitsTab: VisitNavParams | undefined;
  AdminMoreTab: undefined;
};

export type PmsStaffTabParamList = {
  StaffHomeTab: undefined;
  StaffFollowupsTab: undefined;
  StaffVisitsTab: VisitNavParams | undefined;
  StaffPropertiesTab: undefined;
  StaffApplicationsTab: undefined;
  StaffTenantsTab: undefined;
  StaffEnquiriesTab: undefined;
  StaffReviewTrackerTab: undefined;
  StaffAgreementsTab: undefined;
  StaffProfileTab: undefined;
};

export type RootStackParamList = {
  Tabs: NavigatorScreenParams<TabParamList> | undefined;
  PmsAdminTabs: NavigatorScreenParams<PmsAdminTabParamList> | undefined;
  PmsStaffTabs: NavigatorScreenParams<PmsStaffTabParamList> | undefined;

  // Company / content
  About: { section?: 'OurStory' | 'OurTeam' } | undefined;
  Contact: undefined;
  Blogs: undefined;
  Notifications: undefined;
  ServiceDetail: { slug: ServiceSlug };
  ServiceComingSoon:
    | { slug?: 'interiors-and-flippings' | 'property-management' }
    | undefined;
  Workflow: { step: WorkflowStep };
  Legal: { doc: LegalDoc };

  // Projects
  ProjectsShowcase: undefined;
  OurProjects: undefined;
  LocationProjects: { location?: ProjectLocation } | undefined;
  ProjectDetailA: { projectId: Id };
  ProjectDetailB: { projectId: Id };

  // Forms
  Enquiry:
    | {
        propertyId?: Id;
        projectId?: Id;
        propertyTitle?: string;
        listingType?: RentListingType;
        location?: string;
        price?: number;
        propertyType?: string;
      }
    | undefined;
  SiteVisit:
    | {
        propertyId?: Id;
        propertyTitle?: string;
        location?: string;
        listingType?: RentListingType;
        price?: number;
        propertyType?: string;
      }
    | undefined;
  MyVisits:
    | {
        section?: 'VISITS' | 'FEEDBACK';
        bookingId?: number;
        feedbackToken?: string;
      }
    | undefined;
  MyTenancy:
    | {
        invitationId?: number;
        invitationToken?: string;
        applicationId?: string | number;
        preferLatest?: boolean;
        section?:
          | 'APPLICATION'
          | 'KYC'
          | 'AGREEMENTS'
          | 'PROGRESS'
          | 'MAINTENANCE'
          | 'RENEWAL'
          | 'VACATE'
          | 'PAYMENTS'
          | 'SETTINGS';
      }
    | undefined;

  // Properties
  BuyListings: undefined;
  BuyDetail: { id: Id };
  PropertyEnquiry: { id: Id };
  SellProperty: undefined;
  RentListings: undefined;
  LeaseListings: undefined;
  RentDetail: {
    id: Id;
    listingType: RentListingType;
    initialImageUrl?: string;
  };
  RentalSubmit:
    | { initialLookingFor?: RentListingType; lookingFor?: RentListingType }
    | undefined;

  // Authentication & Owner Hub
  Onboarding: undefined;
  AuthPortal:
    | {
        returnScreen?: keyof RootStackParamList;
        role?: 'USER' | 'OWNER' | 'ADMIN' | 'STAFF';
        initialTab?: 'login' | 'register';
      }
    | undefined;
  UserLogin: { returnScreen?: keyof RootStackParamList } | undefined;
  UserRegister: undefined;
  OwnerLogin: { returnScreen?: keyof RootStackParamList } | undefined;
  OwnerRegister: undefined;
  OwnerVerification:
    | {
        email?: string;
        phone?: string;
        role?: 'CUSTOMER' | 'OWNER';
        name?: string;
        password?: string;
        userId?: number | string;
        verificationId?: string;
        isNewlyRegistered?: boolean;
        registrationSuccessMessage?: string;
        returnScreen?: keyof RootStackParamList;
      }
    | undefined;
  OwnerDashboard: undefined;
  OwnerListings: undefined;

  // PMS administrator portal
  AdminDashboard: undefined;
  StaffDashboard: undefined;
  AdminProjects: undefined;
  AdminProperties: { openCreate?: boolean } | undefined;
  AdminRent: { openCreate?: boolean } | undefined;
  AdminLease: { openCreate?: boolean } | undefined;
  AdminEnquiries: undefined;
  AdminRentEnquiries: undefined;
  AdminLeaseEnquiries: undefined;
  AdminVisits: VisitNavParams | undefined;
  AdminInterests: undefined;
  AdminTenants: undefined;
  AdminApplications: undefined;
  AdminInvitations:
    | {
        openCreate?: boolean;
        recipientName?: string;
        recipientEmail?: string;
        recipientMobile?: string;
        propertyId?: Id;
        propertyType?: 'RENT' | 'LEASE';
        propertyVisitBookingId?: Id;
        tenantApplicationId?: Id;
      }
    | undefined;
  AdminKyc: { applicationId?: Id } | undefined;
  AdminAgreements: undefined;
  AdminPayments: undefined;
  AdminMoveIn: undefined;
  AdminUsers: undefined;
  AdminCustomerViewingTracker: undefined;
  AdminPropertyReviewTracker:
    | { propertyId?: Id; propertyType?: 'RENT' | 'LEASE' }
    | undefined;
  AdminStaff: undefined;
  AdminBlogs: undefined;
  AdminTestimonials: undefined;
};

export type RootScreenName = Exclude<
  keyof RootStackParamList,
  'Tabs' | 'PmsAdminTabs' | 'PmsStaffTabs'
>;
export type RootScreenProps<T extends keyof RootStackParamList> =
  NativeStackScreenProps<RootStackParamList, T>;
