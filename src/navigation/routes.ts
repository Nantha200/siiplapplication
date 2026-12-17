import type { ComponentType } from 'react';
import { AboutScreen } from '../screens/AboutScreen';
import { BlogsScreen } from '../screens/BlogsScreen';
import { ComingSoonScreen } from '../screens/ComingSoonScreen';
import { ContactScreen } from '../screens/ContactScreen';
import { NotificationScreen } from '../screens/NotificationScreen';
import { LegalScreen } from '../screens/LegalScreen';
import { ServiceDetailScreen } from '../screens/ServiceDetailScreen';
import { WorkflowScreen } from '../screens/WorkflowScreen';
import { BuyDetailScreen } from '../screens/BuyDetailScreen';
import { BuyListingsScreen } from '../screens/BuyListingsScreen';
import { EnquiryScreen } from '../screens/EnquiryScreen';
import { LocationProjectsScreen } from '../screens/LocationProjectsScreen';
import { ProjectDetailScreen } from '../screens/ProjectDetailScreen';
import { ProjectsShowcaseScreen } from '../screens/ProjectsShowcaseScreen';
import { LeaseListingsScreen } from '../screens/LeaseListingsScreen';
import { RentDetailScreen } from '../screens/RentDetailScreen';
import { RentListingsScreen } from '../screens/RentListingsScreen';
import { RentalSubmitScreen } from '../screens/RentalSubmitScreen';
import { SellPropertyScreen } from '../screens/SellPropertyScreen';
import { SiteVisitScreen } from '../screens/SiteVisitScreen';
import { MyVisitsScreen } from '../screens/MyVisitsScreen';
import { MyTenancyScreen } from '../screens/MyTenancyScreen';
import { OnboardingScreen } from '../screens/OnboardingScreen';
import { AuthPortalScreen } from '../screens/AuthPortalScreen';
import { OwnerVerificationScreen } from '../screens/OwnerVerificationScreen';
import { OwnerListingsScreen } from '../screens/OwnerListingsScreen';
import { OwnerDashboardScreen } from '../screens/OwnerDashboardScreen';
import { AdminModuleScreen } from '../screens/AdminScreens';
import {
  AdminDashboardScreen,
  StaffDashboardScreen,
} from '../screens/PmsDashboardScreen';
import { VisitManagementScreen } from '../screens/VisitManagementScreen';
import { AdminUsersScreen } from '../screens/AdminUsersScreen';
import { AdminCustomerViewingTrackerScreen } from '../screens/AdminCustomerViewingTrackerScreen';
import { AdminPropertyReviewTrackerScreen } from '../screens/AdminPropertyReviewTrackerScreen';
import { UnifiedPropertiesRouteScreen } from '../screens/UnifiedPropertiesScreen';
import type { RootScreenName } from '../types/navigation';

/**
 * Single source of truth mapping website routes to their native screens.
 */
export interface ScreenMeta {
  title: string;
  /** Original web route(s), for traceability. */
  web: string;
  /** Migration stage that implements it. */
  stage: 3 | 4 | 5 | 6;
  component: ComponentType<any>;
  /** Optional dynamic header title derived from the route params. */
  headerTitle?: (params: any) => string;
}

const SERVICE_TITLES = {
  residential: 'Residential Construction',
  interior: 'Interior Design',
  architects: 'Architects',
  renovation: 'Renovation',
} as const;
const WORKFLOW_TITLES = {
  consultation: 'Consultation',
  planning: 'Planning',
  execution: 'Execution',
  delivery: 'Delivery',
} as const;
const LEGAL_TITLES = {
  'privacy-policy': 'Privacy Policy',
  'terms-and-conditions': 'Terms & Conditions',
  refund: 'Refund Policy',
} as const;

