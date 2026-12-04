import crypto from "crypto";
import { Router } from "express";
import { STATUS_MODEL } from "../config/personal-loan";
import { repository } from "../db/repository";
import {
  type AdminRequest,
  clearAdminSessionCookie,
  requireAdminAuth,
  setAdminSessionCookie,
  verifyAdminCredentials,
} from "../middleware/admin-auth";
import { recordAuditEvent } from "../services/audit";
import { buildManualCibilRecord } from "../services/cibil";
import {
  getSignedCloudinaryUrl,
  uploadPrivateDocumentToCloudinary,
} from "../services/cloudinary";
import { sendError, sendOk } from "../utils/http";
import type {
  ApplicationStatus,
  CibilReport,
  RiskComplianceChecks,
} from "../types/portal";

export const adminRouter = Router();

// Single Admin Login
adminRouter.post("/auth/login", async (req, res) => {
  const email = typeof req.body?.email === "string" ? req.body.email.trim() : "";
  const password =
    typeof req.body?.password === "string" ? req.body.password : "";

  if (!email || !password) {
    sendError(
      res,
      "VALIDATION_ERROR",
      "Enter both admin email and password.",
      400
    );
    return;
  }

  if (!verifyAdminCredentials(email, password)) {
    sendError(
      res,
      "INVALID_CREDENTIALS",
      "Invalid admin email or password.",
      401
    );
    return;
  }

  setAdminSessionCookie(res, email.toLowerCase());
  void recordAuditEvent({
    event: "ADMIN_LOGIN",
    req,
    metadata: { role: "ADMIN" },
  });
  sendOk(res, { admin: { email: email.toLowerCase(), role: "ADMIN" } });
});

adminRouter.post("/auth/logout", (_req, res) => {
  clearAdminSessionCookie(res);
  sendOk(res, { loggedOut: true });
});

adminRouter.get("/auth/me", requireAdminAuth, (req: AdminRequest, res) => {
  sendOk(res, { admin: { email: req.adminEmail, role: "ADMIN" } });
});

// Protected Admin Routes
adminRouter.use(requireAdminAuth);

// List all applications + dashboard summary counts
adminRouter.get("/applications", async (_req, res) => {
  const rawApplications = await repository.listAllApplicationsForAdmin();
  // Never expose legacy SANDBOX/simulated CIBIL reports
  const applications = rawApplications.map((a) =>
    a.cibilReport?.mode === "SANDBOX" ? { ...a, cibilReport: undefined } : a
  );
  const stats = {
    total: applications.length,
    drafts: applications.filter((a) => a.status === "DRAFT").length,
    pendingReview: applications.filter((a) =>
      ["SUBMITTED", "VERIFICATION_PENDING", "UNDER_REVIEW", "DOCUMENTS_REQUIRED"].includes(
        a.status
      )
    ).length,
    approved: applications.filter((a) =>
      ["APPROVED", "SANCTIONED", "READY_FOR_DISBURSEMENT", "DISBURSED"].includes(
        a.status
      )
    ).length,
    rejected: applications.filter((a) => a.status === "REJECTED").length,
  };
  sendOk(res, { applications, stats });
});

