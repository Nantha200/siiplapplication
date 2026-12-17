# Tenant Onboarding Workflow and API Guide

This guide describes the tenant journey in the Santhosh Infinity Infrastructure mobile app and the related PMS admin actions represented in this repository. It is based on the client implementation, not a backend OpenAPI specification. Confirm backend response schemas, role policies, transition rules, and production configuration before using it as a server contract.

## 1. Workflow overview

```text
Admin sends property invitation
  -> Tenant signs in and accepts invitation
  -> Tenant submits application and required declarations
  -> Admin reviews application and decides whether to approve
  -> Tenant uploads requested KYC documents
  -> Admin reviews each document and gives a reason for rejection/correction
  -> Admin prepares agreement
  -> Tenant downloads, signs, uploads, submits, and acknowledges agreement status
  -> Admin verifies payment (admin API only in this app)
  -> Admin completes move-in, inspection, key handover, and tenancy linking
  -> Tenant follows ongoing tenancy operations
```

In the tenant app, the **My Tenancy** screen provides application, KYC, agreements, progress, payment-history messaging, maintenance, renewal, vacate, and settings sections. The PMS admin app provides the separate review, payment verification, and move-in completion operations.

## 2. Step-by-step process

### Step 1 — Invitation and sign-in

**Admin**

Create an invitation for a specific property and tenant. The admin service requires recipient name, email, mobile number, property type (`RENT` or `LEASE`), and property ID. It can optionally link a visit booking and specify the invitation source.

**Tenant**

Sign in to the customer app. The My Tenancy screen loads invitations associated with the customer and supports accepting an invitation by ID or by token. A token can be validated before acceptance. An accepted invitation provides the property association used by the application form.

**API calls**

| Method | Path | Purpose |
|---|---|---|
| `POST` | `/api/tenant-application-invitations` | Admin creates an invitation. |
| `GET` | `/api/tenant-application-invitations/my-invitations` | Tenant lists their invitations. |
| `GET` | `/api/tenant-application-invitations/validate?token={token}` | Validate an invitation token. |
| `POST` | `/api/tenant-application-invitations/{invitationId}/accept` | Accept by invitation ID. |
| `POST` | `/api/tenant-application-invitations/accept?token={token}` | Accept by invitation token. |

### Step 2 — Submit the tenant application

The tenant selects an accepted invitation or a property associated with a site-visit feedback token, enters their application details, and confirms the privacy and accuracy declarations. The mobile app validates the intended move-in date, expected duration, occupancy counts, and declarations before submitting.

Application fields supported by the client include:

- Property association: `propertyType`, `invitationId` or `propertyId`, optionally `feedbackToken`.
- Tenancy request: `intendedMoveInDate`, `expectedDuration`, `numberOfOccupants`, `numberOfAdults`, `numberOfChildren`, optional `preferredFor` and `requiredAmenities`.
- Contact/address: optional current address, locality, city, state, pincode, preferred contact method, and alternate contact number.
- Employment: optional employment status, company/business name, occupation/designation, monthly income range, and income contributors.
- Optional co-applicant and previous landlord details.
- `privacyConsentAccepted: true`, `accuracyDeclarationAccepted: true`, and `privacyConsentVersion`.

The exact optional fields and validations are defined by `TenantApplicationPayload` in `src/api/tenantKyc.ts`. The backend must enforce the declarations and authorization independently of client validation.

**API calls**

| Method | Path | Purpose |
|---|---|---|
| `POST` | `/api/tenant-applications` | Submit an application. |
| `GET` | `/api/tenant-applications/my-applications?page={page}&size={size}` | List the signed-in tenant's applications. |
| `GET` | `/api/tenant-applications/{applicationId}` | Load one application. |
| `POST` | `/api/tenant-applications/{applicationId}/withdraw` | Withdraw an eligible application. |

### Step 3 — Application review

The tenant can review application status and customer-facing status details. Property management reviews the application and may provide a customer message. Review flags represented in the PMS client include identity, address, income, and employment verification. The admin review payload also supports internal notes and a reason; these must never be shown in tenant views.

**Admin review API**

| Method | Path | Purpose |
|---|---|---|
| `PUT` | `/api/tenant-applications/admin/{applicationId}/review` | Record verification flags, customer message, internal notes, and review reason. |
| `POST` | `/api/tenant-applications/admin/{applicationId}/approve` | Admin approves the application; a reason is required by the client. |
| `POST` | `/api/tenant-applications/admin/{applicationId}/reject` | Admin rejects the application; a reason is required by the client. |

