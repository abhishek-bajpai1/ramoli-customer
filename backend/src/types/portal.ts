export type ApplicationStatus =
  | "DRAFT"
  | "SUBMITTED"
  | "VERIFICATION_PENDING"
  | "DOCUMENTS_REQUIRED"
  | "UNDER_REVIEW"
  | "ON_HOLD"
  | "APPROVED"
  | "REJECTED"
  | "SANCTIONED"
  | "AGREEMENT_PENDING"
  | "READY_FOR_DISBURSEMENT"
  | "DISBURSED";

export type EmploymentType = "SALARIED" | "SELF_EMPLOYED";

export type DocumentStatus =
  | "NOT_UPLOADED"
  | "UPLOADING"
  | "UPLOADED"
  | "VERIFIED"
  | "FAILED"
  | "UNDER_REVIEW"
  | "REUPLOAD_REQUIRED";

export type VerificationState =
  | "NOT_STARTED"
  | "PENDING"
  | "VERIFIED"
  | "FAILED";

export interface StatusMeta {
  key: ApplicationStatus;
  label: string;
  message: string;
  tone: "neutral" | "info" | "warning" | "success" | "danger";
}

export interface CustomerProfile {
  id: string;
  mobile: string;
  maskedMobile: string;
  fullName?: string;
  email?: string;
  emailVerified?: boolean;
  preferredLanguage?: string;
  createdAt: string;
  updatedAt: string;
}

export interface LoanRequirementSection {
  requestedAmount: number;
  preferredTenureMonths: number;
  purpose: string;
  purposeOther?: string;
  existingRamoliCustomer?: "YES" | "NO";
}

export interface PersonalDetailsSection {
  legalName: string;
  dateOfBirth: string;
  gender: "MALE" | "FEMALE" | "OTHER" | "PREFER_NOT_TO_SAY";
  maritalStatus: "SINGLE" | "MARRIED" | "OTHER";
  pan?: string;
  maskedPan?: string;
  panProvided?: boolean;
  fatherOrSpouseName?: string;
}

export interface AddressItem {
  line1: string;
  line2?: string;
  landmark?: string;
  city: string;
  state: string;
  pinCode: string;
}

export interface AddressSection {
  currentAddress: AddressItem;
  residenceType: "OWNED" | "RENTED" | "FAMILY_OWNED" | "COMPANY_PROVIDED";
  yearsAtCurrentAddress: number;
  permanentSameAsCurrent: boolean;
  permanentAddress?: AddressItem;
}

export interface EmploymentSection {
  employmentType: EmploymentType;
  employerOrBusinessName: string;
  industry: string;
  designationOrNature: string;
  totalExperienceYears: number;
  currentTenureYears: number;
  workEmail?: string;
  gstRegistered?: "YES" | "NO";
}

export interface IncomeObligationsSection {
  monthlyNetIncome: number;
  incomeFrequency: "MONTHLY" | "BIWEEKLY" | "QUARTERLY" | "ANNUAL";
  otherMonthlyIncome?: number;
  hasExistingLoans: "YES" | "NO";
  totalExistingMonthlyEmi: number;
  creditCardObligations?: number;
}

export interface BankDetailsSection {
  accountHolderName: string;
  accountNumber?: string;
  maskedAccountNumber?: string;
  accountNumberProvided?: boolean;
  ifscCode: string;
  bankName?: string;
  branchName?: string;
  accountType: "SAVINGS" | "CURRENT" | "SALARY";
}

export interface VerificationItem {
  type: "KYC" | "PAN" | "BANK";
  status: VerificationState;
  providerFlow?: string;
  referenceId?: string;
  message?: string;
  updatedAt?: string;
  attempts: number;
}

export interface KycSection {
  kycConsentAccepted: boolean;
  kycConsentTimestamp?: string;
  kyc: VerificationItem;
  pan: VerificationItem;
  bank: VerificationItem;
}

export interface DocumentAuthenticityReport {
  verdict: "GENUINE" | "SUSPICIOUS" | "LIKELY_FAKE";
  score: number; // 0 to 100
  flags: string[];
  checksRun: string[];
  fileSha256: string;
  checkedAt: string;
}

export interface DocumentItem {
  id: string;
  category: string;
  label: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  status: DocumentStatus;
  scanStatus: "CLEAN" | "PENDING" | "REJECTED";
  uploadedAt: string;
  reuploadReason?: string;
  authenticity?: DocumentAuthenticityReport;
}

export interface ConsentRecord {
  key: string;
  label: string;
  version: string;
  accepted: boolean;
  acceptedAt: string;
}

