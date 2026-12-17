import type { Doc } from './types';

export const LEGAL: Record<'privacy-policy' | 'terms-and-conditions' | 'refund', Doc> = {
  'privacy-policy': {
    blocks: [
      {
        t: 'h1',
        text: 'Privacy Policy',
      },
      {
        t: 'p',
        text: 'InfoNest ("InfoNest", "we", "us", or "our") provides residential and commercial property discovery, Buy/Rent/Lease listings, site visit scheduling, owner listing management, and end-to-end tenant onboarding services across our mobile application and web platform (together, the "Services"). This Privacy Policy explains what personal information we collect, why we collect it, how we use and protect it, and the rights you have.',
      },
      {
        t: 'h2',
        text: '1. Overview',
      },
      {
        t: 'p',
        text: 'By accessing or using InfoNest, you agree to the collection and use of information as described in this Privacy Policy. If you do not agree with any part of this policy, please discontinue use of the Services. This policy applies to property seekers, tenants, property owners, and visitors who interact with InfoNest through the mobile app, website, WhatsApp/phone support, or in-person branch visits.',
      },
      {
        t: 'h2',
        text: '2. Information We Collect',
      },
      {
        t: 'p',
        text: 'a) Information you provide directly',
      },
      {
        t: 'li',
        text: 'Account & profile details — full name, mobile number, email address, and account role (Customer, Owner, or Staff) provided during registration, OTP verification, or login.',
      },
      {
        t: 'li',
        text: 'Enquiry & site visit details — preferred property, budget, move-in timeline, visit date/time slot, and visit feedback submitted through InfoNest.',
      },
      {
        t: 'li',
        text: 'Tenant onboarding & KYC records — application details, occupancy and employment information, identity proof, address proof, and signed/uploaded rental or lease agreements.',
      },
      {
        t: 'li',
        text: 'Property owner listings — property specifications, address, pricing, availability, and property photos or videos uploaded for verification and publication.',
      },
      {
        t: 'p',
        text: 'b) Information collected automatically',
      },
      {
        t: 'li',
        text: 'Device and app usage data — device model, operating system, app version, crash diagnostics, and viewed listings or watchlist activity.',
      },
      {
        t: 'li',
        text: 'Approximate or permitted location — used to help display nearby properties and provide Google Maps directions to properties and InfoNest branch offices.',
      },
      {
        t: 'p',
        text: 'c) Payment & third-party verification data',
      },
      {
        t: 'li',
        text: 'Payment confirmation metadata (Razorpay order ID, payment ID, transaction status, and cash receipt references) for deposits, lease payments, and monthly rent. InfoNest does not store your full card, UPI PIN, or bank account credentials.',
      },
      {
        t: 'h2',
        text: '3. How We Use Your Information',
      },
      {
        t: 'p',
        text: 'We use your information to:',
      },
      {
        t: 'li',
        text: 'Connect property seekers with verified Buy, Rent, and Lease listings and coordinate site visits with our field team.',
      },
      {
        t: 'li',
        text: 'Process tenant applications, verify KYC documents, manage rental/lease agreements, track move-in and key handover, and generate rent or deposit invoices.',
      },
      {
        t: 'li',
        text: 'Review, verify, and publish property listings submitted by owners and authorized agents.',
      },
      {
        t: 'li',
        text: 'Send important transactional notifications regarding visits, KYC status, agreement readiness, payment receipts, and support responses.',
      },
      {
        t: 'li',
        text: 'Prevent fraud, enforce role-based access controls, and comply with applicable Indian tax, tenancy, and regulatory requirements.',
      },
      {
        t: 'h2',
        text: '4. How We Share Information',
      },
      {
        t: 'p',
        text: 'We do not sell your personal information. We share data only when necessary with:',
      },
      {
        t: 'li',
        text: 'Authorized InfoNest operations teams — administrators, field officers, real estate agents, and compliance officers strictly according to role-based permissions.',
      },
      {
        t: 'li',
        text: 'Payment & communication partners — Razorpay for online checkout processing, and SMS/WhatsApp/email providers for OTPs and service notifications.',
      },
      {
        t: 'li',
        text: 'Legal and regulatory authorities — where required by applicable law, court order, or statutory compliance.',
      },
      {
        t: 'h2',
        text: '5. Data Retention & Security',
      },
      {
        t: 'p',
        text: 'We retain account, tenancy, agreement, and payment records for as long as needed to provide the Services and fulfill legal, accounting, and audit obligations. All API communications use encrypted HTTPS/TLS transport with JWT authentication and strict role-based access controls.',
      },
      {
        t: 'h2',
        text: '6. Your Rights & Choices',
      },
      {
        t: 'li',
        text: 'Access & update — you can review and update your profile, watchlist, site visits, and KYC submissions directly inside the InfoNest app.',
      },
      {
        t: 'li',
        text: 'Support & deletion requests — you may request correction or deletion of personal data (subject to active tenancy or statutory retention obligations) by contacting support@santhoshinfinityinfra.com.',
      },
      {
        t: 'h2',
        text: '7. Contact Us',
      },
      {
        t: 'p',
        text: 'For privacy questions or data requests, contact InfoNest Support Desk at support@santhoshinfinityinfra.com or +91 8660743112 (Monday to Saturday, 9 AM to 7 PM). Head Office: HRBR Layout, Bengaluru, Karnataka 560043; Regional Branch: Mettupalayam Road, Coimbatore, Tamil Nadu 641019.',
      },
    ],
    data: {},
  },

  'terms-and-conditions': {
    blocks: [
      {
        t: 'h1',
        text: 'Terms & Conditions',
      },
      {
        t: 'p',
        text: 'These Terms & Conditions ("Terms") govern your use of the InfoNest mobile application and related web services ("InfoNest", "we", "us"). By registering, browsing listings, booking site visits, submitting applications, or making payments through InfoNest, you agree to be bound by these Terms.',
      },
      {
        t: 'h2',
        text: '1. Acceptance & Eligibility',
      },
      {
        t: 'p',
        text: 'You must be at least 18 years of age and legally capable of entering into binding contracts under Indian law to use InfoNest for property enquiries, owner listings, tenancy applications, or payments. You agree to provide accurate, current, and complete information during registration, KYC, and onboarding.',
      },
      {
        t: 'h2',
        text: '2. Scope of InfoNest Services',
      },
      {
        t: 'li',
        text: 'Property Discovery — browsing verified Buy, Rent, and Lease properties, saving favourites to your Watchlist, and submitting enquiries.',
      },
      {
        t: 'li',
        text: 'Site Visits — scheduling property walkthroughs, tracking visit approvals, and submitting post-visit feedback.',
      },
      {
        t: 'li',
        text: 'Owner Listings — submitting residential or commercial properties for admin/compliance review and publication.',
      },
      {
        t: 'li',
        text: 'Tenant Onboarding — invitation acceptance, tenant application review, KYC document verification, rental/lease agreement execution, deposit/lease/rent payments, and move-in key handover.',
      },
      {
        t: 'h2',
        text: '3. Listings, Pricing & Availability',
      },
      {
        t: 'p',
        text: 'Property photos, area measurements, monthly rent, lease amounts, and security deposit figures displayed on InfoNest are provided for informational purposes and are subject to final verification in the executed Rental or Lease Agreement. Availability may change without prior notice until an application is approved and payment terms are confirmed.',
      },
      {
        t: 'h2',
        text: '4. Tenant Onboarding, KYC & Agreements',
      },
      {
        t: 'li',
        text: 'All KYC documents uploaded to InfoNest must be genuine and belong to the applicant. InfoNest reserves the right to request resubmission or reject applications with incomplete or unverifiable documents.',
      },
      {
        t: 'li',
        text: 'Uploaded or acknowledged agreements in InfoNest represent your consent to the tenancy terms configured for your case. Move-in and key handover are enabled only after agreement verification and required deposit/initial rent or lease payments are completed.',
      },
      {
        t: 'h2',
        text: '5. Payments & Due Dates',
      },
      {
        t: 'li',
        text: 'Online payments for security deposits, lease amounts, and monthly rent invoices are processed securely via Razorpay. Offline cash payments are valid only when confirmed by an authorized InfoNest administrator with a receipt reference.',
      },
      {
        t: 'li',
        text: 'Monthly rent invoices must be paid on or before the configured due date and grace period. Overdue invoices may attract late fees or follow-up action as specified in your agreement.',
      },
      {
        t: 'h2',
        text: '6. Acceptable Use',
      },
      {
        t: 'p',
        text: 'You agree not to submit false property listings, impersonate another person, attempt unauthorized access to admin/staff endpoints, scrape listing data, or interfere with the security and availability of InfoNest.',
      },
      {
        t: 'h2',
        text: '7. Intellectual Property & Liability',
      },
      {
        t: 'p',
        text: 'All InfoNest branding, logos, app interfaces, and curated content belong to InfoNest. To the maximum extent permitted by law, InfoNest is not liable for indirect or consequential damages arising from third-party network outages, payment gateway downtime, or force majeure events.',
      },
      {
        t: 'h2',
        text: '8. Governing Law & Contact',
      },
      {
        t: 'p',
        text: 'These Terms are governed by the laws of India, with exclusive jurisdiction in the courts of Bengaluru, Karnataka. For questions regarding these Terms, contact support@santhoshinfinityinfra.com or +91 8660743112.',
      },
    ],
    data: {},
  },

  refund: {
    blocks: [
      {
        t: 'h1',
        text: 'Refund Policy',
      },
      {
        t: 'p',
        text: 'At InfoNest, we maintain clear and transparent payment and refund rules for security deposits, lease payments, and monthly rent collected through the InfoNest app. Please review this policy carefully before completing any transaction.',
      },
      {
        t: 'h2',
        text: '1. General Policy',
      },
      {
        t: 'p',
        text: 'All online Razorpay transactions and office cash receipts recorded in InfoNest are tied to your verified onboarding case, payment plan, and executed Rental or Lease Agreement. Refund or adjustment eligibility depends on the payment category and onboarding stage.',
      },
      {
        t: 'h2',
        text: '2. Security Deposit Refunds & Adjustments',
      },
      {
        t: 'li',
        text: 'Security deposits paid in InfoNest are held against the terms of your Rental Agreement and are refundable at tenancy completion / move-out, subject to property inspection and settlement of any unpaid rent, utility dues, or damages.',
      },
      {
        t: 'li',
        text: 'Approved deposit refunds or adjustments are recorded in your InfoNest Payment History with a settlement reference number.',
      },
      {
        t: 'h2',
        text: '3. Eligible Refund Scenarios',
      },
      {
        t: 'li',
        text: 'Duplicate or accidental Razorpay charges for the same payment entry or monthly rent invoice.',
      },
      {
        t: 'li',
        text: 'Failed or interrupted transactions where an amount was debited from your bank/UPI account but not credited to your InfoNest payment ledger.',
      },
      {
        t: 'li',
        text: 'Cancelled tenancy or lease onboarding prior to key handover / move-in, subject to management approval and agreement terms.',
      },
      {
        t: 'h2',
        text: '4. Non-Refundable Payments',
      },
      {
        t: 'li',
        text: 'Monthly rent invoices for occupied or active billing periods once the billing cycle has commenced.',
      },
      {
        t: 'li',
        text: 'Statutory stamp duty, registration charges, or third-party verification fees already incurred.',
      },
      {
        t: 'li',
        text: 'Deductions validly applied toward unpaid dues or property repairs under your signed agreement.',
      },
      {
        t: 'h2',
        text: '5. Refund Timeline & Support',
      },
      {
        t: 'p',
        text: 'Approved online refunds are processed back to the original payment method within 5 to 7 business days (subject to bank/Razorpay settlement cycles). For payment disputes or refund requests, contact our Support Desk at support@santhoshinfinityinfra.com or +91 8660743112 (Monday to Saturday, 9 AM to 7 PM) with your Case ID and receipt reference.',
      },
    ],
    data: {},
  },
};
