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
import {
  renderCibilReportHtml,
  runCibilBureauCheck,
} from "../services/cibil";
import { getSignedCloudinaryUrl } from "../services/cloudinary";
import { sendError, sendOk } from "../utils/http";
import type { ApplicationStatus } from "../types/portal";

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
  const applications = await repository.listAllApplicationsForAdmin();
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

// Run CIBIL Credit Bureau Check & persist full report on the application
adminRouter.post(
  "/applications/:id/cibil/check",
  async (req: AdminRequest, res) => {
    const id = String(req.params.id);
    const app = await repository.getApplicationByIdForAdmin(id);
    if (!app) {
      sendError(res, "NOT_FOUND", "Application not found.", 404);
      return;
    }

    const report = await runCibilBureauCheck(app, req.adminEmail || "Admin");
    const updated = await repository.saveCibilReportForAdmin(id, report);
    if (!updated) {
      sendError(res, "UPDATE_FAILED", "Could not save CIBIL report.", 500);
      return;
    }

    void recordAuditEvent({
      event: "ADMIN_CIBIL_CHECKED",
      req,
      customerId: updated.customerId,
      applicationId: updated.id,
      applicationRef: updated.applicationRef,
      metadata: {
        controlNumber: report.controlNumber,
        score: report.score,
        riskBand: report.riskBand,
        mode: report.mode,
        pulledBy: req.adminEmail,
      },
    });

    sendOk(res, { application: updated, cibilReport: report });
  }
);

// Render full printable / PDF-downloadable CIBIL Credit Bureau Report
adminRouter.get(
  "/applications/:id/cibil/report",
  async (req: AdminRequest, res) => {
    const id = String(req.params.id);
    const app = await repository.getApplicationByIdForAdmin(id);
    if (!app) {
      sendError(res, "NOT_FOUND", "Application not found.", 404);
      return;
    }

    let report = app.cibilReport;
    if (!report) {
      report = await runCibilBureauCheck(app, req.adminEmail || "Admin");
      await repository.saveCibilReportForAdmin(id, report);
    }

    const html = renderCibilReportHtml(app, report);
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.setHeader("Cache-Control", "private, no-store");
    res.send(html);
  }
);
