import dotenv from "dotenv";
import path from "path";
dotenv.config({ path: path.resolve(__dirname, "../../.env") });

import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import { PERSONAL_LOAN_CONFIG } from "./config/personal-loan";
import { connectMongo, isMongoConfigured } from "./db/mongodb";
import {
  createRateLimiter,
  verifyOriginOnMutations,
} from "./middleware/security";
import { adminRouter } from "./routes/admin";
import { applicationsRouter } from "./routes/applications";
import { authRouter } from "./routes/auth";
import { customerRouter } from "./routes/customer";
import { sendError, sendOk } from "./utils/http";

export const app = express();

const allowedOrigins = [
  process.env.FRONTEND_ORIGIN || "http://localhost:3001",
  process.env.ADMIN_ORIGIN || "http://localhost:3002",
  "http://localhost:3000",
  "http://localhost:3001",
  "http://localhost:3002",
].filter(Boolean);

app.set("trust proxy", 1);
app.use(helmet());
app.use(verifyOriginOnMutations(allowedOrigins));
app.use(
  cors({
    origin: (origin, callback) => {
      if (
        !origin ||
        allowedOrigins.includes(origin) ||
        origin.endsWith(".vercel.app")
      ) {
        callback(null, true);
      } else {
        callback(null, false);
      }
    },
    credentials: true,
  })
);
app.use(cookieParser());
app.use(express.json({ limit: "15mb" }));

const authLimiter = createRateLimiter({
  windowMs: 5 * 60 * 1000,
  maxRequests: 30,
  message: "Too many authentication requests. Please wait a few minutes.",
});

const apiLimiter = createRateLimiter({
  windowMs: 5 * 60 * 1000,
  maxRequests: 150,
  message: "Too many requests. Please slow down and try again shortly.",
});

app.get("/health", async (_req, res) => {
  const mongo = await connectMongo();
  sendOk(res, {
    service: "ramoli-customer-portal-backend",
    status: "healthy",
    database: mongo
      ? "mongodb"
      : isMongoConfigured()
        ? "mongodb-fallback"
        : "local-dev-store",
    timestamp: new Date().toISOString(),
  });
});

app.get("/api/v1/config/personal-loan", (_req, res) => {
  sendOk(res, PERSONAL_LOAN_CONFIG);
});

app.use("/api/v1/auth", authLimiter, authRouter);
app.use("/api/v1/customer", apiLimiter, customerRouter);
app.use("/api/v1/applications", apiLimiter, applicationsRouter);
app.use("/api/v1/admin", apiLimiter, adminRouter);

app.use((_req, res) => {
  sendError(
    res,
    "ROUTE_NOT_FOUND",
    "The requested endpoint does not exist.",
    404
  );
});

app.use(
  (
    err: Error,
    _req: express.Request,
    res: express.Response,
    _next: express.NextFunction
  ) => {
    console.error("[Ramoli Backend] Unhandled error:", err.message);
    sendError(
      res,
      "INTERNAL_ERROR",
      "An unexpected error occurred. Please try again.",
      500
    );
  }
);

export default app;