// Stream private customer document securely for Admin preview
adminRouter.get("/applications/:id/documents/:docId", async (req, res) => {
  const id = String(req.params.id);
  const docId = String(req.params.docId);
  const blob = await repository.getDocumentBlobForAdmin(id, docId);
  if (!blob) {
    sendError(res, "NOT_FOUND", "Document not found.", 404);
    return;
  }

  let buffer: Buffer;
  if (blob.cloudinaryPublicId && blob.cloudinaryResourceType) {
    const signedUrl = getSignedCloudinaryUrl(
      blob.cloudinaryPublicId,
      blob.cloudinaryResourceType
    );
    const upstream = await fetch(signedUrl);
    if (!upstream.ok) {
      sendError(
        res,
        "STORAGE_UNAVAILABLE",
        "Could not retrieve document from secure storage.",
        502
      );
      return;
    }
    buffer = Buffer.from(await upstream.arrayBuffer());
  } else if (blob.dataBase64) {
    buffer = Buffer.from(blob.dataBase64, "base64");
  } else {
    sendError(res, "NOT_FOUND", "Document content not available.", 404);
    return;
  }

  const safeFileName = blob.fileName.replace(/["\\\r\n/]/g, "_");
  res.setHeader("Content-Type", blob.mimeType);
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'none'; frame-ancestors 'self'; img-src 'self' data:; object-src 'self'; style-src 'unsafe-inline';"
  );
  res.setHeader("Content-Disposition", `inline; filename="${safeFileName}"`);
  res.send(buffer);
});

// Verify Document: PASS or FAIL
adminRouter.patch(
  "/applications/:id/documents/:docId",
  async (req: AdminRequest, res) => {
    const id = String(req.params.id);
    const docId = String(req.params.docId);
    const decision = String(req.body?.decision || "").toUpperCase();
    const reason =
      typeof req.body?.reason === "string" ? req.body.reason.trim() : undefined;

    if (decision !== "PASS" && decision !== "FAIL") {
      sendError(
        res,
        "VALIDATION_ERROR",
        'Decision must be either "PASS" or "FAIL".',
        400
      );
      return;
    }

    const result = await repository.reviewDocumentForAdmin(
      id,
      docId,
      decision,
      reason
    );
    if (!result) {
      sendError(res, "NOT_FOUND", "Application or document not found.", 404);
      return;
    }

    void recordAuditEvent({
      event: "ADMIN_DOC_REVIEWED",
      req,
      customerId: result.application.customerId,
      applicationId: id,
      applicationRef: result.application.applicationRef,
      metadata: {
        category: result.document.category,
        decision,
        reviewedBy: req.adminEmail,
      },
    });

    if (decision === "FAIL") {
      await repository.createNotification({
        customerId: result.application.customerId,
        applicationId: result.application.id,
        applicationRef: result.application.applicationRef,
        title: `Document Re-upload Required: ${result.document.label}`,
        message:
          result.document.reuploadReason ||
          `Please re-upload a clear copy of your ${result.document.label}.`,
        category: "ACTION_REQUIRED",
        actionUrl: `/applications/${result.application.id}`,
      });
    }

    sendOk(res, result);
  }
);

// Update overall application status
adminRouter.patch(
  "/applications/:id/status",
  async (req: AdminRequest, res) => {
    const id = String(req.params.id);
    const status = String(req.body?.status || "").toUpperCase() as ApplicationStatus;
    const customerMessage =
      typeof req.body?.customerMessage === "string"
        ? req.body.customerMessage.trim()
        : undefined;

    if (!STATUS_MODEL[status]) {
      sendError(res, "INVALID_STATUS", "Unsupported application status.", 400);
      return;
    }

    const updated = await repository.updateApplicationStatusForAdmin(
      id,
      status,
      customerMessage
    );
    if (!updated) {
      sendError(res, "NOT_FOUND", "Application not found.", 404);
      return;
    }

    void recordAuditEvent({
      event: "ADMIN_STATUS_UPDATED",
      req,
      customerId: updated.customerId,
      applicationId: updated.id,
      applicationRef: updated.applicationRef,
      metadata: { status, updatedBy: req.adminEmail },
    });

    await repository.createNotification({
      customerId: updated.customerId,
      applicationId: updated.id,
      applicationRef: updated.applicationRef,
      title: `Application Update: ${STATUS_MODEL[status].label}`,
      message: customerMessage || STATUS_MODEL[status].message,
      category:
        status === "DOCUMENTS_REQUIRED" ? "ACTION_REQUIRED" : "STATUS_UPDATE",
      actionUrl: `/applications/${updated.id}`,
    });

    sendOk(res, { application: updated });
  }
);

// Sandbox CIBIL auto-generation is disabled until live NBFC bureau API credentials are configured
adminRouter.post(
  "/applications/:id/cibil/check",
  async (_req: AdminRequest, res) => {
    sendError(
      res,
      "LIVE_CIBIL_NOT_CONFIGURED",
      "Automated CIBIL API is not connected yet. Please record the verified CIBIL score and upload the official bureau PDF below.",
      501
    );
  }
);

// Record official verified CIBIL score + upload official CIBIL Report PDF
adminRouter.post(
  "/applications/:id/cibil/manual",
  async (req: AdminRequest, res) => {
    const id = String(req.params.id);
    const app = await repository.getApplicationByIdForAdmin(id);
    if (!app) {
      sendError(res, "NOT_FOUND", "Application not found.", 404);
      return;
    }

    const score = Number(req.body?.score);
    if (!Number.isInteger(score) || score < 300 || score > 900) {
      sendError(
        res,
        "VALIDATION_ERROR",
        "Enter a valid official CIBIL score between 300 and 900.",
        400
      );
      return;
    }

    const allowedBureaus = new Set<CibilReport["bureau"]>([
      "TransUnion CIBIL",
      "Experian",
      "Equifax",
      "CRIF High Mark",
    ]);
    const bureauInput = String(req.body?.bureau || "TransUnion CIBIL").trim();
    const bureau: CibilReport["bureau"] = allowedBureaus.has(
      bureauInput as CibilReport["bureau"]
    )
      ? (bureauInput as CibilReport["bureau"])
      : "TransUnion CIBIL";

    const controlNumber =
      typeof req.body?.controlNumber === "string"
        ? req.body.controlNumber.trim().slice(0, 60)
        : undefined;
    const remarks =
      typeof req.body?.remarks === "string"
        ? req.body.remarks.trim().slice(0, 500)
        : undefined;

    let reportDocId =
      app.cibilReport?.mode === "MANUAL"
        ? app.cibilReport.reportDocId
        : undefined;
    let reportFileName =
      app.cibilReport?.mode === "MANUAL"
        ? app.cibilReport.reportFileName
        : undefined;

    const pdfBase64 =
      typeof req.body?.pdfBase64 === "string" ? req.body.pdfBase64.trim() : "";
    if (pdfBase64) {
      const rawBuffer = Buffer.from(pdfBase64, "base64");
      if (rawBuffer.length > 10 * 1024 * 1024) {
        sendError(
          res,
          "FILE_TOO_LARGE",
          "Official CIBIL PDF must be smaller than 10 MB.",
          400
        );
        return;
      }
      const isPdf = rawBuffer.subarray(0, 4).toString("ascii") === "%PDF";
      if (!isPdf) {
        sendError(
          res,
          "INVALID_FORMAT",
          "Official CIBIL report must be a valid PDF file.",
          400
        );
        return;
      }

      const safeName = String(
        req.body?.pdfFileName || `CIBIL_Report_${app.applicationRef}.pdf`
      ).replace(/[^\w.\- ()]/g, "_");
      const newDocId = `cibil_${crypto.randomBytes(8).toString("hex")}`;

      const cloudinaryAsset = await uploadPrivateDocumentToCloudinary({
        buffer: rawBuffer,
        mimeType: "application/pdf",
        applicationId: id,
        category: "CIBIL_REPORT",
        docId: newDocId,
      });

      await repository.saveAdminDocumentBlob({
        docId: newDocId,
        applicationId: id,
        customerId: app.customerId,
        category: "CIBIL_REPORT",
        fileName: safeName,
        mimeType: "application/pdf",
        sizeBytes: rawBuffer.length,
        ...(cloudinaryAsset
          ? {
              cloudinaryPublicId: cloudinaryAsset.publicId,
              cloudinaryResourceType: cloudinaryAsset.resourceType,
            }
          : { dataBase64: pdfBase64 }),
      });

      reportDocId = newDocId;
      reportFileName = safeName;
    }

    const report = buildManualCibilRecord({
      app,
      score,
      bureau,
      controlNumber,
      remarks,
      pulledBy: req.adminEmail || "Admin",
      reportDocId,
      reportFileName,
    });

    const updated = await repository.saveCibilReportForAdmin(id, report);
    if (!updated) {
      sendError(res, "UPDATE_FAILED", "Could not save CIBIL record.", 500);
      return;
    }

    void recordAuditEvent({
      event: "ADMIN_CIBIL_CHECKED",
      req,
      customerId: updated.customerId,
      applicationId: updated.id,
      applicationRef: updated.applicationRef,
      metadata: {
        bureau: report.bureau,
        score: report.score,
        riskBand: report.riskBand,
        mode: "MANUAL",
        hasPdf: Boolean(report.reportDocId),
        recordedBy: req.adminEmail,
      },
    });

    sendOk(res, { application: updated, cibilReport: report });
  }
);

// Stream uploaded official CIBIL Report PDF privately for Admin
adminRouter.get(
  "/applications/:id/cibil/pdf",
  async (req: AdminRequest, res) => {
    const id = String(req.params.id);
    const app = await repository.getApplicationByIdForAdmin(id);
    const docId = app?.cibilReport?.reportDocId;
    if (!app || !docId) {
      sendError(res, "NOT_FOUND", "Official CIBIL PDF not uploaded yet.", 404);
      return;
    }

    const blob = await repository.getDocumentBlobForAdmin(id, docId);
    if (!blob) {
      sendError(res, "NOT_FOUND", "CIBIL PDF file not found.", 404);
      return;
    }

    let buffer: Buffer;
    if (blob.cloudinaryPublicId && blob.cloudinaryResourceType) {
      const signedUrl = getSignedCloudinaryUrl(
        blob.cloudinaryPublicId,
        blob.cloudinaryResourceType
      );
      const upstream = await fetch(signedUrl);
      if (!upstream.ok) {
        sendError(
          res,
          "STORAGE_UNAVAILABLE",
          "Could not retrieve CIBIL PDF from secure storage.",
          502
        );
        return;
      }
      buffer = Buffer.from(await upstream.arrayBuffer());
    } else if (blob.dataBase64) {
      buffer = Buffer.from(blob.dataBase64, "base64");
    } else {
      sendError(res, "NOT_FOUND", "CIBIL PDF content unavailable.", 404);
      return;
    }

    const safeFileName = blob.fileName.replace(/["\\\r\n/]/g, "_");
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'none'; frame-ancestors 'self'; object-src 'self';"
    );
    res.setHeader("Content-Disposition", `inline; filename="${safeFileName}"`);
    res.send(buffer);
  }
);

// Save Admin Risk & Compliance checklist (AML, Non-PEP, Sanctions, KYC, Income/Bank, Fraud)
adminRouter.patch(
  "/applications/:id/compliance",
  async (req: AdminRequest, res) => {
    const id = String(req.params.id);
    const app = await repository.getApplicationByIdForAdmin(id);
    if (!app) {
      sendError(res, "NOT_FOUND", "Application not found.", 404);
      return;
    }

    const body = req.body ?? {};
    const riskRaw = String(body.riskCategory || "LOW").toUpperCase();
    const riskCategory: RiskComplianceChecks["riskCategory"] =
      riskRaw === "HIGH" || riskRaw === "MEDIUM" ? riskRaw : "LOW";

    const riskCompliance: RiskComplianceChecks = {
      amlScreeningCleared: Boolean(body.amlScreeningCleared),
      notPoliticallyExposed: Boolean(body.notPoliticallyExposed),
      sanctionsWatchlistCleared: Boolean(body.sanctionsWatchlistCleared),
      kycIdentityMatched: Boolean(body.kycIdentityMatched),
      incomeBankVerified: Boolean(body.incomeBankVerified),
      fraudDedupeCleared: Boolean(body.fraudDedupeCleared),
      riskCategory,
      remarks:
        typeof body.remarks === "string"
          ? body.remarks.trim().slice(0, 500) || undefined
          : undefined,
      reviewedBy: req.adminEmail || "Admin",
      reviewedAt: new Date().toISOString(),
    };

    const updated = await repository.saveRiskComplianceForAdmin(
      id,
      riskCompliance
    );
    if (!updated) {
      sendError(
        res,
        "UPDATE_FAILED",
        "Could not save Risk & Compliance checks.",
        500
      );
      return;
    }

    const passedCount = [
      riskCompliance.amlScreeningCleared,
      riskCompliance.notPoliticallyExposed,
      riskCompliance.sanctionsWatchlistCleared,
      riskCompliance.kycIdentityMatched,
      riskCompliance.incomeBankVerified,
      riskCompliance.fraudDedupeCleared,
    ].filter(Boolean).length;

    void recordAuditEvent({
      event: "ADMIN_COMPLIANCE_UPDATED",
      req,
      customerId: updated.customerId,
      applicationId: updated.id,
      applicationRef: updated.applicationRef,
      metadata: {
        passedCount,
        totalChecks: 6,
        allCleared: passedCount === 6,
        riskCategory,
        reviewedBy: req.adminEmail,
      },
    });

    sendOk(res, { application: updated, riskCompliance });
  }
);