The mobile app does not set review flags or approve applications itself. The PMS client blocks staff-role users from approving or rejecting applications; those decisions are admin-only. Do not treat client-side visibility of an application or a submitted flag as a completed verification.

### Step 4 — KYC document request and upload

Property management requests required documents. After the application is approved, the tenant can upload or resubmit KYC documents. The client loads configured document types from the tenant's KYC requests; a small set of generic categories remains as a compatibility fallback when the API returns no types. Uploads are limited to PDF, JPEG, or PNG and 5 MB in the mobile client. These client-side limits do not replace backend validation; the server must enforce configured document type, size, content, and malware-scanning rules.

**Tenant APIs**

| Method | Path | Purpose |
|---|---|---|
| `POST` | `/api/tenant/onboarding/{applicationId}/kyc/documents` | Upload a requested document as multipart data. The supplied API contract does not define the multipart field names; the mobile client currently sends `documentType` and `file`, which must be confirmed against the backend controller. |
| `PUT` | `/api/tenant/onboarding/{applicationId}/kyc/documents/{documentId}` | Resubmit a document. |
| `GET` | `/api/tenant/onboarding/{applicationId}/kyc/documents` | List uploaded KYC documents and statuses. |
| `GET` | `/api/tenant-applications/{applicationId}/kyc` | Retrieve existing-customer KYC details; the response may contain requests, documents, or both and must be confirmed with the backend. |
| `GET` | `/api/tenant/onboarding/{applicationId}/kyc/requests` | Get requested documents. |
| `GET` | `/api/tenant-applications/kyc/{documentId}/download` | Download the tenant's KYC document. |

