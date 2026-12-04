import crypto from "crypto";
import fs from "fs";
import path from "path";
import { connectMongo } from "./mongodb";
import {
  CustomerModel,
  DocumentBlobModel,
  LoanApplicationModel,
  NotificationModel,
  OtpChallengeModel,
} from "./models";
import { STATUS_MODEL } from "../config/personal-loan";
import { maskAccountNumber, maskMobile, maskPan } from "../validation/schemas";
import type {
  ApplicationStatus,
  ConsentRecord,
  CustomerProfile,
  DocumentItem,
  KycSection,
  LoanApplication,
  PortalNotification,
  StatusHistoryEntry,
} from "../types/portal";

interface StoredOtp {
  id: string;
  mobile: string;
  otpHash: string;
  expiresAt: string;
  resendAvailableAt: string;
  attempts: number;
  maxAttempts: number;
  consumed: boolean;
  createdAt: string;
}

interface StoredCustomer {
  id: string;
  mobile?: string;
  firebaseUid?: string;
  fullName?: string;
  email?: string;
  emailVerified: boolean;
  preferredLanguage: string;
  createdAt: string;
  updatedAt: string;
}

interface StoredDocumentBlob {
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
  createdAt: string;
}

interface DevStoreData {
  customers: StoredCustomer[];
  otps: StoredOtp[];
  applications: (LoanApplication & { idempotencyKey?: string })[];
  documentBlobs: StoredDocumentBlob[];
  notifications: PortalNotification[];
}

const DEV_DB_PATH = path.join(process.cwd(), ".ramoli-dev-db.json");

function readDevStore(): DevStoreData {
  try {
    if (!fs.existsSync(DEV_DB_PATH)) {
      return {
        customers: [],
        otps: [],
        applications: [],
        documentBlobs: [],
        notifications: [],
      };
    }
    return JSON.parse(fs.readFileSync(DEV_DB_PATH, "utf-8")) as DevStoreData;
  } catch {
    return {
      customers: [],
      otps: [],
      applications: [],
      documentBlobs: [],
      notifications: [],
    };
  }
}

function writeDevStore(data: DevStoreData): void {
  fs.writeFileSync(DEV_DB_PATH, JSON.stringify(data, null, 2), "utf-8");
}