export const SCREENS: Record<RootScreenName, ScreenMeta> = {
  // Stage 3: content, home, projects
  About: {
    title: 'About Us',
    web: '/aboutus',
    stage: 3,
    component: AboutScreen,
  },
  Contact: {
    title: 'Contact',
    web: '/contact',
    stage: 3,
    component: ContactScreen,
  },
  Blogs: { title: 'Blogs', web: '/Blogs', stage: 3, component: BlogsScreen },
  Notifications: {
    title: 'Notifications',
    web: '/notifications',
    stage: 3,
    component: NotificationScreen,
  },
  ServiceDetail: {
    title: 'Service',
    web: '/services/residential | interior | architects | renovation',
    stage: 3,
    component: ServiceDetailScreen,
    headerTitle: p =>
      SERVICE_TITLES[p?.slug as keyof typeof SERVICE_TITLES] ?? 'Service',
  },
  ServiceComingSoon: {
    title: 'Coming Soon',
    web: '/ServiceComingSoon',
    stage: 3,
    component: ComingSoonScreen,
  },
  Workflow: {
    title: 'How We Work',
    web: '/how-we-work/* and /workflow/* (consultation, planning, execution, delivery)',
    stage: 3,
    component: WorkflowScreen,
    headerTitle: p =>
      WORKFLOW_TITLES[p?.step as keyof typeof WORKFLOW_TITLES] ?? 'How We Work',
  },
  Legal: {
    title: 'Legal',
    web: '/privacy-policy | /terms-and-conditions | /refund',
    stage: 3,
    component: LegalScreen,
    headerTitle: p =>
      LEGAL_TITLES[p?.doc as keyof typeof LEGAL_TITLES] ?? 'Legal',
  },
  ProjectsShowcase: {
    title: 'Portfolio Showcase',
    web: '/projects',
    stage: 3,
    component: ProjectsShowcaseScreen,
  },
  OurProjects: {
    title: 'Our Projects',
    web: '/Ourprojects',
    stage: 3,
    component: ProjectsShowcaseScreen,
  },
  LocationProjects: {
    title: 'Ongoing Projects',
    web: '/Loc1?location=',
    stage: 3,
    component: LocationProjectsScreen,
    headerTitle: p =>
      p?.location && p.location !== 'All'
        ? `${p.location} Projects`
        : 'Ongoing Projects',
  },
  ProjectDetailA: {
    title: 'Project Details',
    web: '/prop1/:projectId',
    stage: 3,
    component: ProjectDetailScreen,
  },
  ProjectDetailB: {
    title: 'Project Details',
    web: '/prop2/:projectId',
    stage: 3,
    component: ProjectDetailScreen,
  },

  // Stage 4: forms, properties, rentals
  Enquiry: {
    title: 'Enquiry',
    web: '/Customerenquiryform',
    stage: 4,
    component: EnquiryScreen,
  },
  SiteVisit: {
    title: 'Book a Site Visit',
    web: '/Sitevisitform',
    stage: 4,
    component: SiteVisitScreen,
  },
  MyVisits: {
    title: 'My Site Visits',
    web: '/my-visits',
    stage: 4,
    component: MyVisitsScreen,
  },
  MyTenancy: {
    title: 'My Tenancy',
    web: '/my-tenancy',
    stage: 4,
    component: MyTenancyScreen,
  },
  BuyListings: {
    title: 'Buy Property',
    web: '/properties',
    stage: 4,
    component: BuyListingsScreen,
  },
  BuyDetail: {
    title: 'Property Details',
    web: '/property-details/:id',
    stage: 4,
    component: BuyDetailScreen,
  },
  PropertyEnquiry: {
    title: 'Property Enquiry',
    web: '/property-enquiry/:id',
    stage: 4,
    component: EnquiryScreen,
  },
  SellProperty: {
    title: 'Sell Your Property',
    web: '/sell-property',
    stage: 4,
    component: SellPropertyScreen,
  },
  RentListings: {
    title: 'Rentals',
    web: '/rent',
    stage: 4,
    component: RentListingsScreen,
  },
  LeaseListings: {
    title: 'Lease Properties',
    web: '/lease',
    stage: 4,
    component: LeaseListingsScreen,
  },
  RentDetail: {
    title: 'Rental Details',
    web: '/rent/property/:id',
    stage: 4,
    component: RentDetailScreen,
  },
  RentalSubmit: {
    title: 'List Your Property',
    web: '/rent/sell-property',
    stage: 4,
    component: RentalSubmitScreen,
  },

  // Phase 4: Authentication & Owner Verification
  Onboarding: {
    title: 'Welcome',
    web: '/onboarding',
    stage: 4,
    component: OnboardingScreen,
  },
  AuthPortal: {
    title: 'Sign In / Register',
    web: '/login',
    stage: 4,
    component: AuthPortalScreen,
  },
  UserLogin: {
    title: 'Customer Login',
    web: '/customer-login',
    stage: 4,
    component: AuthPortalScreen,
  },
  UserRegister: {
    title: 'Customer Registration',
    web: '/customer-register',
    stage: 4,
    component: AuthPortalScreen,
  },
  OwnerLogin: {
    title: 'Property Owner Login',
    web: '/owner-login',
    stage: 4,
    component: AuthPortalScreen,
  },
  OwnerRegister: {
    title: 'Owner Registration',
    web: '/owner-register',
    stage: 4,
    component: AuthPortalScreen,
  },
  OwnerVerification: {
    title: 'Account Verification',
    web: '/verify-otp',
    stage: 4,
    component: OwnerVerificationScreen,
    headerTitle: p =>
      p?.role === 'OWNER' ? 'Owner Verification' : 'Verify Account',
  },
  OwnerListings: {
    title: 'My Listed Properties',
    web: '/owner-properties',
    stage: 4,
    component: OwnerListingsScreen,
  },
  OwnerDashboard: {
    title: 'Owner Dashboard',
    web: '/owner-dashboard',
    stage: 4,
    component: OwnerDashboardScreen,
  },

  // PMS administration
  AdminDashboard: {
    title: 'PMS Admin',
    web: '/dashboard',
    stage: 6,
    component: AdminDashboardScreen,
  },
  StaffDashboard: {
    title: 'PMS Staff',
    web: '/staff/dashboard',
    stage: 6,
    component: StaffDashboardScreen,
  },
  AdminProjects: {
    title: 'Projects',
    web: '/projects',
    stage: 6,
    component: AdminModuleScreen,
  },
  AdminProperties: {
    title: 'Properties Portfolio',
    web: '/rent/properties',
    stage: 6,
    component: UnifiedPropertiesRouteScreen,
  },
  AdminRent: {
    title: 'Rental Properties',
    web: '/rent/properties',
    stage: 6,
    component: AdminModuleScreen,
  },
  AdminLease: {
    title: 'Lease Properties',
    web: '/lease/properties',
    stage: 6,
    component: AdminModuleScreen,
  },
  AdminEnquiries: {
    title: 'Enquiries',
    web: '/enquiries',
    stage: 6,
    component: AdminModuleScreen,
  },
  AdminRentEnquiries: {
    title: 'Rental Enquiries',
    web: '/rent/enquiries',
    stage: 6,
    component: AdminModuleScreen,
  },
  AdminLeaseEnquiries: {
    title: 'Lease Enquiries',
    web: '/lease/enquiries',
    stage: 6,
    component: AdminModuleScreen,
  },
  AdminVisits: {
    title: 'Property Visits',
    web: '/property-visits',
    stage: 6,
    component: VisitManagementScreen,
  },
  AdminInterests: {
    title: 'Property Interests',
    web: '/property-interests',
    stage: 6,
    component: AdminModuleScreen,
  },
  AdminTenants: {
    title: 'Tenant Onboarding',
    web: '/tenant/onboarding',
    stage: 6,
    component: AdminModuleScreen,
  },
  AdminApplications: {
    title: 'Tenant Applications',
    web: '/tenant/applications',
    stage: 6,
    component: AdminModuleScreen,
  },
  AdminInvitations: {
    title: 'Tenant Invitations',
    web: '/tenant/invitations',
    stage: 6,
    component: AdminModuleScreen,
  },
  AdminKyc: {
    title: 'Tenant KYC',
    web: '/tenant/kyc',
    stage: 6,
    component: AdminModuleScreen,
  },
  AdminAgreements: {
    title: 'Tenant Agreements',
    web: '/tenant/agreements',
    stage: 6,
    component: AdminModuleScreen,
  },
  AdminPayments: {
    title: 'Tenant Payments',
    web: '/tenant/payments',
    stage: 6,
    component: AdminModuleScreen,
  },
  AdminMoveIn: {
    title: 'Tenant Move In',
    web: '/tenant/move-in',
    stage: 6,
    component: AdminModuleScreen,
  },
  AdminUsers: {
    title: 'Registered Users',
    web: '/users',
    stage: 6,
    component: AdminUsersScreen,
  },
  AdminCustomerViewingTracker: {
    title: 'Customer Viewing Tracker',
    web: '/property-viewing-tracker',
    stage: 6,
    component: AdminCustomerViewingTrackerScreen,
  },
  AdminPropertyReviewTracker: {
    title: 'Property Review Tracker',
    web: '/property-review-tracker',
    stage: 6,
    component: AdminPropertyReviewTrackerScreen,
  },
  AdminStaff: {
    title: 'Staff Management',
    web: '/staff',
    stage: 6,
    component: AdminModuleScreen,
  },
  AdminBlogs: {
    title: 'Blogs',
    web: '/blogs',
    stage: 6,
    component: AdminModuleScreen,
  },
  AdminTestimonials: {
    title: 'Testimonials',
    web: '/testimonials',
    stage: 6,
    component: AdminModuleScreen,
  },
};

/** Website routes intentionally NOT migrated (documented, not silent). */
export const NOT_MIGRATED = [
  {
    web: '/Floors',
    reason:
      '3D three.js house generator, not linked from the website navigation. Needs a decision: defer or port with react-three-fiber/native.',
  },
  {
    web: '/Construction',
    reason:
      'Dead link in the website Navbar (commented out, no route registered).',
  },
] as const;