**Admin APIs**

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/admin/tenant-applications` | List tenant applications, optionally filtered and paginated. |
| `GET` | `/api/admin/tenant-applications/{applicationId}` | Load application details, tracker, KYC summary, and history. |
| `GET` | `/api/admin/tenant-onboarding` | List onboarding records, optionally filtered by stage/status and paginated. |
| `GET` | `/api/admin/tenant-onboarding/{onboardingId}/kyc` | Load KYC summary, including `totalDocuments`, `byStatus`, `identityAccepted`, `addressProofAccepted`, `complete`, and `documents`. |
| `POST` | `/api/admin/tenant-onboarding/{applicationId}/kyc/request` | Request KYC with `documentTypes` and optional `message` in the JSON body. |
| `GET` | `/api/admin/tenant-onboarding/{applicationId}/kyc/requests` | List KYC requests. |
| `GET` | `/api/admin/tenant-onboarding/{onboardingId}/kyc/documents` | List uploaded documents for the onboarding. |
| `PATCH` | `/api/tenant-kyc/admin/{documentId}/review` | Review with `documentStatus` and optional `reviewReason`; client falls back to `POST /api/tenant-kyc/{documentId}/review` on 404. |
| `GET` | `/api/tenant-kyc/admin/{documentId}/download` | Admin download; client falls back to `/api/tenant-kyc/{documentId}/download` on 404. |

For `REJECTED` or `RESUBMISSION_REQUIRED`, the admin client requires a review reason. Only an authorized reviewer should decide a document status. Legacy `CORRECTION_REQUIRED` records remain readable, but new KYC review decisions use `RESUBMISSION_REQUIRED`. There is no KYC auto-accept or placeholder-document helper in this mobile app; acceptance is an explicit admin operation.

The Admin mobile UI does not upload KYC documents on a tenant's behalf. Tenants upload their own documents through the tenant KYC flow; Admin and Staff review the submitted documents.

### Step 5 — Agreement

After application approval and creation of an onboarding record, the tenant can list agreements, download the property team's document, upload a signed copy, submit it for review, edit/resubmit when necessary, inspect status, and acknowledge the status.

**Admin/staff APIs**

| Method | Path | Purpose |
|---|---|---|
| `POST` | `/api/admin/tenant-onboarding/{onboardingId}/agreements` | Create and publish an agreement for the tenant. |
| `GET` | `/api/admin/tenant-onboarding/{onboardingId}/agreements` | List agreements for an onboarding record. |
| `PUT` | `/api/admin/tenant-onboarding/{onboardingId}/agreements/{agreementId}` | Edit an agreement. |
| `DELETE` | `/api/admin/tenant-onboarding/{onboardingId}/agreements/{agreementId}` | Remove an agreement. |
| `PATCH` | `/api/admin/tenant-onboarding/{onboardingId}/agreements/{agreementId}/review` | Verify, request correction, or reject a tenant-submitted copy. |
| `GET` | `/api/admin/tenant-onboarding/{onboardingId}/agreements/{agreementId}/user-document` | Download the tenant-submitted copy. |
| `GET` | `/api/admin/tenant-onboarding/{onboardingId}/agreements/{agreementId}/history` | Read agreement audit history. |

The supplied agreement API notes do not define the create/edit multipart field names or the review request body. The current admin client sends agreement terms and a PDF attachment for create/edit; review currently sends `decision` and, when needed, `remarks`. Confirm these payloads against the backend controller before relying on them as a server contract.

The expected agreement status lifecycle is:

| Status | Meaning / next action |
|---|---|
| `AVAILABLE_TO_USER` | Admin published the original; tenant can download and upload a signed copy. |
| `USER_DRAFT` | Tenant uploaded a copy but has not submitted it. |
| `SUBMITTED` | Tenant submitted the copy; admin/staff reviews it. |
| `RESUBMISSION_REQUIRED` | Tenant replaces the copy and resubmits it. |
| `REJECTED` | Copy was rejected; further action depends on policy. |
| `VERIFIED` | Admin accepted the signed copy; tenant may acknowledge. |
| `ACKNOWLEDGED` | Tenant acknowledged the verified agreement. |
| `ARCHIVED` | Removed from the active tenant list but retained in history. |

The admin Agreements screen displays lifecycle guidance. **Manage Agreements** opens a case-scoped dialog with the agreements, history, review/download/delete actions, and gated Payments navigation. **New Agreement** opens a form for the case, title, type, description, prepared/printed/signing dates, optional notes, and the original PDF. The date inputs use `DD/MM/YYYY` and are sent as `YYYY-MM-DD`. The dialog only offers review decisions for `SUBMITTED` records; the tenant app provides upload, submit/resubmit, status, and acknowledgement actions.
The admin client requires an original PDF when creating each agreement and checks for explicit application approval and accepted required KYC documents before opening the create form. Payment navigation from an agreement case is enabled only after at least one active agreement exists and every active agreement is `ACKNOWLEDGED`; archived agreements are excluded. The backend must enforce the same rule for payment setup and payment operations.

**Tenant APIs**

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/tenant/onboarding/{onboardingId}/agreements` | List the tenant's agreements. |
| `GET` | `/api/tenant/onboarding/{onboardingId}/agreements/{agreementId}/document` | Download the original agreement. |
| `POST` | `/api/tenant/onboarding/{onboardingId}/agreements/{agreementId}/upload` | Upload the signed document (`file`). |
| `POST` | `/api/tenant/onboarding/{onboardingId}/agreements/{agreementId}/submit` | Submit uploaded agreement for review. |
| `PUT` | `/api/tenant/onboarding/{onboardingId}/agreements/{agreementId}/edit` | Replace a tenant-submitted document (`file`). |
| `GET` | `/api/tenant/onboarding/{onboardingId}/agreements/{agreementId}/my-upload` | Download the tenant's submitted copy. |
| `GET` | `/api/tenant/onboarding/{onboardingId}/agreements/{agreementId}/status` | Read agreement status. |
| `POST` | `/api/tenant/onboarding/{onboardingId}/agreements/{agreementId}/acknowledge` | Acknowledge agreement status. |

The tenant app surfaces agreement status and review remarks. Administrative notes and audit details must remain restricted to authorized staff.

### Step 6 — Payment

The Admin **Tenant Payments** screen lists cases at the payment stage and provides status filters, payment details, deposit-plan configuration, rent/lease configuration, cash-receipt recording, overdue rent, invoice generation, and deposit settlement actions. The backend remains authoritative for eligibility, payment status, installment limits, and workflow transitions.