export interface StatusHistoryEntry {
  status: ApplicationStatus;
  label: string;
  message: string;
  timestamp: string;
}

export interface CibilTradeline {
  lenderName: string;
  accountType: "CREDIT_CARD" | "PERSONAL_LOAN" | "AUTO_LOAN" | "HOME_LOAN" | "CONSUMER_DURABLE";
  ownership: "INDIVIDUAL" | "JOINT";
  status: "ACTIVE" | "CLOSED";
  openedDate: string;
  sanctionedOrLimitInr: number;
  currentBalanceInr: number;
  emiInr: number;
  overdueInr: number;
  dpdStatus: string; // e.g. "000 (Standard)" or "030 (SMA-1)"
}

export interface CibilEnquiry {
  institution: string;
  enquiryDate: string;
  purpose: string;
  amountInr: number;
}

export interface CibilReport {
  controlNumber?: string;
  bureau: "TransUnion CIBIL" | "Experian" | "Equifax" | "CRIF High Mark";
  mode: "LIVE" | "MANUAL" | "SANDBOX";
  score: number;
  riskBand: "EXCELLENT" | "GOOD" | "FAIR" | "HIGH_RISK";
  consentVerified: boolean;
  panMasked?: string;
  pulledAt: string;
  pulledBy: string;
  remarks?: string;
  reportDocId?: string;
  reportFileName?: string;
  foirPct?: number;
  summary?: {
    totalAccounts: number;
    activeAccounts: number;
    closedAccounts: number;
    totalSanctionedInr: number;
    totalCurrentBalanceInr: number;
    totalOverdueInr: number;
    creditUtilizationPct: number;
    onTimePaymentPct: number;
    creditAgeYears: number;
    enquiriesLast30Days: number;
    enquiriesLast90Days: number;
    foirPct: number;
    recommendation: "RECOMMEND_APPROVE" | "MANUAL_REVIEW" | "HIGH_RISK_DECLINE";
    recommendationNote: string;
  };
  tradelines?: CibilTradeline[];
  enquiries?: CibilEnquiry[];
}

export interface RiskComplianceChecks {
  amlScreeningCleared: boolean;
  notPoliticallyExposed: boolean;
  sanctionsWatchlistCleared: boolean;
  kycIdentityMatched: boolean;
  incomeBankVerified: boolean;
  fraudDedupeCleared: boolean;
  riskCategory: "LOW" | "MEDIUM" | "HIGH";
  remarks?: string;
  reviewedBy?: string;
  reviewedAt?: string;
}

export interface LoanApplication {
  id: string;
  applicationRef: string;
  customerId: string;
  productType: "PERSONAL_LOAN";
  status: ApplicationStatus;
  currentStep: number;
  completedSteps: number[];
  loanRequirement?: LoanRequirementSection;
  personalDetails?: PersonalDetailsSection;
  address?: AddressSection;
  employment?: EmploymentSection;
  incomeObligations?: IncomeObligationsSection;
  bankDetails?: BankDetailsSection;
  kyc?: KycSection;
  cibilReport?: CibilReport;
  riskCompliance?: RiskComplianceChecks;
  documents: DocumentItem[];
  consents: ConsentRecord[];
  statusHistory: StatusHistoryEntry[];
  pendingCustomerAction?: string;
  submittedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PortalNotification {
  id: string;
  customerId: string;
  applicationId?: string;
  applicationRef?: string;
  title: string;
  message: string;
  category: "STATUS_UPDATE" | "ACTION_REQUIRED" | "SECURITY" | "GENERAL";
  read: boolean;
  actionUrl?: string;
  createdAt: string;
}

export interface DocumentChecklistItem {
  category: string;
  label: string;
  purpose: string;
  mandatory: boolean;
  acceptedFormats: string[];
  acceptedMimeTypes: string[];
  maxSizeMb: number;
  applicableTo: ("SALARIED" | "SELF_EMPLOYED")[];
}

export interface ConsentDefinition {
  key: string;
  title: string;
  version: string;
  text: string;
  mandatory: boolean;
}

export interface PersonalLoanConfig {
  amountMin: number;
  amountMax: number;
  amountStep: number;
  tenureOptionsMonths: number[];
  minAgeYears: number;
  maxAgeYears: number;
  purposes: string[];
  industries: string[];
  states: string[];
  allowMultipleActiveApplications: boolean;
  documentChecklist: DocumentChecklistItem[];
  consents: ConsentDefinition[];
  support: {
    phone: string;
    email: string;
    hours: string;
  };
}