function newId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(8).toString("hex")}`;
}

function generateApplicationRef(): string {
  const year = new Date().getFullYear();
  const suffix = crypto.randomInt(100000, 999999);
  return `RML-PL-${year}-${suffix}`;
}

function toCustomerProfile(doc: {
  id?: string;
  _id?: unknown;
  mobile?: string;
  fullName?: string;
  email?: string;
  emailVerified?: boolean;
  preferredLanguage?: string;
  createdAt: Date | string;
  updatedAt: Date | string;
}): CustomerProfile {
  return {
    id: doc.id ?? String(doc._id),
    mobile: doc.mobile ?? "",
    maskedMobile: doc.mobile ? maskMobile(doc.mobile) : doc.email ?? "Google Account",
    fullName: doc.fullName,
    email: doc.email,
    emailVerified: Boolean(doc.emailVerified),
    preferredLanguage: doc.preferredLanguage ?? "en-IN",
    createdAt: new Date(doc.createdAt).toISOString(),
    updatedAt: new Date(doc.updatedAt).toISOString(),
  };
}

function sanitizeApplicationForClient(app: LoanApplication): LoanApplication {
  const clone: LoanApplication = JSON.parse(JSON.stringify(app));
  if (clone.personalDetails?.pan) {
    clone.personalDetails.maskedPan = maskPan(clone.personalDetails.pan);
    clone.personalDetails.panProvided = true;
    delete clone.personalDetails.pan;
  }
  if (clone.bankDetails?.accountNumber) {
    clone.bankDetails.maskedAccountNumber = maskAccountNumber(
      clone.bankDetails.accountNumber
    );
    clone.bankDetails.accountNumberProvided = true;
    delete clone.bankDetails.accountNumber;
  }
  return clone;
}

export function defaultKycSection(): KycSection {
  return {
    kycConsentAccepted: false,
    kyc: { type: "KYC", status: "NOT_STARTED", attempts: 0 },
    pan: { type: "PAN", status: "NOT_STARTED", attempts: 0 },
    bank: { type: "BANK", status: "NOT_STARTED", attempts: 0 },
  };
}

export const repository = {
  async findLatestOtp(mobile: string): Promise<StoredOtp | null> {
    const mongo = await connectMongo();
    if (mongo) {
      const doc = await OtpChallengeModel.findOne({ mobile, consumed: false })
        .sort({ createdAt: -1 })
        .lean();
      if (!doc) return null;
      return {
        id: String(doc._id),
        mobile: doc.mobile,
        otpHash: doc.otpHash,
        expiresAt: new Date(doc.expiresAt).toISOString(),
        resendAvailableAt: new Date(doc.resendAvailableAt).toISOString(),
        attempts: doc.attempts,
        maxAttempts: doc.maxAttempts,
        consumed: doc.consumed,
        createdAt: new Date(doc.createdAt).toISOString(),
      };
    }

    const store = readDevStore();
    const matches = store.otps
      .filter((o) => o.mobile === mobile && !o.consumed)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return matches[0] ?? null;
  },

  async createOtp(input: {
    mobile: string;
    otpHash: string;
    expiresAt: Date;
    resendAvailableAt: Date;
  }): Promise<StoredOtp> {
    const mongo = await connectMongo();
    if (mongo) {
      await OtpChallengeModel.updateMany(
        { mobile: input.mobile, consumed: false },
        { $set: { consumed: true } }
      );
      const doc = await OtpChallengeModel.create({
        mobile: input.mobile,
        otpHash: input.otpHash,
        expiresAt: input.expiresAt,
        resendAvailableAt: input.resendAvailableAt,
        attempts: 0,
        maxAttempts: 5,
        consumed: false,
      });
      return {
        id: String(doc._id),
        mobile: doc.mobile,
        otpHash: doc.otpHash,
        expiresAt: doc.expiresAt.toISOString(),
        resendAvailableAt: doc.resendAvailableAt.toISOString(),
        attempts: doc.attempts,
        maxAttempts: doc.maxAttempts,
        consumed: doc.consumed,
        createdAt: doc.createdAt.toISOString(),
      };
    }

    const store = readDevStore();
    store.otps.forEach((o) => {
      if (o.mobile === input.mobile && !o.consumed) o.consumed = true;
    });
    const record: StoredOtp = {
      id: newId("otp"),
      mobile: input.mobile,
      otpHash: input.otpHash,
      expiresAt: input.expiresAt.toISOString(),
      resendAvailableAt: input.resendAvailableAt.toISOString(),
      attempts: 0,
      maxAttempts: 5,
      consumed: false,
      createdAt: new Date().toISOString(),
    };
    store.otps.push(record);
    writeDevStore(store);
    return record;
  },

  async updateOtp(
    id: string,
    patch: Partial<Pick<StoredOtp, "attempts" | "consumed">>
  ): Promise<void> {
    const mongo = await connectMongo();
    if (mongo) {
      await OtpChallengeModel.findByIdAndUpdate(id, { $set: patch });
      return;
    }
    const store = readDevStore();
    const target = store.otps.find((o) => o.id === id);
    if (target) {
      Object.assign(target, patch);
      writeDevStore(store);
    }
  },

  async findOrCreateCustomerByMobile(
    mobile: string
  ): Promise<{ customer: CustomerProfile; isNew: boolean }> {
    const mongo = await connectMongo();
    if (mongo) {
      const existing = await CustomerModel.findOne({ mobile }).lean();
      if (existing) {
        return { customer: toCustomerProfile(existing), isNew: false };
      }
      const created = await CustomerModel.create({ mobile });
      return { customer: toCustomerProfile(created), isNew: true };
    }

    const store = readDevStore();
    const existing = store.customers.find((c) => c.mobile === mobile);
    if (existing) {
      return { customer: toCustomerProfile(existing), isNew: false };
    }
    const now = new Date().toISOString();
    const created: StoredCustomer = {
      id: newId("cust"),
      mobile,
      emailVerified: false,
      preferredLanguage: "en-IN",
      createdAt: now,
      updatedAt: now,
    };
    store.customers.push(created);
    writeDevStore(store);
    return { customer: toCustomerProfile(created), isNew: true };
  },

  async findOrCreateCustomerByGoogle(input: {
    firebaseUid: string;
    email: string;
    fullName?: string;
  }): Promise<{ customer: CustomerProfile; isNew: boolean }> {
    const normalizedEmail = input.email.trim().toLowerCase();
    const mongo = await connectMongo();
    if (mongo) {
      const existing = await CustomerModel.findOne({
        $or: [{ firebaseUid: input.firebaseUid }, { email: normalizedEmail }],
      });
      if (existing) {
        if (!existing.firebaseUid) existing.firebaseUid = input.firebaseUid;
        if (!existing.fullName && input.fullName) existing.fullName = input.fullName;
        existing.emailVerified = true;
        await existing.save();
        return { customer: toCustomerProfile(existing.toObject()), isNew: false };
      }
      const created = await CustomerModel.create({
        firebaseUid: input.firebaseUid,
        email: normalizedEmail,
        fullName: input.fullName,
        emailVerified: true,
      });
      return { customer: toCustomerProfile(created.toObject()), isNew: true };
    }

    const store = readDevStore();
    const existing = store.customers.find(
      (c) =>
        c.firebaseUid === input.firebaseUid ||
        (c.email && c.email.toLowerCase() === normalizedEmail)
    );
    if (existing) {
      if (!existing.firebaseUid) existing.firebaseUid = input.firebaseUid;
      if (!existing.fullName && input.fullName) existing.fullName = input.fullName;
      existing.emailVerified = true;
      existing.updatedAt = new Date().toISOString();
      writeDevStore(store);
      return { customer: toCustomerProfile(existing), isNew: false };
    }

    const now = new Date().toISOString();
    const created: StoredCustomer = {
      id: newId("cust"),
      firebaseUid: input.firebaseUid,
      email: normalizedEmail,
      fullName: input.fullName,
      emailVerified: true,
      preferredLanguage: "en-IN",
      createdAt: now,
      updatedAt: now,
    };
    store.customers.push(created);
    writeDevStore(store);
    return { customer: toCustomerProfile(created), isNew: true };
  },

  async getCustomerById(customerId: string): Promise<CustomerProfile | null> {
    const mongo = await connectMongo();
    if (mongo) {
      try {
        const doc = await CustomerModel.findById(customerId).lean();
        return doc ? toCustomerProfile(doc) : null;
      } catch {
        return null;
      }
    }
    const store = readDevStore();
    const found = store.customers.find((c) => c.id === customerId);
    return found ? toCustomerProfile(found) : null;
  },

  async updateCustomerProfile(
    customerId: string,
    patch: { fullName?: string; email?: string; preferredLanguage?: string }
  ): Promise<CustomerProfile | null> {
    const mongo = await connectMongo();
    if (mongo) {
      const doc = await CustomerModel.findByIdAndUpdate(
        customerId,
        { $set: patch },
        { new: true }
      ).lean();
      return doc ? toCustomerProfile(doc) : null;
    }
    const store = readDevStore();
    const found = store.customers.find((c) => c.id === customerId);
    if (!found) return null;
    if (patch.fullName !== undefined) found.fullName = patch.fullName;
    if (patch.email !== undefined) found.email = patch.email;
    if (patch.preferredLanguage !== undefined) {
      found.preferredLanguage = patch.preferredLanguage;
    }
    found.updatedAt = new Date().toISOString();
    writeDevStore(store);
    return toCustomerProfile(found);
  },

  async listApplicationsByCustomer(
    customerId: string
  ): Promise<LoanApplication[]> {
    const mongo = await connectMongo();
    if (mongo) {
      const docs = await LoanApplicationModel.find({ customerId })
        .sort({ updatedAt: -1 })
        .lean();
      return docs.map((d) =>
        sanitizeApplicationForClient({
          ...(d as unknown as LoanApplication),
          id: String(d._id),
          createdAt: new Date(d.createdAt).toISOString(),
          updatedAt: new Date(d.updatedAt).toISOString(),
          submittedAt: d.submittedAt
            ? new Date(d.submittedAt).toISOString()
            : undefined,
        })
      );
    }

    const store = readDevStore();
    return store.applications
      .filter((a) => a.customerId === customerId)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .map(sanitizeApplicationForClient);
  },

  async getApplicationForCustomer(
    applicationId: string,
    customerId: string
  ): Promise<LoanApplication | null> {
    const mongo = await connectMongo();
    if (mongo) {
      let doc;
      try {
        doc = await LoanApplicationModel.findOne({
          _id: applicationId,
          customerId,
        }).lean();
      } catch {
        return null;
      }
      if (!doc) return null;
      return sanitizeApplicationForClient({
        ...(doc as unknown as LoanApplication),
        id: String(doc._id),
        createdAt: new Date(doc.createdAt).toISOString(),
        updatedAt: new Date(doc.updatedAt).toISOString(),
        submittedAt: doc.submittedAt
          ? new Date(doc.submittedAt).toISOString()
          : undefined,
      });
    }

    const store = readDevStore();
    const found = store.applications.find(
      (a) => a.id === applicationId && a.customerId === customerId
    );
    return found ? sanitizeApplicationForClient(found) : null;
  },

  async createApplication(customerId: string): Promise<LoanApplication> {
    const now = new Date().toISOString();
    const initialHistory: StatusHistoryEntry[] = [
      {
        status: "DRAFT",
        label: STATUS_MODEL.DRAFT.label,
        message: STATUS_MODEL.DRAFT.message,
        timestamp: now,
      },
    ];
    const applicationRef = generateApplicationRef();

    const mongo = await connectMongo();
    if (mongo) {
      const doc = await LoanApplicationModel.create({
        applicationRef,
        customerId,
        productType: "PERSONAL_LOAN",
        status: "DRAFT",
        currentStep: 1,
        completedSteps: [],
        kyc: defaultKycSection(),
        documents: [],
        consents: [],
        statusHistory: initialHistory,
      });
      return sanitizeApplicationForClient({
        ...(doc.toObject() as unknown as LoanApplication),
        id: String(doc._id),
        createdAt: doc.createdAt.toISOString(),
        updatedAt: doc.updatedAt.toISOString(),
      });
    }

    const store = readDevStore();
    const record: LoanApplication = {
      id: newId("app"),
      applicationRef,
      customerId,
      productType: "PERSONAL_LOAN",
      status: "DRAFT",
      currentStep: 1,
      completedSteps: [],
      kyc: defaultKycSection(),
      documents: [],
      consents: [],
      statusHistory: initialHistory,
      createdAt: now,
      updatedAt: now,
    };
    store.applications.push(record);
    writeDevStore(store);
    return sanitizeApplicationForClient(record);
  },

  async updateApplicationSection(
    applicationId: string,
    customerId: string,
    section: string,
    payload: Record<string, unknown>,
    stepNumber: number
  ): Promise<LoanApplication | null> {
    const now = new Date().toISOString();

    const transformSection = (
      existing: Record<string, unknown> | undefined
    ): Record<string, unknown> => {
      const merged = { ...(existing ?? {}), ...payload };
      if (section === "personalDetails") {
        if (typeof payload.pan === "string" && payload.pan.trim().length === 10) {
          merged.maskedPan = maskPan(payload.pan);
          merged.panProvided = true;
        }
        delete merged.pan;
      }
      if (section === "bankDetails") {
        if (
          typeof payload.accountNumber === "string" &&
          payload.accountNumber.trim().length >= 9
        ) {
          merged.maskedAccountNumber = maskAccountNumber(payload.accountNumber);
          merged.accountNumberProvided = true;
        }
        delete merged.accountNumber;
      }
      return merged;
    };

    const mongo = await connectMongo();
    if (mongo) {
      const doc = await LoanApplicationModel.findOne({
        _id: applicationId,
        customerId,
      });
      if (!doc || doc.status !== "DRAFT") return null;

      const existingSection = doc.get(section) as
        | Record<string, unknown>
        | undefined;
      doc.set(section, transformSection(existingSection));
      const completed = new Set<number>(doc.completedSteps ?? []);
      completed.add(stepNumber);
      doc.completedSteps = Array.from(completed).sort((a, b) => a - b);
      doc.currentStep = Math.max(
        Math.min(doc.currentStep || 1, 3),
        Math.min(stepNumber + 1, 3)
      );
      doc.markModified(section);
      await doc.save();

      return sanitizeApplicationForClient({
        ...(doc.toObject() as unknown as LoanApplication),
        id: String(doc._id),
        createdAt: doc.createdAt.toISOString(),
        updatedAt: doc.updatedAt.toISOString(),
      });
    }

    const store = readDevStore();
    const target = store.applications.find(
      (a) => a.id === applicationId && a.customerId === customerId
    );
    if (!target || target.status !== "DRAFT") return null;

    const existingSection = (target as unknown as Record<string, unknown>)[
      section
    ] as Record<string, unknown> | undefined;
    (target as unknown as Record<string, unknown>)[section] =
      transformSection(existingSection);
    const completed = new Set<number>(target.completedSteps ?? []);
    completed.add(stepNumber);
    target.completedSteps = Array.from(completed).sort((a, b) => a - b);
    target.currentStep = Math.max(
      Math.min(target.currentStep || 1, 3),
      Math.min(stepNumber + 1, 3)
    );
    target.updatedAt = now;
    writeDevStore(store);
    return sanitizeApplicationForClient(target);
  },

  async saveDraftProgress(
    applicationId: string,
    customerId: string,
    currentStep: number,
    sections: Partial<
      Record<
        | "loanRequirement"
        | "personalDetails"
        | "address"
        | "employment"
        | "incomeObligations"
        | "bankDetails",
        Record<string, unknown>
      >
    >
  ): Promise<LoanApplication | null> {
    const clampedStep = Math.min(Math.max(Math.round(currentStep || 1), 1), 3);
    const now = new Date().toISOString();

    const applyMerge = (
      sectionKey: string,
      existing: Record<string, unknown> | undefined,
      incoming: Record<string, unknown>
    ): Record<string, unknown> => {
      const merged: Record<string, unknown> = { ...(existing ?? {}) };
      for (const [k, v] of Object.entries(incoming)) {
        if (v !== undefined) {
          merged[k] = v;
        }
      }
      if (sectionKey === "personalDetails") {
        if (
          typeof incoming.pan === "string" &&
          incoming.pan.trim().length === 10
        ) {
          merged.maskedPan = maskPan(incoming.pan);
          merged.panProvided = true;
        }
        delete merged.pan;
      }
      if (sectionKey === "bankDetails") {
        if (
          typeof incoming.accountNumber === "string" &&
          incoming.accountNumber.trim().length >= 9
        ) {
          merged.maskedAccountNumber = maskAccountNumber(
            incoming.accountNumber
          );
          merged.accountNumberProvided = true;
        }
        delete merged.accountNumber;
      }
      return merged;
    };

    const mongo = await connectMongo();
    if (mongo) {
      const doc = await LoanApplicationModel.findOne({
        _id: applicationId,
        customerId,
      });
      if (!doc || doc.status !== "DRAFT") return null;

      for (const [key, payload] of Object.entries(sections)) {
        if (!payload || typeof payload !== "object") continue;
        const existingSection = doc.get(key) as
          | Record<string, unknown>
          | undefined;
        doc.set(key, applyMerge(key, existingSection, payload));
        doc.markModified(key);
      }
      doc.currentStep = clampedStep;
      await doc.save();

      return sanitizeApplicationForClient({
        ...(doc.toObject() as unknown as LoanApplication),
        id: String(doc._id),
        createdAt: doc.createdAt.toISOString(),
        updatedAt: doc.updatedAt.toISOString(),
      });
    }

    const store = readDevStore();
    const target = store.applications.find(
      (a) => a.id === applicationId && a.customerId === customerId
    );
    if (!target || target.status !== "DRAFT") return null;

    for (const [key, payload] of Object.entries(sections)) {
      if (!payload || typeof payload !== "object") continue;
      const existingSection = (target as unknown as Record<string, unknown>)[
        key
      ] as Record<string, unknown> | undefined;
      (target as unknown as Record<string, unknown>)[key] = applyMerge(
        key,
        existingSection,
        payload
      );
    }
    target.currentStep = clampedStep;
    target.updatedAt = now;
    writeDevStore(store);
    return sanitizeApplicationForClient(target);
  },

  async saveVerificationState(
    applicationId: string,
    customerId: string,
    kyc: KycSection
  ): Promise<LoanApplication | null> {
    const mongo = await connectMongo();
    if (mongo) {
      const doc = await LoanApplicationModel.findOne({
        _id: applicationId,
        customerId,
      });
      if (!doc) return null;
      doc.kyc = kyc as unknown as Record<string, unknown>;
      const completed = new Set<number>(doc.completedSteps ?? []);
      if (kyc.kycConsentAccepted) completed.add(7);
      doc.completedSteps = Array.from(completed).sort((a, b) => a - b);
      doc.markModified("kyc");
      await doc.save();
      return sanitizeApplicationForClient({
        ...(doc.toObject() as unknown as LoanApplication),
        id: String(doc._id),
        createdAt: doc.createdAt.toISOString(),
        updatedAt: doc.updatedAt.toISOString(),
      });
    }

    const store = readDevStore();
    const target = store.applications.find(
      (a) => a.id === applicationId && a.customerId === customerId
    );
    if (!target) return null;
    target.kyc = kyc;
    const completed = new Set<number>(target.completedSteps ?? []);
    if (kyc.kycConsentAccepted) completed.add(7);
    target.completedSteps = Array.from(completed).sort((a, b) => a - b);
    target.updatedAt = new Date().toISOString();
    writeDevStore(store);
    return sanitizeApplicationForClient(target);
  },

  async saveDocument(
    applicationId: string,
    customerId: string,
    item: DocumentItem,
    storage: {
      dataBase64?: string;
      cloudinaryPublicId?: string;
      cloudinaryResourceType?: "image" | "raw";
    }
  ): Promise<LoanApplication | null> {
    const mongo = await connectMongo();
    if (mongo) {
      const doc = await LoanApplicationModel.findOne({
        _id: applicationId,
        customerId,
      });
      if (!doc) return null;
      await DocumentBlobModel.deleteMany({
        applicationId,
        customerId,
        category: item.category,
      });
      await DocumentBlobModel.create({
        docId: item.id,
        applicationId,
        customerId,
        category: item.category,
        fileName: item.fileName,
        mimeType: item.mimeType,
        sizeBytes: item.sizeBytes,
        dataBase64: storage.dataBase64,
        cloudinaryPublicId: storage.cloudinaryPublicId,
        cloudinaryResourceType: storage.cloudinaryResourceType,
      });
      const existingDocs = (doc.documents as unknown as DocumentItem[]) ?? [];
      const filtered = existingDocs.filter((d) => d.category !== item.category);
      filtered.push(item);
      doc.documents = filtered as unknown as Record<string, unknown>[];
      const completed = new Set<number>(doc.completedSteps ?? []);
      completed.add(8);
      doc.completedSteps = Array.from(completed).sort((a, b) => a - b);
      doc.markModified("documents");
      await doc.save();
      return sanitizeApplicationForClient({
        ...(doc.toObject() as unknown as LoanApplication),
        id: String(doc._id),
        createdAt: doc.createdAt.toISOString(),
        updatedAt: doc.updatedAt.toISOString(),
      });
    }

    const store = readDevStore();
    const target = store.applications.find(
      (a) => a.id === applicationId && a.customerId === customerId
    );
    if (!target) return null;
    store.documentBlobs = store.documentBlobs.filter(
      (b) => !(b.applicationId === applicationId && b.category === item.category)
    );
    store.documentBlobs.push({
      docId: item.id,
      applicationId,
      customerId,
      category: item.category,
      fileName: item.fileName,
      mimeType: item.mimeType,
      sizeBytes: item.sizeBytes,
      dataBase64: storage.dataBase64,
      cloudinaryPublicId: storage.cloudinaryPublicId,
      cloudinaryResourceType: storage.cloudinaryResourceType,
      createdAt: new Date().toISOString(),
    });
    target.documents = target.documents.filter(
      (d) => d.category !== item.category
    );
    target.documents.push(item);
    const completed = new Set<number>(target.completedSteps ?? []);
    completed.add(8);
    target.completedSteps = Array.from(completed).sort((a, b) => a - b);
    target.updatedAt = new Date().toISOString();
    writeDevStore(store);
    return sanitizeApplicationForClient(target);
  },

  async getDocumentBlob(
    applicationId: string,
    docId: string,
    customerId: string
  ): Promise<StoredDocumentBlob | null> {
    const mongo = await connectMongo();
    if (mongo) {
      const doc = await DocumentBlobModel.findOne({
        docId,
        applicationId,
        customerId,
      }).lean();
      if (!doc) return null;
      return {
        docId: doc.docId,
        applicationId: doc.applicationId,
        customerId: doc.customerId,
        category: doc.category,
        fileName: doc.fileName,
        mimeType: doc.mimeType,
        sizeBytes: doc.sizeBytes,
        dataBase64: doc.dataBase64,
        cloudinaryPublicId: doc.cloudinaryPublicId,
        cloudinaryResourceType: doc.cloudinaryResourceType,
        createdAt: new Date(doc.createdAt).toISOString(),
      };
    }

    const store = readDevStore();
    return (
      store.documentBlobs.find(
        (b) =>
          b.docId === docId &&
          b.applicationId === applicationId &&
          b.customerId === customerId
      ) ?? null
    );
  },

  async removeDocument(
    applicationId: string,
    docId: string,
    customerId: string
  ): Promise<LoanApplication | null> {
    const mongo = await connectMongo();
    if (mongo) {
      const doc = await LoanApplicationModel.findOne({
        _id: applicationId,
        customerId,
      });
      if (
        !doc ||
        (doc.status !== "DRAFT" && doc.status !== "DOCUMENTS_REQUIRED")
      ) {
        return null;
      }
      await DocumentBlobModel.deleteOne({ docId, applicationId, customerId });
      const existingDocs = (doc.documents as unknown as DocumentItem[]) ?? [];
      doc.documents = existingDocs.filter(
        (d) => d.id !== docId
      ) as unknown as Record<string, unknown>[];
      doc.markModified("documents");
      await doc.save();
      return sanitizeApplicationForClient({
        ...(doc.toObject() as unknown as LoanApplication),
        id: String(doc._id),
        createdAt: doc.createdAt.toISOString(),
        updatedAt: doc.updatedAt.toISOString(),
      });
    }

    const store = readDevStore();
    const target = store.applications.find(
      (a) => a.id === applicationId && a.customerId === customerId
    );
    if (
      !target ||
      (target.status !== "DRAFT" && target.status !== "DOCUMENTS_REQUIRED")
    ) {
      return null;
    }
    store.documentBlobs = store.documentBlobs.filter(
      (b) => !(b.docId === docId && b.applicationId === applicationId)
    );
    target.documents = target.documents.filter((d) => d.id !== docId);
    target.updatedAt = new Date().toISOString();
    writeDevStore(store);
    return sanitizeApplicationForClient(target);
  },

  async saveConsents(
    applicationId: string,
    customerId: string,
    consents: ConsentRecord[]
  ): Promise<LoanApplication | null> {
    const mongo = await connectMongo();
    if (mongo) {
      const doc = await LoanApplicationModel.findOne({
        _id: applicationId,
        customerId,
      });
      if (!doc || doc.status !== "DRAFT") return null;
      doc.consents = consents as unknown as Record<string, unknown>[];
      const completed = new Set<number>(doc.completedSteps ?? []);
      completed.add(9);
      completed.add(10);
      doc.completedSteps = Array.from(completed).sort((a, b) => a - b);
      doc.markModified("consents");
      await doc.save();
      return sanitizeApplicationForClient({
        ...(doc.toObject() as unknown as LoanApplication),
        id: String(doc._id),
        createdAt: doc.createdAt.toISOString(),
        updatedAt: doc.updatedAt.toISOString(),
      });
    }

    const store = readDevStore();
    const target = store.applications.find(
      (a) => a.id === applicationId && a.customerId === customerId
    );
    if (!target || target.status !== "DRAFT") return null;
    target.consents = consents;
    const completed = new Set<number>(target.completedSteps ?? []);
    completed.add(9);
    completed.add(10);
    target.completedSteps = Array.from(completed).sort((a, b) => a - b);
    target.updatedAt = new Date().toISOString();
    writeDevStore(store);
    return sanitizeApplicationForClient(target);
  },

  async submitApplication(
    applicationId: string,
    customerId: string,
    idempotencyKey?: string
  ): Promise<{ application: LoanApplication; alreadySubmitted: boolean } | null> {
    const now = new Date();
    const nowIso = now.toISOString();
    const nextStatus: ApplicationStatus = "SUBMITTED";
    const historyEntry: StatusHistoryEntry = {
      status: nextStatus,
      label: STATUS_MODEL[nextStatus].label,
      message: STATUS_MODEL[nextStatus].message,
      timestamp: nowIso,
    };

    const mongo = await connectMongo();
    if (mongo) {
      const doc = await LoanApplicationModel.findOne({
        _id: applicationId,
        customerId,
      });
      if (!doc) return null;
      if (doc.status !== "DRAFT") {
        return {
          application: sanitizeApplicationForClient({
            ...(doc.toObject() as unknown as LoanApplication),
            id: String(doc._id),
            createdAt: doc.createdAt.toISOString(),
            updatedAt: doc.updatedAt.toISOString(),
            submittedAt: doc.submittedAt?.toISOString(),
          }),
          alreadySubmitted: true,
        };
      }
      doc.status = nextStatus;
      doc.submittedAt = now;
      if (idempotencyKey) doc.idempotencyKey = idempotencyKey;
      doc.statusHistory = [
        ...(doc.statusHistory ?? []),
        historyEntry as unknown as Record<string, unknown>,
      ];
      doc.completedSteps = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
      doc.markModified("statusHistory");
      await doc.save();

      return {
        application: sanitizeApplicationForClient({
          ...(doc.toObject() as unknown as LoanApplication),
          id: String(doc._id),
          createdAt: doc.createdAt.toISOString(),
          updatedAt: doc.updatedAt.toISOString(),
          submittedAt: nowIso,
        }),
        alreadySubmitted: false,
      };
    }

    const store = readDevStore();
    const target = store.applications.find(
      (a) => a.id === applicationId && a.customerId === customerId
    );
    if (!target) return null;
    if (target.status !== "DRAFT") {
      return {
        application: sanitizeApplicationForClient(target),
        alreadySubmitted: true,
      };
    }
    target.status = nextStatus;
    target.submittedAt = nowIso;
    if (idempotencyKey) target.idempotencyKey = idempotencyKey;
    target.statusHistory = [...target.statusHistory, historyEntry];
    target.completedSteps = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    target.updatedAt = nowIso;
    writeDevStore(store);
    return {
      application: sanitizeApplicationForClient(target),
      alreadySubmitted: false,
    };
  },

  async createNotification(input: {
    customerId: string;
    applicationId?: string;
    applicationRef?: string;
    title: string;
    message: string;
    category: PortalNotification["category"];
    actionUrl?: string;
  }): Promise<PortalNotification> {
    const mongo = await connectMongo();
    if (mongo) {
      const doc = await NotificationModel.create({ ...input, read: false });
      return {
        id: String(doc._id),
        customerId: doc.customerId,
        applicationId: doc.applicationId,
        applicationRef: doc.applicationRef,
        title: doc.title,
        message: doc.message,
        category: doc.category as PortalNotification["category"],
        read: doc.read,
        actionUrl: doc.actionUrl,
        createdAt: doc.createdAt.toISOString(),
      };
    }

    const store = readDevStore();
    const record: PortalNotification = {
      id: newId("ntf"),
      ...input,
      read: false,
      createdAt: new Date().toISOString(),
    };
    store.notifications.push(record);
    writeDevStore(store);
    return record;
  },

  async listNotifications(customerId: string): Promise<PortalNotification[]> {
    const mongo = await connectMongo();
    if (mongo) {
      const docs = await NotificationModel.find({ customerId })
        .sort({ createdAt: -1 })
        .limit(50)
        .lean();
      return docs.map((d) => ({
        id: String(d._id),
        customerId: d.customerId,
        applicationId: d.applicationId,
        applicationRef: d.applicationRef,
        title: d.title,
        message: d.message,
        category: d.category as PortalNotification["category"],
        read: d.read,
        actionUrl: d.actionUrl,
        createdAt: new Date(d.createdAt).toISOString(),
      }));
    }

    const store = readDevStore();
    return store.notifications
      .filter((n) => n.customerId === customerId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },

  async markNotificationRead(
    notificationId: string,
    customerId: string
  ): Promise<boolean> {
    const mongo = await connectMongo();
    if (mongo) {
      const res = await NotificationModel.findOneAndUpdate(
        { _id: notificationId, customerId },
        { $set: { read: true } }
      );
      return Boolean(res);
    }

    const store = readDevStore();
    const found = store.notifications.find(
      (n) => n.id === notificationId && n.customerId === customerId
    );
    if (!found) return false;
    found.read = true;
    writeDevStore(store);
    return true;
  },

  async listAllApplicationsForAdmin(): Promise<
    (LoanApplication & {
      customerSummary?: { fullName?: string; email?: string; maskedMobile: string };
    })[]
  > {
    const mongo = await connectMongo();
    if (mongo) {
      const [docs, customers] = await Promise.all([
        LoanApplicationModel.find({}).sort({ updatedAt: -1 }).limit(200).lean(),
        CustomerModel.find({}).lean(),
      ]);
      const custMap = new Map(
        customers.map((c) => [String(c._id), toCustomerProfile(c)])
      );
      return docs.map((d) => {
        const clean = sanitizeApplicationForClient({
          ...(d as unknown as LoanApplication),
          id: String(d._id),
          createdAt: new Date(d.createdAt).toISOString(),
          updatedAt: new Date(d.updatedAt).toISOString(),
          submittedAt: d.submittedAt
            ? new Date(d.submittedAt).toISOString()
            : undefined,
        });
        const cust = custMap.get(clean.customerId);
        return {
          ...clean,
          customerSummary: cust
            ? {
                fullName: cust.fullName,
                email: cust.email,
                maskedMobile: cust.maskedMobile,
              }
            : undefined,
        };
      });
    }

    const store = readDevStore();
    const custMap = new Map(
      store.customers.map((c) => [c.id, toCustomerProfile(c)])
    );
    return [...store.applications]
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .map((a) => {
        const clean = sanitizeApplicationForClient(a);
        const cust = custMap.get(clean.customerId);
        return {
          ...clean,
          customerSummary: cust
            ? {
                fullName: cust.fullName,
                email: cust.email,
                maskedMobile: cust.maskedMobile,
              }
            : undefined,
        };
      });
  },

  async getDocumentBlobForAdmin(
    applicationId: string,
    docId: string
  ): Promise<StoredDocumentBlob | null> {
    const mongo = await connectMongo();
    if (mongo) {
      const doc = await DocumentBlobModel.findOne({
        docId,
        applicationId,
      }).lean();
      if (!doc) return null;
      return {
        docId: doc.docId,
        applicationId: doc.applicationId,
        customerId: doc.customerId,
        category: doc.category,
        fileName: doc.fileName,
        mimeType: doc.mimeType,
        sizeBytes: doc.sizeBytes,
        dataBase64: doc.dataBase64,
        cloudinaryPublicId: doc.cloudinaryPublicId,
        cloudinaryResourceType: doc.cloudinaryResourceType,
        createdAt: new Date(doc.createdAt).toISOString(),
      };
    }

    const store = readDevStore();
    return (
      store.documentBlobs.find(
        (b) => b.docId === docId && b.applicationId === applicationId
      ) ?? null
    );
  },

  async reviewDocumentForAdmin(
    applicationId: string,
    docId: string,
    decision: "PASS" | "FAIL",
    reason?: string
  ): Promise<{ application: LoanApplication; document: DocumentItem } | null> {
    const nextStatus = decision === "PASS" ? "VERIFIED" : "REUPLOAD_REQUIRED";
    const mongo = await connectMongo();
    if (mongo) {
      const doc = await LoanApplicationModel.findById(applicationId);
      if (!doc) return null;
      const docs = (doc.documents as unknown as DocumentItem[]) ?? [];
      const target = docs.find((d) => d.id === docId);
      if (!target) return null;
      target.status = nextStatus;
      target.reuploadReason =
        decision === "FAIL"
          ? reason?.trim() || "Document failed verification. Please re-upload a clear copy."
          : undefined;
      doc.documents = docs as unknown as Record<string, unknown>[];
      doc.markModified("documents");
      await doc.save();
      return {
        application: sanitizeApplicationForClient({
          ...(doc.toObject() as unknown as LoanApplication),
          id: String(doc._id),
          createdAt: doc.createdAt.toISOString(),
          updatedAt: doc.updatedAt.toISOString(),
          submittedAt: doc.submittedAt?.toISOString(),
        }),
        document: target,
      };
    }

    const store = readDevStore();
    const app = store.applications.find((a) => a.id === applicationId);
    if (!app) return null;
    const target = app.documents.find((d) => d.id === docId);
    if (!target) return null;
    target.status = nextStatus;
    target.reuploadReason =
      decision === "FAIL"
        ? reason?.trim() || "Document failed verification. Please re-upload a clear copy."
        : undefined;
    app.updatedAt = new Date().toISOString();
    writeDevStore(store);
    return {
      application: sanitizeApplicationForClient(app),
      document: target,
    };
  },

  async updateApplicationStatusForAdmin(
    applicationId: string,
    status: ApplicationStatus,
    customerMessage?: string
  ): Promise<LoanApplication | null> {
    const meta = STATUS_MODEL[status];
    if (!meta) return null;
    const nowIso = new Date().toISOString();
    const entry: StatusHistoryEntry = {
      status,
      label: meta.label,
      message: customerMessage?.trim() || meta.message,
      timestamp: nowIso,
    };

    const mongo = await connectMongo();
    if (mongo) {
      const doc = await LoanApplicationModel.findById(applicationId);
      if (!doc) return null;
      doc.status = status;
      doc.pendingCustomerAction =
        status === "DOCUMENTS_REQUIRED"
          ? customerMessage?.trim() || meta.message
          : undefined;
      doc.statusHistory = [
        ...(doc.statusHistory ?? []),
        entry as unknown as Record<string, unknown>,
      ];
      doc.markModified("statusHistory");
      await doc.save();
      return sanitizeApplicationForClient({
        ...(doc.toObject() as unknown as LoanApplication),
        id: String(doc._id),
        createdAt: doc.createdAt.toISOString(),
        updatedAt: doc.updatedAt.toISOString(),
        submittedAt: doc.submittedAt?.toISOString(),
      });
    }

    const store = readDevStore();
    const app = store.applications.find((a) => a.id === applicationId);
    if (!app) return null;
    app.status = status;
    app.pendingCustomerAction =
      status === "DOCUMENTS_REQUIRED"
        ? customerMessage?.trim() || meta.message
        : undefined;
    app.statusHistory = [...app.statusHistory, entry];
    app.updatedAt = nowIso;
    writeDevStore(store);
    return sanitizeApplicationForClient(app);
  },

  async getApplicationByIdForAdmin(
    applicationId: string
  ): Promise<LoanApplication | null> {
    const mongo = await connectMongo();
    if (mongo) {
      const doc = await LoanApplicationModel.findById(applicationId).lean();
      if (!doc) return null;
      return sanitizeApplicationForClient({
        ...(doc as unknown as LoanApplication),
        id: String(doc._id),
        createdAt: doc.createdAt.toISOString(),
        updatedAt: doc.updatedAt.toISOString(),
        submittedAt: doc.submittedAt?.toISOString(),
      });
    }
    const store = readDevStore();
    const app = store.applications.find((a) => a.id === applicationId);
    return app ? sanitizeApplicationForClient(app) : null;
  },

  async saveAdminDocumentBlob(input: {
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
  }): Promise<void> {
    const mongo = await connectMongo();
    if (mongo) {
      await DocumentBlobModel.create({
        docId: input.docId,
        applicationId: input.applicationId,
        customerId: input.customerId,
        category: input.category,
        fileName: input.fileName,
        mimeType: input.mimeType,
        sizeBytes: input.sizeBytes,
        dataBase64: input.dataBase64,
        cloudinaryPublicId: input.cloudinaryPublicId,
        cloudinaryResourceType: input.cloudinaryResourceType,
      });
      return;
    }

    const store = readDevStore();
    store.documentBlobs.push({
      docId: input.docId,
      applicationId: input.applicationId,
      customerId: input.customerId,
      category: input.category,
      fileName: input.fileName,
      mimeType: input.mimeType,
      sizeBytes: input.sizeBytes,
      dataBase64: input.dataBase64,
      cloudinaryPublicId: input.cloudinaryPublicId,
      cloudinaryResourceType: input.cloudinaryResourceType,
      createdAt: new Date().toISOString(),
    });
    writeDevStore(store);
  },

  async saveCibilReportForAdmin(
    applicationId: string,
    cibilReport: NonNullable<LoanApplication["cibilReport"]>
  ): Promise<LoanApplication | null> {
    const mongo = await connectMongo();
    if (mongo) {
      const doc = await LoanApplicationModel.findById(applicationId);
      if (!doc) return null;
      doc.cibilReport = cibilReport as unknown as Record<string, unknown>;
      doc.markModified("cibilReport");
      await doc.save();
      return sanitizeApplicationForClient({
        ...(doc.toObject() as unknown as LoanApplication),
        id: String(doc._id),
        createdAt: doc.createdAt.toISOString(),
        updatedAt: doc.updatedAt.toISOString(),
        submittedAt: doc.submittedAt?.toISOString(),
      });
    }

    const store = readDevStore();
    const app = store.applications.find((a) => a.id === applicationId);
    if (!app) return null;
    app.cibilReport = cibilReport;
    app.updatedAt = new Date().toISOString();
    writeDevStore(store);
    return sanitizeApplicationForClient(app);
  },

  async saveRiskComplianceForAdmin(
    applicationId: string,
    riskCompliance: NonNullable<LoanApplication["riskCompliance"]>
  ): Promise<LoanApplication | null> {
    const mongo = await connectMongo();
    if (mongo) {
      const doc = await LoanApplicationModel.findById(applicationId);
      if (!doc) return null;
      doc.riskCompliance = riskCompliance as unknown as Record<string, unknown>;
      doc.markModified("riskCompliance");
      await doc.save();
      return sanitizeApplicationForClient({
        ...(doc.toObject() as unknown as LoanApplication),
        id: String(doc._id),
        createdAt: doc.createdAt.toISOString(),
        updatedAt: doc.updatedAt.toISOString(),
        submittedAt: doc.submittedAt?.toISOString(),
      });
    }

    const store = readDevStore();
    const app = store.applications.find((a) => a.id === applicationId);
    if (!app) return null;
    app.riskCompliance = riskCompliance;
    app.updatedAt = new Date().toISOString();
    writeDevStore(store);
    return sanitizeApplicationForClient(app);
  },
};