**Customer payment APIs supplied by the backend**

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/tenant/onboarding/{applicationId}/payments` | Read deposit/lease entries. |
| `POST` | `/api/tenant/onboarding/{applicationId}/payments/{entryId}/razorpay-order` | Create a Razorpay order for an entry. |
| `POST` | `/api/tenant/onboarding/{applicationId}/payments/{entryId}/verify` | Verify checkout using the returned order ID, payment ID, and signature. |
| `GET` | `/api/tenant/onboarding/{applicationId}/lease-details` | Read lease details after lease payment. |
| `GET` | `/api/tenant/rent-payments` | List monthly rent payments. |
| `POST` | `/api/tenant/rent-payments/{rentPaymentId}/razorpay-order` | Create a Razorpay order for rent. |
| `POST` | `/api/tenant/rent-payments/{rentPaymentId}/verify` | Verify rent checkout using Razorpay values. |
| `GET` | `/api/tenant/onboarding/{applicationId}/payments/history` | Read payment, rent, and settlement history. |

**Admin/staff payment APIs supplied by the backend**

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/admin/tenant-onboarding/{onboardingId}` | Load onboarding/payment readiness details for a case. |
| `GET` | `/api/admin/tenant-payments/{applicationId}` | Load deposit and rent payment entries for an admin payment case. |
| `POST` | `/api/admin/tenant-payments/{applicationId}/deposit-config` | Configure a CASH or RAZORPAY deposit plan and installments. |
| `POST` | `/api/admin/tenant-payments/entries/{entryId}/cash-collected` | Record a received cash installment with a receipt reference. |
| `POST` | `/api/admin/tenant-payments/{applicationId}/lease-config` | Configure a lease payment after deposit installments are paid. |
| `POST` | `/api/admin/tenant-rent/{applicationId}/config` | Configure monthly rent, due day 1–28, and grace period 0–60 days. |
| `POST` | `/api/admin/tenant-rent/{applicationId}/generate-current-month` | Generate the current month's rent invoice. |
| `GET` | `/api/admin/tenant-rent/overdue` | List overdue rent; the backend may update overdue statuses. |
| `POST` | `/api/admin/tenant-payments/{applicationId}/deposit-settlement` | Record a refund or adjustment in the deposit ledger. |

The Admin Payments client validates basic amounts, dates, and configured limits before sending requests. Cash collection is limited to pending, server-returned deposit or lease entries explicitly marked `CASH`; monthly rent collection is not available through the Admin cash-collection action. A deposit settlement is a ledger record only; it does not initiate a bank transfer or Razorpay payout.

The customer Razorpay order/verify API contract is documented here, but the mobile **Payment History** screen still uses the older payment-intent flow. Integrate the supplied order/verify contract with an approved Razorpay checkout implementation before using it for customer payments. Never place `RAZORPAY_KEY_SECRET` in the frontend or mark a payment paid from a redirect alone.

### Step 7 — Move-in and tenancy activation

The admin move-in screen can load the readiness checklist, update inspection/utilities/access/appointment readiness, create an itemized key handover with an optional tenant acknowledgement requirement, and record individual items as returned. Tenants see item type, quantity and status and can acknowledge receipt; inventory references and access codes are not shown in the tenant list. The checklist, key-handover, and timeline paths remain proposed integrations until verified against a server implementation; payment APIs are documented in Step 6.

The existing move-in completion endpoint remains an admin action and records the actual move-in date, inspection, optional meter readings, and tenancy linking. The server must enforce approval, accepted required KYC, completed agreement, confirmed required payments, completed readiness tasks, and valid itemized handover before activating the tenancy. Client-side checks are not a security or workflow boundary.

| Method | Path | Purpose |
|---|---|---|
| `POST` | `/api/tenant-onboarding/admin/{onboardingId}/complete-move-in` | Admin records move-in and links the active tenancy. |

Example request shape:

```json
{
  "actualMoveInDate": "2026-12-01",
  "keyHandover": {
    "handoverCompleted": true,
    "numberOfKeysHandedOver": 2,
    "mailboxKeys": 1,
    "accessCards": 1
  },
  "inventoryInspection": {
    "status": "PASSED",
    "checklistCompleted": true,
    "remarks": "Initial inspection completed."
  },
  "meterReadings": {
    "electricityMeterKwh": 0,
    "waterMeterLiters": 0
  },
  "tenancyLinking": {
    "propertyId": 10053,
    "unitNumber": "A-204",
    "leaseStartDate": "2026-12-01",
    "leaseEndDate": "2027-11-30",
    "linkActiveTenancy": true,
    "updatePropertyOccupancy": true
  },
  "handoverNotes": "Keys handed to tenant."
}
```

The admin client checks that a successful response indicates completion and, when included, that property occupancy is `OCCUPIED`. This is not a tenant self-service booking endpoint.

### Step 8 — Ongoing tenancy

Once a tenancy is active, the app exposes maintenance requests, renewal requests, and vacate notices through `src/api/tenancyOperations.ts`.

| Method | Path | Purpose |
|---|---|---|
| `POST` / `GET` | `/api/tenant/onboarding/{onboardingId}/maintenance` | Submit or list maintenance requests. |
| `POST` / `GET` | `/api/tenant/onboarding/{onboardingId}/renewal` | Submit or list renewal requests. |
| `POST` / `GET` | `/api/tenant/onboarding/{onboardingId}/vacate` | Submit or list vacate notices. |

### Additional tenant workflow API calls (backend contract required)

