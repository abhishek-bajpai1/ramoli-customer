import { Router } from "express";
import { repository } from "../db/repository";
import { type AuthenticatedRequest, requireAuth } from "../middleware/auth";
import { sendError, sendOk } from "../utils/http";
import { basicProfileSchema } from "../validation/schemas";

export const customerRouter = Router();

customerRouter.use(requireAuth);

customerRouter.get("/profile", async (req: AuthenticatedRequest, res) => {
  const customer = await repository.getCustomerById(req.customerId!);
  if (!customer) {
    sendError(res, "NOT_FOUND", "Customer profile not found.", 404);
    return;
  }
  sendOk(res, { profile: customer });
});

customerRouter.patch("/profile", async (req: AuthenticatedRequest, res) => {
  const parsed = basicProfileSchema.safeParse(req.body);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      fieldErrors[String(issue.path[0] ?? "fullName")] = issue.message;
    }
    sendError(
      res,
      "VALIDATION_ERROR",
      "Please fix the highlighted profile fields.",
      400,
      fieldErrors
    );
    return;
  }

  const updated = await repository.updateCustomerProfile(req.customerId!, {
    fullName: parsed.data.fullName,
    email: parsed.data.email.toLowerCase(),
  });
  if (!updated) {
    sendError(res, "NOT_FOUND", "Customer profile not found.", 404);
    return;
  }
  sendOk(res, { profile: updated });
});

customerRouter.get("/notifications", async (req: AuthenticatedRequest, res) => {
  const notifications = await repository.listNotifications(req.customerId!);
  const unreadCount = notifications.filter((n) => !n.read).length;
  sendOk(res, { notifications, unreadCount });
});

customerRouter.patch(
  "/notifications/:id",
  async (req: AuthenticatedRequest, res) => {
    const id = String(req.params.id);
    const updated = await repository.markNotificationRead(id, req.customerId!);
    if (!updated) {
      sendError(res, "NOT_FOUND", "Notification not found.", 404);
      return;
    }
    sendOk(res, { id, read: true });
  }
);
