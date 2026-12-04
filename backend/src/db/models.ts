import mongoose, { Schema, type Model, type Document } from "mongoose";

export interface ICustomerDoc extends Document {
  mobile?: string;
  firebaseUid?: string;
  fullName?: string;
  email?: string;
  emailVerified: boolean;
  preferredLanguage: string;
  createdAt: Date;
  updatedAt: Date;
}

const CustomerSchema = new Schema<ICustomerDoc>(
  {
    mobile: { type: String, unique: true, sparse: true, index: true },
    firebaseUid: { type: String, unique: true, sparse: true, index: true },
    fullName: { type: String },
    email: { type: String, lowercase: true, trim: true, index: true },
    emailVerified: { type: Boolean, default: false },
    preferredLanguage: { type: String, default: "en-IN" },
  },
  { timestamps: true }
);

export interface IOtpChallengeDoc extends Document {
  mobile: string;
  otpHash: string;
  expiresAt: Date;
  resendAvailableAt: Date;
  attempts: number;
  maxAttempts: number;
  consumed: boolean;
  createdAt: Date;
}

const OtpChallengeSchema = new Schema<IOtpChallengeDoc>(
  {
    mobile: { type: String, required: true, index: true },
    otpHash: { type: String, required: true },
    expiresAt: {
      type: Date,
      required: true,
      index: { expireAfterSeconds: 600 },
    },
    resendAvailableAt: { type: Date, required: true },
    attempts: { type: Number, default: 0 },
    maxAttempts: { type: Number, default: 5 },
    consumed: { type: Boolean, default: false },
  },
  { timestamps: true }
);

export interface ILoanApplicationDoc extends Document {
  applicationRef: string;
  customerId: string;
  productType: "PERSONAL_LOAN";
  status: string;
  currentStep: number;
  completedSteps: number[];
  loanRequirement?: Record<string, unknown>;
  personalDetails?: Record<string, unknown>;
  address?: Record<string, unknown>;
  employment?: Record<string, unknown>;
  incomeObligations?: Record<string, unknown>;
  bankDetails?: Record<string, unknown>;
  kyc?: Record<string, unknown>;
  cibilReport?: Record<string, unknown>;
  riskCompliance?: Record<string, unknown>;
  documents: Record<string, unknown>[];
  consents: Record<string, unknown>[];
  statusHistory: Record<string, unknown>[];
  pendingCustomerAction?: string;
  idempotencyKey?: string;
  submittedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const LoanApplicationSchema = new Schema<ILoanApplicationDoc>(
  {
    applicationRef: { type: String, required: true, unique: true, index: true },
    customerId: { type: String, required: true, index: true },
    productType: { type: String, default: "PERSONAL_LOAN" },
    status: { type: String, default: "DRAFT", index: true },
    currentStep: { type: Number, default: 1 },
    completedSteps: { type: [Number], default: [] },
    loanRequirement: { type: Schema.Types.Mixed },
    personalDetails: { type: Schema.Types.Mixed },
    address: { type: Schema.Types.Mixed },
    employment: { type: Schema.Types.Mixed },
    incomeObligations: { type: Schema.Types.Mixed },
    bankDetails: { type: Schema.Types.Mixed },
    kyc: { type: Schema.Types.Mixed },
    cibilReport: { type: Schema.Types.Mixed },
    riskCompliance: { type: Schema.Types.Mixed },
    documents: { type: [Object], default: [] },
    consents: { type: [Object], default: [] },
    statusHistory: { type: [Object], default: [] },
    pendingCustomerAction: { type: String },
    idempotencyKey: { type: String, sparse: true },
    submittedAt: { type: Date },
  },
  { timestamps: true }
);

export interface IDocumentBlobDoc extends Document {
  docId: string;
  applicationId: string;
  customerId: string;
  category: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  dataBase64?: string;
  cloudinaryPublicId?: string;
  cloudinaryResourceType?: "image" | "raw";
  createdAt: Date;
}

const DocumentBlobSchema = new Schema<IDocumentBlobDoc>(
  {
    docId: { type: String, required: true, unique: true, index: true },
    applicationId: { type: String, required: true, index: true },
    customerId: { type: String, required: true, index: true },
    category: { type: String, required: true },
    fileName: { type: String, required: true },
    mimeType: { type: String, required: true },
    sizeBytes: { type: Number, required: true },
    dataBase64: { type: String },
    cloudinaryPublicId: { type: String },
    cloudinaryResourceType: { type: String },
  },
  { timestamps: true }
);

export interface INotificationDoc extends Document {
  customerId: string;
  applicationId?: string;
  applicationRef?: string;
  title: string;
  message: string;
  category: string;
  read: boolean;
  actionUrl?: string;
  createdAt: Date;
}

const NotificationSchema = new Schema<INotificationDoc>(
  {
    customerId: { type: String, required: true, index: true },
    applicationId: { type: String },
    applicationRef: { type: String },
    title: { type: String, required: true },
    message: { type: String, required: true },
    category: { type: String, default: "GENERAL" },
    read: { type: Boolean, default: false },
    actionUrl: { type: String },
  },
  { timestamps: true }
);

export const CustomerModel: Model<ICustomerDoc> =
  mongoose.models.Customer ||
  mongoose.model<ICustomerDoc>("Customer", CustomerSchema);

export const OtpChallengeModel: Model<IOtpChallengeDoc> =
  mongoose.models.OtpChallenge ||
  mongoose.model<IOtpChallengeDoc>("OtpChallenge", OtpChallengeSchema);

export const LoanApplicationModel: Model<ILoanApplicationDoc> =
  mongoose.models.LoanApplication ||
  mongoose.model<ILoanApplicationDoc>("LoanApplication", LoanApplicationSchema);

export const DocumentBlobModel: Model<IDocumentBlobDoc> =
  mongoose.models.DocumentBlob ||
  mongoose.model<IDocumentBlobDoc>("DocumentBlob", DocumentBlobSchema);

export interface IAuditLogDoc extends Document {
  event: string;
  customerId?: string;
  applicationId?: string;
  applicationRef?: string;
  ipAddress?: string;
  userAgent?: string;
  metadata?: Record<string, unknown>;
  createdAt: Date;
}

const AuditLogSchema = new Schema<IAuditLogDoc>(
  {
    event: { type: String, required: true, index: true },
    customerId: { type: String, index: true },
    applicationId: { type: String, index: true },
    applicationRef: { type: String },
    ipAddress: { type: String },
    userAgent: { type: String },
    metadata: { type: Schema.Types.Mixed },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

export const NotificationModel: Model<INotificationDoc> =
  mongoose.models.Notification ||
  mongoose.model<INotificationDoc>("Notification", NotificationSchema);

export const AuditLogModel: Model<IAuditLogDoc> =
  mongoose.models.AuditLog ||
  mongoose.model<IAuditLogDoc>("AuditLog", AuditLogSchema);