The client also calls the following proposed routes for timeline/checklist/handover functions. They are specified in [openapi/tenant-onboarding.yaml](./openapi/tenant-onboarding.yaml), but no backend source exists in this workspace:

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/tenant/onboarding/{onboardingId}/timeline` | Current stage, outstanding tasks and tenant-visible history. |
| `GET` / `PATCH` | `/api/admin/tenant-onboarding/{onboardingId}/move-in-checklist` | Read/update staff readiness tasks. |
| `POST` | `/api/admin/tenant-onboarding/{onboardingId}/key-handovers` | Record itemized key/access-device inventory. |
| `GET` | `/api/admin/tenant-onboarding/{onboardingId}/key-handovers` | Staff view of handover inventory and acknowledgement state. |
| `PATCH` | `/api/admin/tenant-onboarding/{onboardingId}/key-handovers/{handoverId}/items/{itemId}` | Record return, loss, or damage status with audit history. |
| `GET` | `/api/tenant/onboarding/{onboardingId}/key-handovers` | List tenant-visible handovers without inventory references. |
| `POST` | `/api/tenant/onboarding/{onboardingId}/key-handovers/{handoverId}/acknowledge` | Record tenant acknowledgement or dispute. |

The webhook endpoint and staff return/update operations are backend contract items only; this client does not receive payment-webhook secrets or expose access codes. Payment API ownership and status rules are described in Step 6.

The client also has legacy fallback POST paths for creating these operations. See `src/api/tenancyOperations.ts` for payload types and accepted statuses.

Property-visit invitations submit the existing `propertyVisitBookingId` relationship. The invitation request contract does not currently accept a separate application ID; if the backend must persist a direct application link, extend and verify that contract before sending the new field. Feedback-link responses can be shared as returned absolute URLs. Token or relative-link responses require `PUBLIC_APP_ORIGIN` to be configured; the app intentionally does not invent a public host.

## 3. Tenant-data privacy behavior

`src/utils/tenantSafeDisplay.ts` defines the generic scalar-field display used by `MyTenancyScreen.tsx` for application/onboarding details. It:

- Displays top-level strings, numbers, and booleans.
- Omits keys containing `file`, `base64`, or `binary`, and keys matching `documentUrl`, `imageUrl`, `downloadUrl`, or `filePath`.
- Omits keys beginning with `internal`, `reviewer`, `reviewedBy`, `actor`, `risk`, `audit`, or `history` (case-insensitive).
- Retains customer-facing fields such as customer messages, rejection reasons, and verification-status flags.

`__tests__/tenantSafeDisplay.test.ts` covers filtering internal notes, reviewer/actor fields, risk flags, audit history, and file paths.

This is a UI display safeguard, **not an authorization boundary or API data-redaction substitute**. The server must return only fields the current tenant is authorized to see. The current helper applies to top-level scalar fields; nested object values are not rendered by that helper. Prefer an explicit tenant response allowlist/schema over relying on property-name filtering alone.

## 4. Roles and data boundaries

| Operation | Tenant | Admin/staff |
|---|---:|---:|
| List/accept own invitations | Yes | Can create invitations |
| Submit/read/withdraw own application | Yes | Review; admin approves/rejects |
| Upload/resubmit/download own KYC | Yes | Request, review, and download documents |
| Download/sign/submit own agreement | Yes | Create and review agreement |
| Payment history or payment initiation | Not provided in tenant app | Verify/reject recorded payment |
| Complete move-in/key handover | No | Yes |
| Maintenance/renewal/vacate requests | Yes | Staff-side administration as permitted |

Every endpoint must enforce user ownership and staff role on the server. An application, onboarding, document, or agreement ID is not proof of authorization.

## 5. Source map

- `src/screens/MyTenancyScreen.tsx` — tenant portal sections and step-by-step tenant interactions.
- `src/api/tenantInvitations.ts` — tenant invitation list, validation, and acceptance.
- `src/api/tenantKyc.ts` — application submission, application reads/withdrawal, onboarding, and KYC operations.
- `src/api/tenantAgreements.ts` — tenant agreement operations.
- `src/api/tenancyOperations.ts` — maintenance, renewal, and vacate requests.
- `src/api/pmsAdmin.ts` — admin application/KYC workflows, payment configuration and cash/settlement actions, and move-in completion.
- `src/api/tenantWorkflow.ts` — proposed payment schedule/intent, timeline, readiness checklist, and key-handover client calls.
- `openapi/tenant-onboarding.yaml` — proposed backend-ready API contract; it is not evidence that these routes exist.
- `src/utils/tenantSafeDisplay.ts` and `__tests__/tenantSafeDisplay.test.ts` — tenant-safe generic detail display and regression coverage.
