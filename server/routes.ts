import type { Express, Request, Response, NextFunction } from "express";
import { createServer, type Server } from "http";
import session from "express-session";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import multer from "multer";
import path from "path";
import fs from "fs";
import archiver from "archiver";
import { objectStorageClient } from "./replit_integrations/object_storage";
import { storage } from "./storage";
import { seedDatabase, ensureYearlyTaskInstances } from "./seed";
import { emailService } from "./services/email";
import { loginSchema, signupSchema, inviteStaffSchema, assignTrainingSchema, assignTrackSchema, assignByRoleSchema, assignTrackByRoleSchema, changePasswordSchema, resetPasswordSchema, forgotPasswordSchema, resetPasswordWithTokenSchema, acceptInviteSchema, verifyOtpSchema, forceChangePasswordSchema, createCustomModuleSchema, updateCustomModuleSchema, createQuizQuestionSchema, updateQuizQuestionSchema, createTrackLabelSchema, createJobFunctionSchema, bulkUploadStaffSchema, closeOrgSchema, suspendTenantSchema, deletionRequestSchema, BUILT_IN_JOB_FUNCTIONS } from "@shared/schema";
import { z } from "zod";
import connectPgSimple from "connect-pg-simple";
import { pool } from "./db";
import { MINIMUM_REQUIRED_POLICIES, RISK_SCORE_WEIGHTS, type MissingPolicyResult } from "@shared/policy-requirements";

function generateOtpCode(): string {
  return crypto.randomInt(100000, 999999).toString();
}

function hashOtp(code: string): string {
  return crypto.createHash("sha256").update(code).digest("hex");
}

function verifyOtp(code: string, hashedCode: string): boolean {
  const inputHash = hashOtp(code);
  return crypto.timingSafeEqual(Buffer.from(inputHash), Buffer.from(hashedCode));
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
});

function getPrivateObjectDir(): string {
  return process.env.PRIVATE_OBJECT_DIR || "";
}

function parseObjectPath(p: string): { bucketName: string; objectName: string } {
  if (!p.startsWith("/")) p = `/${p}`;
  const parts = p.split("/");
  return { bucketName: parts[1], objectName: parts.slice(2).join("/") };
}

async function uploadToObjectStorage(buffer: Buffer, originalName: string, mimeType: string): Promise<string> {
  const privateDir = getPrivateObjectDir();
  const uniqueId = crypto.randomUUID();
  const safeName = originalName.replace(/[^a-zA-Z0-9._-]/g, '_');
  const objectPath = `${privateDir}/evidence/${uniqueId}-${safeName}`;
  const { bucketName, objectName } = parseObjectPath(objectPath);
  const bucket = objectStorageClient.bucket(bucketName);
  const file = bucket.file(objectName);
  await file.save(buffer, { contentType: mimeType });
  return objectPath;
}

async function downloadFromObjectStorage(objectPath: string): Promise<{ buffer: Buffer; contentType: string }> {
  const { bucketName, objectName } = parseObjectPath(objectPath);
  const bucket = objectStorageClient.bucket(bucketName);
  const file = bucket.file(objectName);
  const [contents] = await file.download();
  const [metadata] = await file.getMetadata();
  return { buffer: contents, contentType: (metadata.contentType as string) || "application/octet-stream" };
}

async function deleteFromObjectStorage(objectPath: string): Promise<void> {
  try {
    const { bucketName, objectName } = parseObjectPath(objectPath);
    const bucket = objectStorageClient.bucket(bucketName);
    const file = bucket.file(objectName);
    await file.delete();
  } catch (err: any) {
    if (err.code !== 404) throw err;
  }
}

async function existsInObjectStorage(objectPath: string): Promise<boolean> {
  try {
    const { bucketName, objectName } = parseObjectPath(objectPath);
    const bucket = objectStorageClient.bucket(bucketName);
    const file = bucket.file(objectName);
    const [exists] = await file.exists();
    return exists;
  } catch {
    return false;
  }
}

const PgSession = connectPgSimple(session);

declare module "express-session" {
  interface SessionData {
    userId: string;
    orgId: string;
    sessionVersion: number;
    isPlatformAdmin: boolean;
  }
}

function requireAuth(req: Request, res: Response, next: NextFunction) {
  if (!req.session.userId) {
    return res.status(401).json({ message: "Unauthorized" });
  }
  next();
}

async function checkOrgStatus(req: Request, res: Response, next: NextFunction) {
  if (!req.session.userId) return res.status(401).json({ message: "Unauthorized" });
  if (req.session.isPlatformAdmin) return next();
  if (!req.session.orgId) return res.status(401).json({ message: "Unauthorized" });

  const org = await storage.getOrganization(req.session.orgId);
  if (!org) return res.status(401).json({ message: "Organization not found" });

  if (org.sessionVersion !== req.session.sessionVersion) {
    req.session.destroy(() => {});
    return res.status(401).json({ message: "Session expired. Please log in again." });
  }

  if (org.status === "SUSPENDED") {
    return res.status(403).json({ message: "This organization is suspended. Contact support." });
  }
  if (org.status === "CLOSED") {
    return res.status(403).json({ message: "This organization has been closed." });
  }
  next();
}

function requireRole(...roles: string[]) {
  return async (req: Request, res: Response, next: NextFunction) => {
    if (!req.session.userId) return res.status(401).json({ message: "Unauthorized" });
    const user = await storage.getUser(req.session.userId);
    if (!user || !roles.includes(user.role!)) {
      return res.status(403).json({ message: "Forbidden" });
    }
    next();
  };
}

function requirePlatformAdmin(req: Request, res: Response, next: NextFunction) {
  if (!req.session.userId || !req.session.isPlatformAdmin) {
    return res.status(403).json({ message: "Platform admin access required" });
  }
  next();
}

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {
  const isProduction = process.env.NODE_ENV === "production";

  app.use(
    session({
      store: new PgSession({
        pool: pool as any,
        tableName: "session",
        createTableIfMissing: true,
      }),
      secret: process.env.SESSION_SECRET!,
      resave: false,
      saveUninitialized: false,
      cookie: {
        maxAge: 7 * 24 * 60 * 60 * 1000,
        httpOnly: true,
        secure: isProduction,
        sameSite: "lax",
      },
    })
  );

  seedDatabase().catch((err) => {
    console.error("Seed database error (non-blocking):", err);
  });

  // Auth routes
  app.get("/api/auth/me", async (req, res) => {
    if (!req.session.userId) return res.status(401).json({ message: "Not authenticated" });
    const user = await storage.getUser(req.session.userId);
    if (!user) return res.status(401).json({ message: "User not found" });
    const org = await storage.getOrganization(user.orgId);

    const isPlatform = user.platformRole === "PLATFORM_ADMIN";
    if (!isPlatform && org) {
      if (org.status !== "ACTIVE") {
        if (org.sessionVersion !== req.session.sessionVersion) {
          req.session.destroy(() => {});
          return res.status(401).json({ message: "Session expired" });
        }
        if (org.status === "SUSPENDED") {
          return res.status(403).json({ message: "This organization is suspended. Contact support." });
        }
        if (org.status === "CLOSED") {
          return res.status(403).json({ message: "This organization has been closed." });
        }
      }
    }

    const { passwordHash, ...safeUser } = user;
    res.json({ ...safeUser, orgName: org?.name, orgStatus: org?.status, require2FA: org?.require2FA ?? false });
  });

  app.post("/api/auth/login", async (req, res) => {
    try {
      const { email, password } = loginSchema.parse(req.body);
      const user = await storage.getUserByEmail(email);
      if (!user || !user.isActive) {
        return res.status(401).json({ message: "Invalid credentials" });
      }
      const valid = await bcrypt.compare(password, user.passwordHash);
      if (!valid) {
        return res.status(401).json({ message: "Invalid credentials" });
      }

      if (!user.emailVerified) {
        return res.status(403).json({ message: "Please verify your email before logging in. Check your inbox for a verification link.", emailNotVerified: true, email: user.email });
      }

      const org = await storage.getOrganization(user.orgId);
      const isPlatform = user.platformRole === "PLATFORM_ADMIN";

      if (!isPlatform && org) {
        if (org.status === "SUSPENDED") {
          return res.status(403).json({ message: "This organization is suspended. Contact support." });
        }
        if (org.status === "CLOSED") {
          return res.status(403).json({ message: "This organization has been closed." });
        }
      }

      if (user.mustChangePassword) {
        return res.json({ mustChangePassword: true, userId: user.id });
      }

      if (user.twoFactorEnabled || (org && org.require2FA)) {
        const expiresAt = new Date(Date.now() + 10 * 60 * 1000);
        const otpCode = generateOtpCode();
        const pendingLogin = await storage.createPendingLogin({
          orgId: user.orgId,
          userId: user.id,
          expiresAt,
          attempts: 0,
          otpSendCount: 1,
          otpCode: hashOtp(otpCode),
        });
        await emailService.sendOtpEmail(user.email, user.name, otpCode);
        return res.json({ requires2FA: true, pendingLoginId: pendingLogin.id });
      }

      req.session.userId = user.id;
      req.session.orgId = user.orgId;
      req.session.sessionVersion = org?.sessionVersion ?? 1;
      req.session.isPlatformAdmin = isPlatform;

      await new Promise<void>((resolve, reject) => {
        req.session.save((err) => (err ? reject(err) : resolve()));
      });

      await storage.createAuditEvent({
        orgId: user.orgId,
        actorUserId: user.id,
        type: "USER_LOGIN",
        metadata: { email: user.email },
      });

      const { passwordHash, ...safeUser } = user;
      res.json({ ...safeUser, orgName: org?.name });
    } catch (err: any) {
      res.status(400).json({ message: err.message || "Invalid request" });
    }
  });

  app.post("/api/auth/signup", async (req, res) => {
    try {
      const { orgName, name, email, password } = signupSchema.parse(req.body);
      const existing = await storage.getUserByEmail(email);
      if (existing) {
        return res.status(400).json({ message: "Email already in use" });
      }
      const passwordHash = await bcrypt.hash(password, 10);
      const org = await storage.createOrganization({ name: orgName });
      const user = await storage.createUser({
        orgId: org.id,
        email,
        name,
        role: "OWNER",
        passwordHash,
        isActive: true,
        emailVerified: false,
        hireDate: new Date(),
      });

      await storage.createAuditEvent({
        orgId: org.id,
        actorUserId: user.id,
        type: "ORGANIZATION_CREATED",
        metadata: { orgName },
      });

      const rawToken = crypto.randomBytes(32).toString("hex");
      const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
      await storage.createVerificationToken({
        userId: user.id,
        tokenHash,
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      });
      await emailService.sendVerificationEmail(email, name, rawToken);

      res.json({ requiresVerification: true, email });
    } catch (err: any) {
      res.status(400).json({ message: err.message || "Invalid request" });
    }
  });

  app.post("/api/auth/logout", (req, res) => {
    req.session.destroy(() => {
      res.json({ ok: true });
    });
  });

  app.post("/api/auth/verify-otp", async (req, res) => {
    try {
      const { pendingLoginId, code } = verifyOtpSchema.parse(req.body);
      const pendingLogin = await storage.getPendingLogin(pendingLoginId);
      if (!pendingLogin || pendingLogin.expiresAt < new Date()) {
        return res.status(400).json({ message: "Verification expired. Please log in again." });
      }
      if (pendingLogin.attempts >= 5) {
        await storage.deletePendingLogin(pendingLoginId);
        return res.status(400).json({ message: "Too many attempts. Please log in again." });
      }
      await storage.updatePendingLogin(pendingLoginId, { attempts: pendingLogin.attempts + 1 });

      const user = await storage.getUser(pendingLogin.userId);
      if (!user) return res.status(400).json({ message: "User not found" });

      if (!pendingLogin.otpCode || !verifyOtp(code, pendingLogin.otpCode)) {
        return res.status(400).json({ message: "Invalid code" });
      }

      await storage.deletePendingLogin(pendingLoginId);

      const org = await storage.getOrganization(user.orgId);
      req.session.userId = user.id;
      req.session.orgId = user.orgId;
      req.session.sessionVersion = org?.sessionVersion ?? 1;
      req.session.isPlatformAdmin = user.platformRole === "PLATFORM_ADMIN";

      await new Promise<void>((resolve, reject) => {
        req.session.save((err) => (err ? reject(err) : resolve()));
      });

      await storage.createAuditEvent({
        orgId: user.orgId,
        actorUserId: user.id,
        type: "USER_LOGIN",
        metadata: { email: user.email, method: "2FA" },
      });

      const { passwordHash, ...safeUser } = user;
      res.json({ ...safeUser, orgName: org?.name });
    } catch (err: any) {
      res.status(400).json({ message: err.message || "Invalid request" });
    }
  });

  app.post("/api/auth/resend-otp", async (req, res) => {
    try {
      const { pendingLoginId } = req.body;
      if (!pendingLoginId) return res.status(400).json({ message: "pendingLoginId required" });

      const pendingLogin = await storage.getPendingLogin(pendingLoginId);
      if (!pendingLogin || pendingLogin.expiresAt < new Date()) {
        return res.status(400).json({ message: "Verification expired. Please log in again." });
      }
      if (pendingLogin.otpSendCount >= 5) {
        return res.status(400).json({ message: "Maximum resend attempts reached." });
      }

      const user = await storage.getUser(pendingLogin.userId);
      if (!user) return res.status(400).json({ message: "User not found" });

      const otpCode = generateOtpCode();
      await storage.updatePendingLogin(pendingLoginId, { otpSendCount: pendingLogin.otpSendCount + 1, otpCode: hashOtp(otpCode), attempts: 0 });

      await emailService.sendOtpEmail(user.email, user.name, otpCode);
      res.json({ ok: true });
    } catch (err: any) {
      res.status(400).json({ message: err.message || "Invalid request" });
    }
  });

  app.post("/api/auth/verify-email", async (req, res) => {
    try {
      const { token } = z.object({ token: z.string() }).parse(req.body);
      const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
      const verifyToken = await storage.getVerificationTokenByHash(tokenHash);

      if (!verifyToken || verifyToken.usedAt || verifyToken.expiresAt < new Date()) {
        return res.status(400).json({ message: "Invalid or expired verification link" });
      }

      await storage.updateUser(verifyToken.userId, { emailVerified: true } as any);
      await storage.markVerificationTokenUsed(verifyToken.id);
      await storage.deleteVerificationTokensByUser(verifyToken.userId);

      const user = await storage.getUser(verifyToken.userId);
      if (user) {
        const org = await storage.getOrganization(user.orgId);
        const isPlatform = user.platformRole === "PLATFORM_ADMIN";
        if (!isPlatform && org) {
          if (org.status === "SUSPENDED") {
            return res.status(403).json({ message: "This organization is suspended. Contact support." });
          }
          if (org.status === "CLOSED") {
            return res.status(403).json({ message: "This organization has been closed." });
          }
        }
        req.session.userId = user.id;
        req.session.orgId = user.orgId;
        req.session.sessionVersion = org?.sessionVersion ?? 1;
        req.session.isPlatformAdmin = isPlatform;
        await new Promise<void>((resolve, reject) => {
          req.session.save((err) => (err ? reject(err) : resolve()));
        });
        const { passwordHash, ...safeUser } = user;
        return res.json({ ...safeUser, emailVerified: true, orgName: org?.name });
      }

      res.json({ ok: true });
    } catch (err: any) {
      res.status(400).json({ message: err.message || "Invalid request" });
    }
  });

  app.post("/api/auth/resend-verification", async (req, res) => {
    try {
      const { email } = z.object({ email: z.string().email() }).parse(req.body);
      const user = await storage.getUserByEmail(email);

      if (user && !user.emailVerified) {
        await storage.deleteVerificationTokensByUser(user.id);
        const rawToken = crypto.randomBytes(32).toString("hex");
        const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
        await storage.createVerificationToken({
          userId: user.id,
          tokenHash,
          expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
        });
        await emailService.sendVerificationEmail(user.email, user.name, rawToken);
      }

      res.json({ ok: true, message: "If the email exists, a new verification link has been sent" });
    } catch (err: any) {
      res.status(400).json({ message: err.message || "Invalid request" });
    }
  });

  app.post("/api/auth/forgot-password", async (req, res) => {
    try {
      const { email } = forgotPasswordSchema.parse(req.body);
      const user = await storage.getUserByEmail(email);

      if (user) {
        const token = crypto.randomBytes(32).toString("hex");
        const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
        const expiresAt = new Date(Date.now() + 60 * 60 * 1000);

        await storage.createPasswordResetToken({
          orgId: user.orgId,
          userId: user.id,
          tokenHash,
          expiresAt,
        });

        await emailService.sendPasswordResetEmail(user.email, user.name, token, expiresAt);
      }

      res.json({ ok: true, message: "If an account exists, a reset email has been sent" });
    } catch (err: any) {
      res.status(400).json({ message: err.message || "Invalid request" });
    }
  });

  app.post("/api/auth/reset-password", async (req, res) => {
    try {
      const { token, newPassword } = resetPasswordWithTokenSchema.parse(req.body);
      const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
      const resetToken = await storage.getPasswordResetTokenByHash(tokenHash);

      if (!resetToken || resetToken.usedAt || resetToken.expiresAt < new Date()) {
        return res.status(400).json({ message: "Invalid or expired reset link" });
      }

      const passwordHash = await bcrypt.hash(newPassword, 10);
      await storage.updateUser(resetToken.userId, { passwordHash, mustChangePassword: false } as any);
      await storage.markPasswordResetTokenUsed(resetToken.id);

      res.json({ ok: true });
    } catch (err: any) {
      res.status(400).json({ message: err.message || "Invalid request" });
    }
  });

  app.post("/api/auth/accept-invite", async (req, res) => {
    try {
      const { token, password } = acceptInviteSchema.parse(req.body);
      const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
      const inviteToken = await storage.getInviteTokenByHash(tokenHash);

      if (!inviteToken || inviteToken.usedAt || inviteToken.expiresAt < new Date()) {
        return res.status(400).json({ message: "Invalid or expired invitation link" });
      }

      const user = await storage.getUser(inviteToken.userId);
      if (!user) return res.status(400).json({ message: "User not found" });

      const passwordHash = await bcrypt.hash(password, 10);
      await storage.updateUser(user.id, { passwordHash, mustChangePassword: false, inviteStatus: "ACTIVE" } as any);
      await storage.markInviteTokenUsed(inviteToken.id);

      const org = await storage.getOrganization(user.orgId);
      req.session.userId = user.id;
      req.session.orgId = user.orgId;
      req.session.sessionVersion = org?.sessionVersion ?? 1;
      req.session.isPlatformAdmin = false;

      await new Promise<void>((resolve, reject) => {
        req.session.save((err) => (err ? reject(err) : resolve()));
      });

      await storage.createAuditEvent({
        orgId: user.orgId,
        actorUserId: user.id,
        type: "INVITE_ACCEPTED",
        metadata: { email: user.email },
      });

      const { passwordHash: _, ...safeUser } = await storage.getUser(user.id) as any;
      res.json({ ...safeUser, orgName: org?.name });
    } catch (err: any) {
      res.status(400).json({ message: err.message || "Invalid request" });
    }
  });

  app.post("/api/auth/force-change-password", async (req, res) => {
    try {
      const { newPassword } = forceChangePasswordSchema.parse(req.body);
      const { userId } = req.body;
      if (!userId) return res.status(400).json({ message: "userId required" });

      const user = await storage.getUser(userId);
      if (!user) return res.status(400).json({ message: "User not found" });
      if (!user.mustChangePassword) {
        return res.status(400).json({ message: "Password change not required" });
      }

      const passwordHash = await bcrypt.hash(newPassword, 10);
      await storage.updateUser(user.id, { passwordHash, mustChangePassword: false } as any);

      const org = await storage.getOrganization(user.orgId);
      req.session.userId = user.id;
      req.session.orgId = user.orgId;
      req.session.sessionVersion = org?.sessionVersion ?? 1;
      req.session.isPlatformAdmin = user.platformRole === "PLATFORM_ADMIN";

      await new Promise<void>((resolve, reject) => {
        req.session.save((err) => (err ? reject(err) : resolve()));
      });

      await storage.createAuditEvent({
        orgId: user.orgId,
        actorUserId: user.id,
        type: "PASSWORD_CHANGED",
        metadata: { forced: true },
      });

      const { passwordHash: _, ...safeUser } = await storage.getUser(user.id) as any;
      res.json({ ...safeUser, orgName: org?.name });
    } catch (err: any) {
      res.status(400).json({ message: err.message || "Invalid request" });
    }
  });

  app.patch("/api/auth/2fa", requireAuth, async (req, res) => {
    try {
      const { enabled } = req.body;
      if (typeof enabled !== "boolean") {
        return res.status(400).json({ message: "enabled must be a boolean" });
      }

      await storage.updateUser(req.session.userId!, { twoFactorEnabled: enabled } as any);

      await storage.createAuditEvent({
        orgId: req.session.orgId!,
        actorUserId: req.session.userId!,
        type: enabled ? "2FA_ENABLED" : "2FA_DISABLED",
        metadata: {},
      });

      res.json({ ok: true, twoFactorEnabled: enabled });
    } catch (err: any) {
      res.status(400).json({ message: err.message });
    }
  });

  app.post("/api/auth/change-password", requireAuth, async (req, res) => {
    try {
      const data = changePasswordSchema.parse(req.body);
      const user = await storage.getUser(req.session.userId!);
      if (!user) return res.status(401).json({ message: "Not authenticated" });

      const valid = await bcrypt.compare(data.currentPassword, user.passwordHash);
      if (!valid) return res.status(400).json({ message: "Current password is incorrect" });

      const passwordHash = await bcrypt.hash(data.newPassword, 10);
      await storage.updateUser(user.id, { passwordHash } as any);

      await storage.createAuditEvent({
        orgId: req.session.orgId!,
        actorUserId: req.session.userId!,
        type: "PASSWORD_CHANGED",
        metadata: { name: user.name },
      });

      res.json({ ok: true });
    } catch (err: any) {
      res.status(400).json({ message: err.message });
    }
  });

  app.use("/api", (req, res, next) => {
    const path = req.path;
    if (path.startsWith("/auth/") || path.startsWith("/admin/")) return next();
    checkOrgStatus(req, res, next);
  });

  // Organization routes
  app.get("/api/org", requireAuth, async (req, res) => {
    const org = await storage.getOrganization(req.session.orgId!);
    const staff = await storage.getUsersByOrg(req.session.orgId!);
    res.json({ org, staff: staff.map(({ passwordHash, ...s }) => s) });
  });

  app.patch("/api/org", requireRole("OWNER", "OFFICE_ADMIN"), async (req, res) => {
    try {
      const { name, address, calendarYearStartMonth, complianceOfficerUserId } = req.body;
      const updated = await storage.updateOrganization(req.session.orgId!, {
        name,
        address,
        calendarYearStartMonth,
        complianceOfficerUserId: complianceOfficerUserId === "none" ? null : complianceOfficerUserId,
      });

      await storage.createAuditEvent({
        orgId: req.session.orgId!,
        actorUserId: req.session.userId!,
        type: "ORG_UPDATED",
        metadata: { name },
      });

      res.json(updated);
    } catch (err: any) {
      res.status(400).json({ message: err.message });
    }
  });

  app.patch("/api/org/security", requireRole("OWNER", "OFFICE_ADMIN"), async (req, res) => {
    try {
      const securitySchema = z.object({
        require2FA: z.boolean().optional(),
        inviteExpiryDays: z.number().min(1).max(90).optional(),
        phone: z.string().optional(),
        email: z.string().optional(),
      });
      const data = securitySchema.parse(req.body);

      const updateData: Record<string, any> = {};
      if (data.require2FA !== undefined) updateData.require2FA = data.require2FA;
      if (data.inviteExpiryDays !== undefined) updateData.inviteExpiryDays = data.inviteExpiryDays;
      if (data.phone !== undefined) updateData.phone = data.phone;
      if (data.email !== undefined) updateData.email = data.email;

      const updated = await storage.updateOrganization(req.session.orgId!, updateData);

      await storage.createAuditEvent({
        orgId: req.session.orgId!,
        actorUserId: req.session.userId!,
        type: "ORG_SECURITY_UPDATED",
        metadata: data,
      });

      res.json(updated);
    } catch (err: any) {
      res.status(400).json({ message: err.message });
    }
  });

  // Staff routes
  app.get("/api/staff", requireAuth, async (req, res) => {
    const staff = await storage.getUsersByOrg(req.session.orgId!);
    res.json(staff.map(({ passwordHash, ...s }) => s));
  });

  app.get("/api/staff/:id/detail", requireRole("OWNER", "OFFICE_ADMIN", "COMPLIANCE_OFFICER"), async (req, res) => {
    const user = await storage.getUser(req.params.id);
    if (!user || user.orgId !== req.session.orgId) {
      return res.status(404).json({ message: "Staff member not found" });
    }
    const { passwordHash, ...safeUser } = user;
    const certs = await storage.getCertificatesByUser(req.params.id);
    const modules = await storage.getAllModules();
    const moduleMap = Object.fromEntries(modules.map(m => [m.id, m]));
    const assignments = await storage.getAssignmentsByUser(req.params.id);

    const org = await storage.getOrganization(user.orgId);
    const enrichedCerts = certs.map(c => ({
      ...c,
      moduleName: moduleMap[c.moduleTemplateId]?.title || "Unknown Module",
      moduleTrack: moduleMap[c.moduleTemplateId]?.track || "HIPAA",
      userName: user.name,
      orgName: org?.name || "",
    }));

    const enrichedAssignments = assignments.map(a => ({
      id: a.id,
      moduleId: a.moduleTemplateId,
      moduleTitle: moduleMap[a.moduleTemplateId]?.title || "Unknown Module",
      moduleTrack: moduleMap[a.moduleTemplateId]?.moduleTrack || moduleMap[a.moduleTemplateId]?.track || "HIPAA",
      status: a.status,
      dueDate: a.dueDate ? a.dueDate.toISOString() : null,
    }));

    res.json({
      user: safeUser,
      certificates: enrichedCerts,
      assignments: enrichedAssignments,
      assignmentCount: assignments.length,
      completedCount: assignments.filter(a => a.status === "COMPLETED").length,
    });
  });

  app.post("/api/staff", requireRole("OWNER", "OFFICE_ADMIN"), async (req, res) => {
    try {
      const data = inviteStaffSchema.parse(req.body);
      const existing = await storage.getUserByEmail(data.email);
      if (existing) {
        return res.status(400).json({ message: "Email already in use" });
      }

      const org = await storage.getOrganization(req.session.orgId!);
      let user;

      if (data.provisioningMode === "TEMP_PASSWORD") {
        const tempPassword = crypto.randomBytes(4).toString("hex");
        const passwordHash = await bcrypt.hash(tempPassword, 10);
        user = await storage.createUser({
          orgId: req.session.orgId!,
          email: data.email,
          name: data.name,
          role: data.role,
          jobFunction: data.jobFunction,
          passwordHash,
          isActive: true,
          hireDate: data.hireDate ? new Date(data.hireDate) : new Date(),
          mustChangePassword: true,
          inviteStatus: "ACTIVE",
          invitedAt: new Date(),
          invitedByUserId: req.session.userId!,
        });
        await emailService.sendTempPasswordEmail(data.email, data.name, org?.name || "", tempPassword);
      } else {
        const randomHash = await bcrypt.hash(crypto.randomBytes(32).toString("hex"), 10);
        user = await storage.createUser({
          orgId: req.session.orgId!,
          email: data.email,
          name: data.name,
          role: data.role,
          jobFunction: data.jobFunction,
          passwordHash: randomHash,
          isActive: true,
          hireDate: data.hireDate ? new Date(data.hireDate) : new Date(),
          mustChangePassword: false,
          inviteStatus: "PENDING",
          invitedAt: new Date(),
          invitedByUserId: req.session.userId!,
        });

        const token = crypto.randomBytes(32).toString("hex");
        const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
        const expiryDays = org?.inviteExpiryDays ?? 7;
        const expiresAt = new Date(Date.now() + expiryDays * 24 * 60 * 60 * 1000);

        await storage.createInviteToken({
          orgId: req.session.orgId!,
          userId: user.id,
          tokenHash,
          expiresAt,
        });

        await emailService.sendInviteEmail(data.email, data.name, org?.name || "", token, expiresAt);
      }

      await storage.createAuditEvent({
        orgId: req.session.orgId!,
        actorUserId: req.session.userId!,
        type: "STAFF_INVITED",
        metadata: { name: data.name, email: data.email, role: data.role, provisioningMode: data.provisioningMode },
      });

      const assignAtHireModules = await storage.getAssignAtHireModules(req.session.orgId!);
      const dueDate = new Date();
      dueDate.setMonth(dueDate.getMonth() + 1);
      for (const mod of assignAtHireModules) {
        await storage.createAssignment({
          orgId: req.session.orgId!,
          userId: user.id,
          moduleTemplateId: mod.id,
          dueDate,
          status: "NOT_STARTED",
        });
      }

      const assignOnHireDocs = await storage.getAssignOnHireComplianceDocs(req.session.orgId!);
      for (const doc of assignOnHireDocs) {
        const latestVersion = await storage.getLatestPublishedVersion(doc.id);
        if (latestVersion) {
          try {
            await storage.createDocAckAssignment({
              orgId: req.session.orgId!,
              documentVersionId: latestVersion.id,
              assignedToUserId: user.id,
              assignedByUserId: req.session.userId!,
              status: "ASSIGNED",
              dueAt: null,
            });
          } catch (e) {
            console.error("Failed to auto-assign doc on hire:", e);
          }
        }
      }

      const { passwordHash: _, ...safeUser } = user;
      res.json(safeUser);
    } catch (err: any) {
      res.status(400).json({ message: err.message });
    }
  });

  app.patch("/api/staff/:id/deactivate", requireRole("OWNER", "OFFICE_ADMIN"), async (req, res) => {
    const user = await storage.getUser(req.params.id);
    if (!user || user.orgId !== req.session.orgId) {
      return res.status(404).json({ message: "User not found" });
    }
    const updated = await storage.updateUser(req.params.id, {
      isActive: false,
      terminationDate: new Date(),
    });

    await storage.createAuditEvent({
      orgId: req.session.orgId!,
      actorUserId: req.session.userId!,
      type: "STAFF_DEACTIVATED",
      metadata: { name: user.name, email: user.email },
    });

    const { passwordHash, ...safeUser } = updated;
    res.json(safeUser);
  });

  app.post("/api/staff/:id/reset-password", requireRole("OWNER", "OFFICE_ADMIN"), async (req, res) => {
    try {
      const data = resetPasswordSchema.parse(req.body);
      const user = await storage.getUser(req.params.id);
      if (!user || user.orgId !== req.session.orgId) {
        return res.status(404).json({ message: "User not found" });
      }

      const passwordHash = await bcrypt.hash(data.newPassword, 10);
      await storage.updateUser(req.params.id, { passwordHash } as any);

      await storage.createAuditEvent({
        orgId: req.session.orgId!,
        actorUserId: req.session.userId!,
        type: "PASSWORD_RESET",
        metadata: { name: user.name, email: user.email },
      });

      res.json({ ok: true });
    } catch (err: any) {
      res.status(400).json({ message: err.message });
    }
  });

  app.patch("/api/staff/:id/reactivate", requireRole("OWNER", "OFFICE_ADMIN"), async (req, res) => {
    const user = await storage.getUser(req.params.id);
    if (!user || user.orgId !== req.session.orgId) {
      return res.status(404).json({ message: "User not found" });
    }
    const updated = await storage.updateUser(req.params.id, {
      isActive: true,
      terminationDate: null,
    });

    await storage.createAuditEvent({
      orgId: req.session.orgId!,
      actorUserId: req.session.userId!,
      type: "STAFF_REACTIVATED",
      metadata: { name: user.name, email: user.email },
    });

    const { passwordHash, ...safeUser } = updated;
    res.json(safeUser);
  });

  app.patch("/api/staff/:id", requireRole("OWNER", "OFFICE_ADMIN"), async (req, res) => {
    try {
      const editSchema = z.object({
        name: z.string().min(1).optional(),
        email: z.string().email().optional(),
        role: z.enum(["OWNER", "OFFICE_ADMIN", "COMPLIANCE_OFFICER", "STAFF"]).optional(),
        jobFunction: z.string().min(1).optional(),
        hireDate: z.string().optional(),
      });
      const parsed = editSchema.parse(req.body);

      const user = await storage.getUser(req.params.id);
      if (!user || user.orgId !== req.session.orgId) {
        return res.status(404).json({ message: "User not found" });
      }

      const actor = await storage.getUser(req.session.userId!);
      if (parsed.role === "OWNER" && actor?.role !== "OWNER") {
        return res.status(403).json({ message: "Only owners can assign the Owner role" });
      }

      if (parsed.email && parsed.email !== user.email) {
        const existing = await storage.getUserByEmail(parsed.email);
        if (existing) {
          return res.status(400).json({ message: "Email already in use" });
        }
      }

      const updateData: Record<string, any> = {};
      if (parsed.name !== undefined) updateData.name = parsed.name;
      if (parsed.email !== undefined) updateData.email = parsed.email;
      if (parsed.role !== undefined) updateData.role = parsed.role;
      if (parsed.jobFunction !== undefined) updateData.jobFunction = parsed.jobFunction;
      if (parsed.hireDate !== undefined) updateData.hireDate = new Date(parsed.hireDate);

      const updated = await storage.updateUser(req.params.id, updateData);

      await storage.createAuditEvent({
        orgId: req.session.orgId!,
        actorUserId: req.session.userId!,
        type: "STAFF_UPDATED",
        metadata: { name: updated.name, email: updated.email },
      });

      const { passwordHash, ...safeUser } = updated;
      res.json(safeUser);
    } catch (err: any) {
      res.status(400).json({ message: err.message });
    }
  });

  // Custom job functions routes
  app.get("/api/job-functions", requireAuth, async (req, res) => {
    const custom = await storage.getCustomJobFunctionsByOrg(req.session.orgId!);
    const builtIn = BUILT_IN_JOB_FUNCTIONS.map(name => ({ id: name, name, isBuiltIn: true }));
    const customMapped = custom.map(c => ({ id: c.id, name: c.name, isBuiltIn: false }));
    res.json([...builtIn, ...customMapped]);
  });

  app.post("/api/job-functions", requireRole("OWNER", "OFFICE_ADMIN"), async (req, res) => {
    try {
      const data = createJobFunctionSchema.parse(req.body);
      const existing = await storage.getCustomJobFunctionByName(req.session.orgId!, data.name);
      if (existing || BUILT_IN_JOB_FUNCTIONS.includes(data.name as any)) {
        return res.status(400).json({ message: "Job function already exists" });
      }
      const created = await storage.createCustomJobFunction({
        orgId: req.session.orgId!,
        name: data.name,
      });
      await storage.createAuditEvent({
        orgId: req.session.orgId!,
        actorUserId: req.session.userId!,
        type: "JOB_FUNCTION_CREATED",
        metadata: { name: data.name },
      });
      res.json(created);
    } catch (err: any) {
      res.status(400).json({ message: err.message });
    }
  });

  app.delete("/api/job-functions/:id", requireRole("OWNER", "OFFICE_ADMIN"), async (req, res) => {
    try {
      await storage.deleteCustomJobFunction(req.params.id);
      await storage.createAuditEvent({
        orgId: req.session.orgId!,
        actorUserId: req.session.userId!,
        type: "JOB_FUNCTION_DELETED",
        metadata: { jobFunctionId: req.params.id },
      });
      res.json({ success: true });
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  // Bulk upload staff via CSV
  app.post("/api/staff/bulk-upload", requireRole("OWNER", "OFFICE_ADMIN"), async (req, res) => {
    try {
      const bulkSchema = z.object({
        rows: z.array(bulkUploadStaffSchema),
        provisioningMode: z.enum(["INVITE_LINK", "TEMP_PASSWORD"]).default("INVITE_LINK"),
      });
      const { rows, provisioningMode } = bulkSchema.parse(req.body);
      if (rows.length === 0) {
        return res.status(400).json({ message: "No data provided" });
      }
      if (rows.length > 200) {
        return res.status(400).json({ message: "Maximum 200 users per upload" });
      }

      const org = await storage.getOrganization(req.session.orgId!);
      const results: { created: string[]; skipped: string[]; errors: string[] } = {
        created: [],
        skipped: [],
        errors: [],
      };

      const allJobFunctions = [
        ...BUILT_IN_JOB_FUNCTIONS,
        ...(await storage.getCustomJobFunctionsByOrg(req.session.orgId!)).map(j => j.name),
      ];

      const assignAtHireModules = await storage.getAssignAtHireModules(req.session.orgId!);
      const dueDate = new Date();
      dueDate.setMonth(dueDate.getMonth() + 1);

      for (const row of rows) {
        try {
          const existing = await storage.getUserByEmail(row.email);
          if (existing) {
            results.skipped.push(`${row.email} (already exists)`);
            continue;
          }

          const jobFunction = row.jobFunction?.trim() || "Assistant";

          if (!allJobFunctions.includes(jobFunction)) {
            const existingCustom = await storage.getCustomJobFunctionByName(req.session.orgId!, jobFunction);
            if (!existingCustom) {
              await storage.createCustomJobFunction({
                orgId: req.session.orgId!,
                name: jobFunction,
              });
              allJobFunctions.push(jobFunction);
            }
          }

          let user;
          if (provisioningMode === "TEMP_PASSWORD") {
            const tempPassword = crypto.randomBytes(4).toString("hex");
            const passwordHash = await bcrypt.hash(tempPassword, 10);
            user = await storage.createUser({
              orgId: req.session.orgId!,
              email: row.email,
              name: row.name,
              role: "STAFF",
              jobFunction,
              passwordHash,
              isActive: true,
              hireDate: row.hireDate ? new Date(row.hireDate) : new Date(),
              mustChangePassword: true,
              inviteStatus: "ACTIVE",
              invitedAt: new Date(),
              invitedByUserId: req.session.userId!,
            });
            await emailService.sendTempPasswordEmail(row.email, row.name, org?.name || "", tempPassword);
          } else {
            const randomHash = await bcrypt.hash(crypto.randomBytes(32).toString("hex"), 10);
            user = await storage.createUser({
              orgId: req.session.orgId!,
              email: row.email,
              name: row.name,
              role: "STAFF",
              jobFunction,
              passwordHash: randomHash,
              isActive: true,
              hireDate: row.hireDate ? new Date(row.hireDate) : new Date(),
              mustChangePassword: false,
              inviteStatus: "PENDING",
              invitedAt: new Date(),
              invitedByUserId: req.session.userId!,
            });

            const token = crypto.randomBytes(32).toString("hex");
            const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
            const expiryDays = org?.inviteExpiryDays ?? 7;
            const expiresAt = new Date(Date.now() + expiryDays * 24 * 60 * 60 * 1000);

            await storage.createInviteToken({
              orgId: req.session.orgId!,
              userId: user.id,
              tokenHash,
              expiresAt,
            });

            await emailService.sendInviteEmail(row.email, row.name, org?.name || "", token, expiresAt);
          }

          for (const mod of assignAtHireModules) {
            await storage.createAssignment({
              orgId: req.session.orgId!,
              userId: user.id,
              moduleTemplateId: mod.id,
              dueDate,
              status: "NOT_STARTED",
            });
          }

          const assignOnHireDocs = await storage.getAssignOnHireComplianceDocs(req.session.orgId!);
          for (const doc of assignOnHireDocs) {
            const latestVersion = await storage.getLatestPublishedVersion(doc.id);
            if (latestVersion) {
              try {
                await storage.createDocAckAssignment({
                  orgId: req.session.orgId!,
                  documentVersionId: latestVersion.id,
                  assignedToUserId: user.id,
                  assignedByUserId: req.session.userId!,
                  status: "ASSIGNED",
                  dueAt: null,
                });
              } catch (e) {
                console.error("Failed to auto-assign doc on hire (bulk):", e);
              }
            }
          }

          results.created.push(row.email);
        } catch (err: any) {
          results.errors.push(`${row.email}: ${err.message}`);
        }
      }

      await storage.createAuditEvent({
        orgId: req.session.orgId!,
        actorUserId: req.session.userId!,
        type: "STAFF_BULK_UPLOADED",
        metadata: { created: results.created.length, skipped: results.skipped.length, errors: results.errors.length, provisioningMode },
      });

      res.json(results);
    } catch (err: any) {
      res.status(400).json({ message: err.message });
    }
  });

  // Module routes - returns published modules visible to the org
  app.get("/api/modules", requireAuth, async (req, res) => {
    const modules = await storage.getPublishedModulesForOrg(req.session.orgId!);
    res.json(modules);
  });

  app.get("/api/modules/:id", requireAuth, async (req, res) => {
    const mod = await storage.getModule(req.params.id);
    if (!mod) return res.status(404).json({ message: "Module not found" });

    if (mod.source === "CUSTOM") {
      if (mod.orgId !== req.session.orgId) {
        return res.status(403).json({ message: "Access denied" });
      }
      if (mod.status !== "PUBLISHED") {
        const user = await storage.getUser(req.session.userId!);
        const isAdmin = user && (user.role === "OWNER" || user.role === "OFFICE_ADMIN" || user.role === "COMPLIANCE_OFFICER");
        if (!isAdmin) {
          return res.status(404).json({ message: "Module not found" });
        }
      }
    }

    const questions = await storage.getQuestionsByModule(req.params.id);
    const assignment = await storage.getAssignmentByUserAndModule(req.session.userId!, req.params.id);
    let attempts: any[] = [];
    let certificate = null;

    if (assignment) {
      attempts = await storage.getAttemptsByAssignment(assignment.id);
      certificate = await storage.getCertificateByAssignment(assignment.id);
    }

    const shuffledQuestions = [...questions].sort(() => Math.random() - 0.5);

    res.json({
      module: mod,
      questions: shuffledQuestions.map(({ correctIndex, explanation, ...q }) => q),
      assignment,
      attempts,
      certificate,
    });
  });

  // Custom Module Builder routes
  app.get("/api/builder/modules", requireRole("OWNER", "OFFICE_ADMIN", "COMPLIANCE_OFFICER"), async (req, res) => {
    const modules = await storage.getModulesByOrg(req.session.orgId!);
    res.json(modules);
  });

  app.get("/api/builder/modules/:id", requireRole("OWNER", "OFFICE_ADMIN", "COMPLIANCE_OFFICER"), async (req, res) => {
    const mod = await storage.getModule(req.params.id);
    if (!mod || mod.orgId !== req.session.orgId) {
      return res.status(404).json({ message: "Module not found" });
    }
    const questions = await storage.getQuestionsByModule(req.params.id);
    res.json({ module: mod, questions });
  });

  app.post("/api/builder/modules", requireRole("OWNER", "OFFICE_ADMIN", "COMPLIANCE_OFFICER"), async (req, res) => {
    try {
      const data = createCustomModuleSchema.parse(req.body);
      const reservedTracks = ["HIPAA", "OSHA"];
      if (reservedTracks.includes(data.moduleTrack.toUpperCase())) {
        return res.status(400).json({ message: "HIPAA and OSHA tracks are reserved for library modules and cannot be used for custom modules." });
      }
      const mod = await storage.createModule({
        orgId: req.session.orgId!,
        source: "CUSTOM",
        track: "HIPAA",
        moduleTrack: data.moduleTrack,
        title: data.title,
        version: "1.0",
        estMinutes: data.estMinutes,
        contentMarkdown: data.contentMarkdown || "",
        videoUrl: data.videoUrl || null,
        status: "DRAFT",
        createdByUserId: req.session.userId!,
      });

      await storage.createAuditEvent({
        orgId: req.session.orgId!,
        actorUserId: req.session.userId!,
        type: "CUSTOM_MODULE_CREATED",
        metadata: { title: mod.title, moduleId: mod.id },
      });

      res.json(mod);
    } catch (err: any) {
      res.status(400).json({ message: err.message });
    }
  });

  // Clone a library module into an org-specific editable copy
  app.post("/api/builder/modules/:id/clone", requireRole("OWNER", "OFFICE_ADMIN", "COMPLIANCE_OFFICER"), async (req, res) => {
    try {
      const mod = await storage.getModule(req.params.id);
      if (!mod) {
        return res.status(404).json({ message: "Module not found" });
      }
      // Only allow cloning library modules (no orgId) or modules owned by the same org
      if (mod.orgId && mod.orgId !== req.session.orgId) {
        return res.status(403).json({ message: "Access denied" });
      }

      const cloned = await storage.createModule({
        orgId: req.session.orgId!,
        source: "CUSTOM",
        track: mod.track,
        moduleTrack: mod.moduleTrack || mod.track,
        title: mod.title,
        version: "1.0",
        estMinutes: mod.estMinutes,
        contentMarkdown: mod.contentMarkdown,
        videoUrl: mod.videoUrl,
        status: "DRAFT",
        createdByUserId: req.session.userId!,
      });

      const questions = await storage.getQuestionsByModule(req.params.id);
      for (const q of questions) {
        await storage.createQuizQuestion({
          moduleTemplateId: cloned.id,
          prompt: q.prompt,
          options: q.options,
          correctIndex: q.correctIndex,
          explanation: q.explanation,
        });
      }

      await storage.createAuditEvent({
        orgId: req.session.orgId!,
        actorUserId: req.session.userId!,
        type: "MODULE_CLONED",
        metadata: { originalTitle: mod.title, originalId: mod.id, clonedId: cloned.id },
      });

      res.json(cloned);
    } catch (err: any) {
      res.status(400).json({ message: err.message });
    }
  });

  app.get("/api/builder/tracks", requireRole("OWNER", "OFFICE_ADMIN", "COMPLIANCE_OFFICER"), async (req, res) => {
    const tracks = await storage.getTrackLabelsByOrg(req.session.orgId!);
    res.json(tracks);
  });

  app.post("/api/builder/tracks", requireRole("OWNER", "OFFICE_ADMIN", "COMPLIANCE_OFFICER"), async (req, res) => {
    try {
      const data = createTrackLabelSchema.parse(req.body);
      const existing = await storage.getTrackLabelsByOrg(req.session.orgId!);
      const nameUpper = data.name.trim().toUpperCase();
      if (["HIPAA", "OSHA", "CUSTOM"].includes(nameUpper) || existing.some(t => t.name.toUpperCase() === nameUpper)) {
        return res.status(400).json({ message: "A track with that name already exists" });
      }
      const track = await storage.createTrackLabel({ orgId: req.session.orgId!, name: data.name.trim() });
      await storage.createAuditEvent({
        orgId: req.session.orgId!,
        actorUserId: req.session.userId!,
        type: "TRACK_CREATED",
        metadata: { trackName: track.name, trackId: track.id },
      });
      res.json(track);
    } catch (err: any) {
      res.status(400).json({ message: err.message });
    }
  });

  app.delete("/api/builder/tracks/:id", requireRole("OWNER", "OFFICE_ADMIN", "COMPLIANCE_OFFICER"), async (req, res) => {
    try {
      const tracks = await storage.getTrackLabelsByOrg(req.session.orgId!);
      const track = tracks.find(t => t.id === req.params.id);
      if (!track) {
        return res.status(404).json({ message: "Track not found" });
      }
      const deletedModuleCount = await storage.deleteModulesByTrack(req.session.orgId!, track.name);
      await storage.deleteTrackLabel(req.params.id);
      await storage.createAuditEvent({
        orgId: req.session.orgId!,
        actorUserId: req.session.userId!,
        type: "TRACK_DELETED",
        metadata: { trackName: track.name, trackId: track.id, deletedModuleCount },
      });
      res.json({ ok: true, deletedModuleCount });
    } catch (err: any) {
      res.status(400).json({ message: err.message });
    }
  });

  app.patch("/api/builder/tracks/:id", requireRole("OWNER", "OFFICE_ADMIN", "COMPLIANCE_OFFICER"), async (req, res) => {
    try {
      const tracks = await storage.getTrackLabelsByOrg(req.session.orgId!);
      const track = tracks.find(t => t.id === req.params.id);
      if (!track) {
        return res.status(404).json({ message: "Track not found" });
      }
      const { name } = req.body;
      if (!name || typeof name !== "string" || !name.trim()) {
        return res.status(400).json({ message: "Track name is required" });
      }
      const trimmedName = name.trim();
      const reservedNames = ["HIPAA", "OSHA", "CUSTOM"];
      if (reservedNames.includes(trimmedName.toUpperCase())) {
        return res.status(400).json({ message: "Cannot use reserved track names" });
      }
      const duplicate = tracks.find(t => t.id !== req.params.id && t.name.toLowerCase() === trimmedName.toLowerCase());
      if (duplicate) {
        return res.status(400).json({ message: "A track with this name already exists" });
      }
      const oldName = track.name;
      const updated = await storage.updateTrackLabel(req.params.id, trimmedName);
      const orgModules = await storage.getModulesByOrg(req.session.orgId!);
      const modulesInTrack = orgModules.filter(m => m.moduleTrack === oldName && m.source === "CUSTOM");
      for (const mod of modulesInTrack) {
        await storage.updateModule(mod.id, { moduleTrack: trimmedName });
      }
      await storage.createAuditEvent({
        orgId: req.session.orgId!,
        actorUserId: req.session.userId!,
        type: "TRACK_RENAMED",
        metadata: { oldName, newName: trimmedName, trackId: track.id },
      });
      res.json(updated);
    } catch (err: any) {
      res.status(400).json({ message: err.message });
    }
  });

  app.patch("/api/builder/modules/:id", requireRole("OWNER", "OFFICE_ADMIN", "COMPLIANCE_OFFICER"), async (req, res) => {
    try {
      const mod = await storage.getModule(req.params.id);
      if (!mod || mod.orgId !== req.session.orgId) {
        return res.status(404).json({ message: "Module not found" });
      }
      if (mod.source === "LIBRARY" && !req.session.platformRole) {
        return res.status(403).json({ message: "Library modules cannot be edited" });
      }
      if (mod.status === "PUBLISHED") {
        return res.status(400).json({ message: "Cannot edit a published module. Create a new version first." });
      }

      const data = updateCustomModuleSchema.parse(req.body);
      const reservedTracks = ["HIPAA", "OSHA"];
      if (data.moduleTrack !== undefined && reservedTracks.includes(data.moduleTrack.toUpperCase())) {
        return res.status(400).json({ message: "HIPAA and OSHA tracks are reserved for library modules." });
      }
      const updateData: Record<string, any> = {};
      if (data.title !== undefined) updateData.title = data.title;
      if (data.moduleTrack !== undefined) {
        updateData.moduleTrack = data.moduleTrack;
        updateData.track = "HIPAA";
      }
      if (data.estMinutes !== undefined) updateData.estMinutes = data.estMinutes;
      if (data.contentMarkdown !== undefined) updateData.contentMarkdown = data.contentMarkdown;
      if (data.videoUrl !== undefined) updateData.videoUrl = data.videoUrl;

      const updated = await storage.updateModule(req.params.id, updateData);
      res.json(updated);
    } catch (err: any) {
      res.status(400).json({ message: err.message });
    }
  });

  app.patch("/api/modules/:id/assign-at-hire", requireRole("OWNER", "OFFICE_ADMIN", "COMPLIANCE_OFFICER"), async (req, res) => {
    const mod = await storage.getModule(req.params.id);
    if (!mod) {
      return res.status(404).json({ message: "Module not found" });
    }
    if (mod.orgId && mod.orgId !== req.session.orgId) {
      return res.status(404).json({ message: "Module not found" });
    }
    const { assignAtHire } = req.body;
    if (typeof assignAtHire !== "boolean") {
      return res.status(400).json({ message: "assignAtHire must be a boolean" });
    }
    const updated = await storage.updateModule(mod.id, { assignAtHire });
    res.json(updated);
  });

  app.post("/api/builder/modules/:id/publish", requireRole("OWNER", "OFFICE_ADMIN", "COMPLIANCE_OFFICER"), async (req, res) => {
    try {
      const mod = await storage.getModule(req.params.id);
      if (!mod || mod.orgId !== req.session.orgId) {
        return res.status(404).json({ message: "Module not found" });
      }
      if (mod.source === "LIBRARY" && !req.session.platformRole) {
        return res.status(403).json({ message: "Library modules cannot be modified" });
      }
      if (mod.status === "PUBLISHED") {
        return res.status(400).json({ message: "Module is already published" });
      }

      const questions = await storage.getQuestionsByModule(req.params.id);
      if (questions.length < 5) {
        return res.status(400).json({ message: "Module must have at least 5 quiz questions before publishing" });
      }

      if (!mod.contentMarkdown || mod.contentMarkdown.trim().length < 10) {
        return res.status(400).json({ message: "Module must have content before publishing" });
      }

      const updated = await storage.updateModule(req.params.id, {
        status: "PUBLISHED",
        publishedAt: new Date(),
      } as any);

      await storage.createAuditEvent({
        orgId: req.session.orgId!,
        actorUserId: req.session.userId!,
        type: "CUSTOM_MODULE_PUBLISHED",
        metadata: { title: mod.title, moduleId: mod.id, version: mod.version },
      });

      res.json(updated);
    } catch (err: any) {
      res.status(400).json({ message: err.message });
    }
  });

  app.delete("/api/builder/modules/:id", requireRole("OWNER", "OFFICE_ADMIN", "COMPLIANCE_OFFICER"), async (req, res) => {
    try {
      const mod = await storage.getModule(req.params.id);
      if (!mod || mod.orgId !== req.session.orgId) {
        return res.status(404).json({ message: "Module not found" });
      }
      if (mod.source !== "CUSTOM") {
        return res.status(400).json({ message: "Can only delete custom modules" });
      }
      if (mod.status !== "DRAFT") {
        return res.status(400).json({ message: "Can only delete draft modules. Archive published modules instead." });
      }

      await storage.deleteModule(mod.id);

      await storage.createAuditEvent({
        orgId: req.session.orgId!,
        actorUserId: req.session.userId!,
        type: "CUSTOM_MODULE_DELETED",
        metadata: { title: mod.title, moduleId: mod.id },
      });

      res.json({ success: true });
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.post("/api/builder/modules/:id/unpublish", requireRole("OWNER", "OFFICE_ADMIN", "COMPLIANCE_OFFICER"), async (req, res) => {
    try {
      const mod = await storage.getModule(req.params.id);
      if (!mod || mod.orgId !== req.session.orgId) {
        return res.status(404).json({ message: "Module not found" });
      }
      if (mod.source === "LIBRARY" && !req.session.platformRole) {
        return res.status(403).json({ message: "Library modules cannot be modified" });
      }
      if (mod.status !== "PUBLISHED") {
        return res.status(400).json({ message: "Module is not published" });
      }

      const updated = await storage.updateModule(req.params.id, { status: "ARCHIVED" } as any);

      await storage.createAuditEvent({
        orgId: req.session.orgId!,
        actorUserId: req.session.userId!,
        type: "CUSTOM_MODULE_ARCHIVED",
        metadata: { title: mod.title, moduleId: mod.id },
      });

      res.json(updated);
    } catch (err: any) {
      res.status(400).json({ message: err.message });
    }
  });

  app.post("/api/builder/modules/:id/new-version", requireRole("OWNER", "OFFICE_ADMIN", "COMPLIANCE_OFFICER"), async (req, res) => {
    try {
      const mod = await storage.getModule(req.params.id);
      if (!mod || mod.orgId !== req.session.orgId) {
        return res.status(404).json({ message: "Module not found" });
      }
      if (mod.source === "LIBRARY" && !req.session.platformRole) {
        return res.status(403).json({ message: "Library modules cannot be modified" });
      }
      if (mod.status !== "PUBLISHED" && mod.status !== "ARCHIVED") {
        return res.status(400).json({ message: "Can only create new version from published or archived modules" });
      }

      const currentVersion = parseFloat(mod.version) || 1.0;
      const newVersion = (currentVersion + 1.0).toFixed(1);

      const newMod = await storage.createModule({
        orgId: mod.orgId!,
        source: "CUSTOM",
        track: mod.track,
        moduleTrack: mod.moduleTrack,
        title: mod.title,
        version: newVersion,
        estMinutes: mod.estMinutes,
        contentMarkdown: mod.contentMarkdown,
        videoUrl: mod.videoUrl,
        status: "DRAFT",
        createdByUserId: req.session.userId!,
      });

      const questions = await storage.getQuestionsByModule(req.params.id);
      for (const q of questions) {
        await storage.createQuizQuestion({
          moduleTemplateId: newMod.id,
          prompt: q.prompt,
          options: q.options,
          correctIndex: q.correctIndex,
          explanation: q.explanation,
        });
      }

      await storage.createAuditEvent({
        orgId: req.session.orgId!,
        actorUserId: req.session.userId!,
        type: "CUSTOM_MODULE_NEW_VERSION",
        metadata: { title: mod.title, oldVersion: mod.version, newVersion, newModuleId: newMod.id },
      });

      res.json(newMod);
    } catch (err: any) {
      res.status(400).json({ message: err.message });
    }
  });

  // Quiz question CRUD for builder
  app.post("/api/builder/modules/:id/questions", requireRole("OWNER", "OFFICE_ADMIN", "COMPLIANCE_OFFICER"), async (req, res) => {
    try {
      const mod = await storage.getModule(req.params.id);
      if (!mod || mod.orgId !== req.session.orgId) {
        return res.status(404).json({ message: "Module not found" });
      }
      if (mod.source === "LIBRARY" && !req.session.platformRole) {
        return res.status(403).json({ message: "Library modules cannot be modified" });
      }
      if (mod.status === "PUBLISHED") {
        return res.status(400).json({ message: "Cannot add questions to a published module" });
      }

      const data = createQuizQuestionSchema.parse(req.body);
      const question = await storage.createQuizQuestion({
        moduleTemplateId: req.params.id,
        prompt: data.prompt,
        options: data.options,
        correctIndex: data.correctIndex,
        explanation: data.explanation,
      });
      res.json(question);
    } catch (err: any) {
      res.status(400).json({ message: err.message });
    }
  });

  app.patch("/api/builder/questions/:id", requireRole("OWNER", "OFFICE_ADMIN", "COMPLIANCE_OFFICER"), async (req, res) => {
    try {
      const question = await storage.getQuestion(req.params.id);
      if (!question) {
        return res.status(404).json({ message: "Question not found" });
      }

      const mod = await storage.getModule(question.moduleTemplateId);
      if (!mod || mod.orgId !== req.session.orgId) {
        return res.status(403).json({ message: "Access denied" });
      }
      if (mod.status === "PUBLISHED") {
        return res.status(400).json({ message: "Cannot edit questions on a published module" });
      }

      const data = updateQuizQuestionSchema.parse(req.body);
      const updated = await storage.updateQuizQuestion(req.params.id, data);
      res.json(updated);
    } catch (err: any) {
      res.status(400).json({ message: err.message });
    }
  });

  app.delete("/api/builder/questions/:questionId", requireRole("OWNER", "OFFICE_ADMIN", "COMPLIANCE_OFFICER"), async (req, res) => {
    try {
      const { moduleId } = req.query;
      if (!moduleId || typeof moduleId !== "string") {
        return res.status(400).json({ message: "moduleId query parameter required" });
      }

      const mod = await storage.getModule(moduleId);
      if (!mod || mod.orgId !== req.session.orgId) {
        return res.status(403).json({ message: "Access denied" });
      }
      if (mod.source === "LIBRARY" && !req.session.platformRole) {
        return res.status(403).json({ message: "Library modules cannot be modified" });
      }
      if (mod.status === "PUBLISHED") {
        return res.status(400).json({ message: "Cannot delete questions from a published module" });
      }

      const questions = await storage.getQuestionsByModule(moduleId);
      const question = questions.find(q => q.id === req.params.questionId);
      if (!question) {
        return res.status(404).json({ message: "Question not found" });
      }

      await storage.deleteQuizQuestion(req.params.questionId);
      res.json({ ok: true });
    } catch (err: any) {
      res.status(400).json({ message: err.message });
    }
  });

  // Training tracker - per-user completion data for admins
  app.get("/api/training/tracker", requireRole("OWNER", "OFFICE_ADMIN", "COMPLIANCE_OFFICER"), async (req, res) => {
    const orgId = req.session.orgId!;
    const staff = await storage.getUsersByOrg(orgId);
    const activeStaff = staff.filter((s) => s.isActive);
    const assignments = await storage.getAssignmentsByOrg(orgId);
    const modules = await storage.getPublishedModulesForOrg(orgId);
    const certs = await storage.getCertificatesByOrg(orgId);

    const currentYear = new Date().getFullYear();
    const currentYearStart = new Date(currentYear, 0, 1);
    const hipaaModules = modules.filter(m => m.track === "HIPAA");
    const oshaModules = modules.filter(m => m.track === "OSHA");

    const certsByUserModule = new Set<string>();
    for (const c of certs) {
      if (c.issuedAt >= currentYearStart) {
        certsByUserModule.add(`${c.userId}::${c.moduleTemplateId}`);
      }
    }
    const assignmentsByUserModule = new Set<string>();
    for (const a of assignments) {
      if (a.status !== "COMPLETED") {
        assignmentsByUserModule.add(`${a.userId}::${a.moduleTemplateId}`);
      }
    }

    const trainingGaps: { userId: string; userName: string; moduleId: string; moduleTitle: string; track: string }[] = [];

    const trackerData = activeStaff.map((user) => {
      const userAssignments = assignments.filter((a) => a.userId === user.id);
      const completed = userAssignments.filter((a) => a.status === "COMPLETED").length;
      const overdue = userAssignments.filter((a) => a.status === "OVERDUE").length;
      const inProgress = userAssignments.filter((a) => a.status === "IN_PROGRESS").length;
      const notStarted = userAssignments.filter((a) => a.status === "NOT_STARTED").length;
      const total = userAssignments.length;
      const completionPercent = total > 0 ? Math.round((completed / total) * 100) : 0;
      const userCerts = certs.filter((c) => c.userId === user.id);

      for (const mod of hipaaModules) {
        const key = `${user.id}::${mod.id}`;
        if (!certsByUserModule.has(key) && !assignmentsByUserModule.has(key)) {
          trainingGaps.push({ userId: user.id, userName: user.name, moduleId: mod.id, moduleTitle: mod.title, track: "HIPAA" });
        }
      }
      for (const mod of oshaModules) {
        const key = `${user.id}::${mod.id}`;
        if (!certsByUserModule.has(key) && !assignmentsByUserModule.has(key)) {
          trainingGaps.push({ userId: user.id, userName: user.name, moduleId: mod.id, moduleTitle: mod.title, track: "OSHA" });
        }
      }

      const moduleDetails = userAssignments.map((a) => {
        const mod = modules.find((m) => m.id === a.moduleTemplateId);
        return {
          assignmentId: a.id,
          moduleId: a.moduleTemplateId,
          moduleTitle: mod?.title || "Unknown",
          moduleTrack: mod?.track || "",
          source: mod?.source || "LIBRARY",
          status: a.status,
          dueDate: a.dueDate ? a.dueDate.toISOString() : null,
          hasCertificate: userCerts.some((c) => c.moduleTemplateId === a.moduleTemplateId),
        };
      });

      return {
        userId: user.id,
        userName: user.name,
        email: user.email,
        role: user.role,
        jobFunction: user.jobFunction,
        total,
        completed,
        overdue,
        inProgress,
        notStarted,
        completionPercent,
        certificateCount: userCerts.length,
        modules: moduleDetails,
      };
    });

    res.json({ tracker: trackerData, totalModules: modules.length, trainingGaps });
  });

  // Assignment routes
  app.post("/api/assignments", requireRole("OWNER", "OFFICE_ADMIN", "COMPLIANCE_OFFICER"), async (req, res) => {
    try {
      const data = assignTrainingSchema.parse(req.body);
      const created = [];

      const isSingleUser = data.userIds.length === 1;
      let skipped = 0;

      for (const userId of data.userIds) {
        const user = await storage.getUser(userId);
        if (!user || user.orgId !== req.session.orgId) continue;

        const existing = await storage.getAssignmentByUserAndModule(userId, data.moduleTemplateId);
        if (existing && existing.status === "COMPLETED") {
          if (isSingleUser) {
            return res.status(400).json({ message: "User has already completed this module" });
          }
          skipped++;
          continue;
        }
        if (existing) {
          if (isSingleUser) {
            return res.status(400).json({ message: "User already assigned module" });
          }
          await storage.updateAssignment(existing.id, {
            dueDate: data.dueDate ? new Date(data.dueDate) : undefined,
          });
          skipped++;
          continue;
        }

        const assignment = await storage.createAssignment({
          orgId: req.session.orgId!,
          userId,
          moduleTemplateId: data.moduleTemplateId,
          dueDate: data.dueDate ? new Date(data.dueDate) : null,
          status: "NOT_STARTED",
        });
        created.push(assignment);

        const assignedMod = await storage.getModule(data.moduleTemplateId);
        if (assignedMod && user) {
          const assignedDueDate = data.dueDate ? new Date(data.dueDate) : new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
          emailService.sendTrainingAssignedEmail(user.email, user.name, assignedMod.title, assignedDueDate);
        }
      }

      const mod = await storage.getModule(data.moduleTemplateId);
      await storage.createAuditEvent({
        orgId: req.session.orgId!,
        actorUserId: req.session.userId!,
        type: "ASSIGNMENT_CREATED",
        metadata: { module: mod?.title, count: data.userIds.length },
      });

      res.json(created);
    } catch (err: any) {
      res.status(400).json({ message: err.message });
    }
  });

  app.post("/api/assignments/by-role", requireRole("OWNER", "OFFICE_ADMIN", "COMPLIANCE_OFFICER"), async (req, res) => {
    try {
      const data = assignByRoleSchema.parse(req.body);
      const staff = await storage.getUsersByOrg(req.session.orgId!);
      const targetUsers = staff.filter((s) => s.isActive && s.jobFunction === data.jobFunction);

      if (targetUsers.length === 0) {
        return res.status(400).json({ message: `No active staff with job function "${data.jobFunction}"` });
      }

      const created = [];
      let skipped = 0;

      for (const user of targetUsers) {
        const existing = await storage.getAssignmentByUserAndModule(user.id, data.moduleTemplateId);
        if (existing && existing.status === "COMPLETED") { skipped++; continue; }
        if (existing) {
          await storage.updateAssignment(existing.id, {
            dueDate: data.dueDate ? new Date(data.dueDate) : undefined,
          });
          continue;
        }

        const assignment = await storage.createAssignment({
          orgId: req.session.orgId!,
          userId: user.id,
          moduleTemplateId: data.moduleTemplateId,
          dueDate: data.dueDate ? new Date(data.dueDate) : null,
          status: "NOT_STARTED",
        });
        created.push(assignment);
      }

      const mod = await storage.getModule(data.moduleTemplateId);
      await storage.createAuditEvent({
        orgId: req.session.orgId!,
        actorUserId: req.session.userId!,
        type: "ASSIGNMENT_BY_ROLE",
        metadata: { module: mod?.title, jobFunction: data.jobFunction, assigned: created.length, skipped },
      });

      res.json({ assigned: created.length, skipped, total: targetUsers.length });
    } catch (err: any) {
      res.status(400).json({ message: err.message });
    }
  });

  app.post("/api/assignments/by-track", requireRole("OWNER", "OFFICE_ADMIN", "COMPLIANCE_OFFICER"), async (req, res) => {
    try {
      const data = assignTrackSchema.parse(req.body);
      const allModules = await storage.getPublishedModulesForOrg(req.session.orgId!);
      const trackModules = allModules.filter(m => (m.moduleTrack || m.track) === data.track);

      if (trackModules.length === 0) {
        return res.status(400).json({ message: `No published modules found for track "${data.track}"` });
      }

      let created = 0;
      let skipped = 0;

      for (const userId of data.userIds) {
        const user = await storage.getUser(userId);
        if (!user || user.orgId !== req.session.orgId) continue;

        for (const mod of trackModules) {
          const existing = await storage.getAssignmentByUserAndModule(userId, mod.id);
          if (existing && existing.status === "COMPLETED") { skipped++; continue; }
          if (existing) continue;

          await storage.createAssignment({
            orgId: req.session.orgId!,
            userId,
            moduleTemplateId: mod.id,
            dueDate: data.dueDate ? new Date(data.dueDate) : null,
            status: "NOT_STARTED",
          });
          created++;
        }
      }

      await storage.createAuditEvent({
        orgId: req.session.orgId!,
        actorUserId: req.session.userId!,
        type: "ASSIGNMENT_CREATED",
        metadata: { track: data.track, modulesInTrack: trackModules.length, usersSelected: data.userIds.length, assigned: created, skipped },
      });

      res.json({ assigned: created, skipped, modules: trackModules.length, users: data.userIds.length });
    } catch (err: any) {
      res.status(400).json({ message: err.message });
    }
  });

  app.post("/api/assignments/by-track-and-role", requireRole("OWNER", "OFFICE_ADMIN", "COMPLIANCE_OFFICER"), async (req, res) => {
    try {
      const data = assignTrackByRoleSchema.parse(req.body);
      const staff = await storage.getUsersByOrg(req.session.orgId!);
      const targetUsers = staff.filter(s => s.isActive && s.jobFunction === data.jobFunction);

      if (targetUsers.length === 0) {
        return res.status(400).json({ message: `No active staff with job function "${data.jobFunction}"` });
      }

      const allModules = await storage.getPublishedModulesForOrg(req.session.orgId!);
      const trackModules = allModules.filter(m => (m.moduleTrack || m.track) === data.track);

      if (trackModules.length === 0) {
        return res.status(400).json({ message: `No published modules found for track "${data.track}"` });
      }

      let created = 0;
      let skipped = 0;

      for (const user of targetUsers) {
        for (const mod of trackModules) {
          const existing = await storage.getAssignmentByUserAndModule(user.id, mod.id);
          if (existing && existing.status === "COMPLETED") { skipped++; continue; }
          if (existing) continue;

          await storage.createAssignment({
            orgId: req.session.orgId!,
            userId: user.id,
            moduleTemplateId: mod.id,
            dueDate: data.dueDate ? new Date(data.dueDate) : null,
            status: "NOT_STARTED",
          });
          created++;
        }
      }

      await storage.createAuditEvent({
        orgId: req.session.orgId!,
        actorUserId: req.session.userId!,
        type: "ASSIGNMENT_BY_ROLE",
        metadata: { track: data.track, jobFunction: data.jobFunction, modulesInTrack: trackModules.length, assigned: created, skipped },
      });

      res.json({ assigned: created, skipped, total: targetUsers.length, modules: trackModules.length });
    } catch (err: any) {
      res.status(400).json({ message: err.message });
    }
  });

  app.delete("/api/assignments/:id", requireRole("OWNER", "OFFICE_ADMIN", "COMPLIANCE_OFFICER"), async (req, res) => {
    try {
      const assignment = await storage.getAssignment(req.params.id);
      if (!assignment || assignment.orgId !== req.session.orgId) {
        return res.status(404).json({ message: "Assignment not found" });
      }

      await storage.deleteAssignment(req.params.id);

      await storage.createAuditEvent({
        orgId: req.session.orgId!,
        actorUserId: req.session.userId!,
        type: "ASSIGNMENT_DELETED",
        metadata: { assignmentId: req.params.id, userId: assignment.userId, moduleTemplateId: assignment.moduleTemplateId },
      });

      res.json({ ok: true });
    } catch (err: any) {
      res.status(400).json({ message: err.message });
    }
  });

  app.post("/api/assignments/entire-office", requireRole("OWNER", "OFFICE_ADMIN", "COMPLIANCE_OFFICER"), async (req, res) => {
    try {
      const schema = z.object({
        moduleTemplateId: z.string().min(1, "Select a module"),
        dueDate: z.string().optional(),
      });
      const data = schema.parse(req.body);
      const staff = await storage.getUsersByOrg(req.session.orgId!);
      const activeStaff = staff.filter(s => s.isActive);

      let assigned = 0;
      let skipped = 0;

      for (const user of activeStaff) {
        const existing = await storage.getAssignmentByUserAndModule(user.id, data.moduleTemplateId);
        if (existing && existing.status === "COMPLETED") { skipped++; continue; }
        if (existing) { skipped++; continue; }

        await storage.createAssignment({
          orgId: req.session.orgId!,
          userId: user.id,
          moduleTemplateId: data.moduleTemplateId,
          dueDate: data.dueDate ? new Date(data.dueDate) : null,
          status: "NOT_STARTED",
        });
        assigned++;
      }

      const mod = await storage.getModule(data.moduleTemplateId);
      await storage.createAuditEvent({
        orgId: req.session.orgId!,
        actorUserId: req.session.userId!,
        type: "ASSIGNMENT_CREATED",
        metadata: { module: mod?.title, method: "entire-office", assigned, skipped },
      });

      res.json({ assigned, skipped });
    } catch (err: any) {
      res.status(400).json({ message: err.message });
    }
  });

  app.post("/api/assignments/entire-office/by-track", requireRole("OWNER", "OFFICE_ADMIN", "COMPLIANCE_OFFICER"), async (req, res) => {
    try {
      const schema = z.object({
        track: z.string().min(1, "Select a track"),
        dueDate: z.string().optional(),
      });
      const data = schema.parse(req.body);
      const allModules = await storage.getPublishedModulesForOrg(req.session.orgId!);
      const trackModules = allModules.filter(m => (m.moduleTrack || m.track) === data.track);

      if (trackModules.length === 0) {
        return res.status(400).json({ message: `No published modules found for track "${data.track}"` });
      }

      const staff = await storage.getUsersByOrg(req.session.orgId!);
      const activeStaff = staff.filter(s => s.isActive);

      let assigned = 0;
      let skipped = 0;

      for (const user of activeStaff) {
        for (const mod of trackModules) {
          const existing = await storage.getAssignmentByUserAndModule(user.id, mod.id);
          if (existing && existing.status === "COMPLETED") { skipped++; continue; }
          if (existing) { skipped++; continue; }

          await storage.createAssignment({
            orgId: req.session.orgId!,
            userId: user.id,
            moduleTemplateId: mod.id,
            dueDate: data.dueDate ? new Date(data.dueDate) : null,
            status: "NOT_STARTED",
          });
          assigned++;
        }
      }

      await storage.createAuditEvent({
        orgId: req.session.orgId!,
        actorUserId: req.session.userId!,
        type: "ASSIGNMENT_CREATED",
        metadata: { track: data.track, method: "entire-office-by-track", modulesInTrack: trackModules.length, assigned, skipped },
      });

      res.json({ assigned, skipped, modules: trackModules.length, users: activeStaff.length });
    } catch (err: any) {
      res.status(400).json({ message: err.message });
    }
  });

  app.post("/api/assignments/self-assign", requireAuth, async (req, res) => {
    try {
      const { moduleTemplateId } = req.body;
      const existing = await storage.getAssignmentByUserAndModule(req.session.userId!, moduleTemplateId);
      if (existing) {
        if (existing.status === "NOT_STARTED") {
          await storage.updateAssignment(existing.id, { status: "IN_PROGRESS" });
        }
        return res.json(existing);
      }

      const thirtyDays = new Date();
      thirtyDays.setDate(thirtyDays.getDate() + 30);

      const assignment = await storage.createAssignment({
        orgId: req.session.orgId!,
        userId: req.session.userId!,
        moduleTemplateId,
        dueDate: thirtyDays,
        status: "IN_PROGRESS",
      });
      res.json(assignment);
    } catch (err: any) {
      res.status(400).json({ message: err.message });
    }
  });

  app.post("/api/assignments/:id/submit-quiz", requireAuth, async (req, res) => {
    try {
      const assignment = await storage.getAssignment(req.params.id);
      if (!assignment || assignment.userId !== req.session.userId) {
        return res.status(404).json({ message: "Assignment not found" });
      }

      const { answers } = req.body;
      const questions = await storage.getQuestionsByModule(assignment.moduleTemplateId);

      let correct = 0;
      const graded = answers.map((a: any) => {
        const question = questions.find((q) => q.id === a.questionId);
        const isCorrect = question ? a.selectedIndex === question.correctIndex : false;
        if (isCorrect) correct++;
        return { ...a, correct: isCorrect };
      });

      const score = Math.round((correct / questions.length) * 100);
      const passed = score >= 80;

      const attempt = await storage.createQuizAttempt({
        assignmentId: assignment.id,
        userId: req.session.userId!,
        completedAt: new Date(),
        score,
        passed,
        answers: graded,
      });

      if (passed) {
        await storage.updateAssignment(assignment.id, { status: "COMPLETED" });

        const existingCert = await storage.getCertificateByAssignment(assignment.id);
        if (!existingCert) {
          const certNumber = `P4-${Date.now()}-${Math.random().toString(36).substr(2, 6).toUpperCase()}`;
          await storage.createCertificate({
            orgId: assignment.orgId,
            userId: req.session.userId!,
            moduleTemplateId: assignment.moduleTemplateId,
            assignmentId: assignment.id,
            certificateNumber: certNumber,
          });

          const mod = await storage.getModule(assignment.moduleTemplateId);
          const user = await storage.getUser(req.session.userId!);
          await storage.createAuditEvent({
            orgId: assignment.orgId,
            actorUserId: req.session.userId!,
            type: "CERTIFICATE_GENERATED",
            metadata: { module: mod?.title, user: user?.name, certificateNumber: certNumber },
          });

          if (mod && user) {
            emailService.sendTrainingCompletedEmail(user.email, user.name, mod.title, score);
          }
        }
      } else {
        await storage.updateAssignment(assignment.id, { status: "IN_PROGRESS" });
      }

      res.json(attempt);
    } catch (err: any) {
      res.status(400).json({ message: err.message });
    }
  });

  // Dashboard
  app.get("/api/dashboard", requireAuth, async (req, res) => {
    const orgId = req.session.orgId!;
    const userId = req.session.userId!;
    const currentUser = await storage.getUser(userId);
    if (!currentUser) {
      return res.status(401).json({ message: "User not found" });
    }
    const isAdmin = currentUser.role === "OWNER" || currentUser.role === "OFFICE_ADMIN" || currentUser.role === "COMPLIANCE_OFFICER";

    const staff = await storage.getUsersByOrg(orgId);
    const org = await storage.getOrganization(orgId);
    const modules = await storage.getPublishedModulesForOrg(orgId);
    const allOrgAssignments = await storage.getAssignmentsByOrg(orgId);
    const relevantAssignments = isAdmin
      ? allOrgAssignments
      : allOrgAssignments.filter((a) => a.userId === userId);

    const activeStaff = staff.filter((s) => s.isActive);
    const activeStaffIds = new Set(activeStaff.map(s => s.id));
    const activeAssignments = isAdmin
      ? allOrgAssignments.filter((a) => activeStaffIds.has(a.userId))
      : relevantAssignments;
    const completed = activeAssignments.filter((a) => a.status === "COMPLETED");
    const overdue = activeAssignments.filter((a) => a.status === "OVERDUE");
    const total = activeAssignments.length;
    const completionPercentage = total > 0 ? Math.round((completed.length / total) * 100) : 0;

    if (!isAdmin) {
      const myAssignments = relevantAssignments.map((a) => {
        const mod = modules.find((m) => m.id === a.moduleTemplateId);
        return {
          id: a.id,
          moduleTitle: mod?.title || "Unknown",
          track: mod?.track || "",
          status: a.status,
          dueDate: a.dueDate ? a.dueDate.toISOString() : null,
          moduleId: a.moduleTemplateId,
        };
      });

      const staffRiskFactors: string[] = [];
      if (total === 0) {
        staffRiskFactors.push("You have no training assignments yet");
      } else if (completionPercentage < 100) {
        staffRiskFactors.push(`You have completed ${completed.length} of ${total} assigned training(s)`);
      }
      if (overdue.length > 0) {
        staffRiskFactors.push(`You have ${overdue.length} overdue training assignment(s)`);
      }

      return res.json({
        role: currentUser.role,
        isAdmin: false,
        orgName: org?.name || "",
        jobFunction: currentUser.jobFunction || "",
        completionPercentage,
        totalAssignments: total,
        completedAssignments: completed.length,
        overdueAssignments: overdue.length,
        riskFactors: staffRiskFactors,
        myAssignments,
      });
    }

    const currentYear = new Date().getFullYear();

    const staffFullyCompliantIds = new Set<string>();
    const staffNoTrainingIds = new Set<string>();
    const staffBehindIds = new Set<string>();
    for (const member of activeStaff) {
      const memberAssignments = allOrgAssignments.filter((a) => a.userId === member.id);
      if (memberAssignments.length === 0) {
        staffNoTrainingIds.add(member.id);
        continue;
      }
      const memberCompleted = memberAssignments.filter((a) => a.status === "COMPLETED").length;
      const memberOverdue = memberAssignments.filter((a) => a.status === "OVERDUE").length;
      const pct = Math.round((memberCompleted / memberAssignments.length) * 100);
      if (pct === 100 && memberOverdue === 0) {
        staffFullyCompliantIds.add(member.id);
      }
      if (pct < 70) {
        staffBehindIds.add(member.id);
      }
    }

    const hipaaModules = modules.filter(m => m.track === "HIPAA" && m.status === "PUBLISHED");
    const oshaModules = modules.filter(m => m.track === "OSHA" && m.status === "PUBLISHED");
    const hipaaModuleIds = new Set(hipaaModules.map(m => m.id));
    const oshaModuleIds = new Set(oshaModules.map(m => m.id));

    const hipaaAssignments = activeAssignments.filter(a => hipaaModuleIds.has(a.moduleTemplateId));
    const oshaAssignments = activeAssignments.filter(a => oshaModuleIds.has(a.moduleTemplateId));
    const hipaaCompleted = hipaaAssignments.filter(a => a.status === "COMPLETED").length;
    const oshaCompleted = oshaAssignments.filter(a => a.status === "COMPLETED").length;

    const allCerts = await storage.getCertificatesByOrg(orgId);
    const currentYearStart = new Date(currentYear, 0, 1);
    const currentYearCerts = allCerts.filter(c => c.issuedAt >= currentYearStart);

    const certsByUserModule = new Set<string>();
    for (const cert of currentYearCerts) {
      certsByUserModule.add(`${cert.userId}::${cert.moduleTemplateId}`);
    }
    const assignmentsByUserModule = new Set<string>();
    for (const a of activeAssignments) {
      if (a.status !== "COMPLETED") {
        assignmentsByUserModule.add(`${a.userId}::${a.moduleTemplateId}`);
      }
    }

    let hipaaGapCount = 0;
    let oshaGapCount = 0;
    const staffWithGaps = new Set<string>();
    const hipaaGapDetails: { staffName: string; moduleName: string }[] = [];
    const oshaGapDetails: { staffName: string; moduleName: string }[] = [];
    for (const member of activeStaff) {
      for (const mod of hipaaModules) {
        const key = `${member.id}::${mod.id}`;
        if (!certsByUserModule.has(key) && !assignmentsByUserModule.has(key)) {
          hipaaGapCount++;
          staffWithGaps.add(member.id);
          hipaaGapDetails.push({ staffName: member.name, moduleName: mod.title });
        }
      }
      for (const mod of oshaModules) {
        const key = `${member.id}::${mod.id}`;
        if (!certsByUserModule.has(key) && !assignmentsByUserModule.has(key)) {
          oshaGapCount++;
          staffWithGaps.add(member.id);
          oshaGapDetails.push({ staffName: member.name, moduleName: mod.title });
        }
      }
    }

    for (const gapUserId of staffWithGaps) {
      staffFullyCompliantIds.delete(gapUserId);
    }

    const hipaaTotal = hipaaAssignments.length + hipaaGapCount;
    const oshaTotal = oshaAssignments.length + oshaGapCount;
    const hipaaCoveragePercent = hipaaTotal > 0 ? Math.round((hipaaCompleted / hipaaTotal) * 100) : 0;
    const oshaCoveragePercent = oshaTotal > 0 ? Math.round((oshaCompleted / oshaTotal) * 100) : 0;

    let taskInstances: any[] = [];
    let taskTemplates: any[] = [];
    let incompleteTaskCount = 0;
    let overdueTaskCount = 0;
    let taskRisk = 0;
    try {
      taskInstances = await storage.getComplianceTaskInstancesByOrg(orgId, currentYear);
      taskTemplates = await storage.getAllComplianceTaskTemplates();
      incompleteTaskCount = taskInstances.filter(t => t.status !== "COMPLETED").length;
      overdueTaskCount = taskInstances.filter(t => t.status === "OVERDUE").length;

      if (taskInstances.length > 0) {
        let totalWeight = 0;
        let incompleteWeight = 0;
        for (const inst of taskInstances) {
          const tmpl = taskTemplates.find((t: any) => t.id === inst.templateId);
          const weight = tmpl?.riskWeight || 10;
          totalWeight += weight;
          if (inst.status !== "COMPLETED") {
            incompleteWeight += weight;
          }
          if (inst.status === "OVERDUE") {
            incompleteWeight += Math.round(weight * 0.5);
          }
        }
        taskRisk = totalWeight > 0 ? Math.min(Math.round((incompleteWeight / totalWeight) * 100), 100) : 0;
      }
    } catch {}

    let trainingRisk = 0;
    const totalGaps = hipaaGapCount + oshaGapCount;
    const adjustedTotal = total + totalGaps;
    const adjustedCompleted = completed.length;
    const practiceCompletion = adjustedTotal > 0 ? Math.round((adjustedCompleted / adjustedTotal) * 100) : 0;
    if (adjustedTotal === 0 || practiceCompletion === 0) {
      trainingRisk = 90;
    } else if (practiceCompletion < 70) {
      trainingRisk = 60 + Math.round((70 - practiceCompletion) * 0.4);
    } else if (practiceCompletion < 90) {
      trainingRisk = 25 + Math.round((90 - practiceCompletion) * 1.5);
    } else if (practiceCompletion < 100) {
      trainingRisk = 5 + Math.round((100 - practiceCompletion) * 1.5);
    }
    if (overdue.length > 0) {
      trainingRisk += Math.min(overdue.length * 3, 10);
    }
    trainingRisk = Math.min(trainingRisk, 100);

    let missingPolicyData: MissingPolicyResult = {
      requiredPoliciesTotal: MINIMUM_REQUIRED_POLICIES.length,
      requiredPoliciesSatisfiedCount: 0,
      missingPolicies: [...MINIMUM_REQUIRED_POLICIES],
      satisfiedPolicies: [],
      missingHipaaCount: MINIMUM_REQUIRED_POLICIES.filter(p => p.framework === "HIPAA").length,
      missingOshaCount: MINIMUM_REQUIRED_POLICIES.filter(p => p.framework === "OSHA").length,
      policiesCoveragePercent: 0,
      exposureControlMissing: true,
    };

    let publishedOfficePoliciesCount = 0;
    let requiredPolicyAcksCount = 0;
    let completedPolicyAcksCount = 0;
    let overduePolicyAcksCount = 0;
    let policyAckCoveragePercent = 0;
    const annualReackGaps: { staffName: string; documentTitle: string; documentId: string; latestVersionId: string }[] = [];

    try {
      const compDocs = await storage.getComplianceDocsByOrg(orgId);
      const publishedDocs = compDocs.filter(d => d.status === "PUBLISHED");
      publishedOfficePoliciesCount = publishedDocs.length;

      const satisfiedKeys = new Set<string>();
      const satisfiedPolicies: (typeof MINIMUM_REQUIRED_POLICIES[0] & { documentId?: string; documentTitle?: string })[] = [];
      for (const doc of publishedDocs) {
        if (doc.requirementKey) {
          satisfiedKeys.add(doc.requirementKey);
        }
      }
      for (const req of MINIMUM_REQUIRED_POLICIES) {
        const matchDoc = publishedDocs.find(d => d.requirementKey === req.key);
        if (satisfiedKeys.has(req.key) && matchDoc) {
          satisfiedPolicies.push({ ...req, documentId: matchDoc.id, documentTitle: matchDoc.title });
        }
      }
      const missingPolicies = MINIMUM_REQUIRED_POLICIES.filter(r => !satisfiedKeys.has(r.key));
      missingPolicyData = {
        requiredPoliciesTotal: MINIMUM_REQUIRED_POLICIES.length,
        requiredPoliciesSatisfiedCount: satisfiedPolicies.length,
        missingPolicies,
        satisfiedPolicies,
        missingHipaaCount: missingPolicies.filter(p => p.framework === "HIPAA").length,
        missingOshaCount: missingPolicies.filter(p => p.framework === "OSHA").length,
        policiesCoveragePercent: MINIMUM_REQUIRED_POLICIES.length > 0
          ? Math.round((satisfiedPolicies.length / MINIMUM_REQUIRED_POLICIES.length) * 100) : 0,
        exposureControlMissing: !satisfiedKeys.has("OSHA_EXPOSURE_CONTROL"),
      };

      const allAckAssignments = await storage.getDocAckAssignmentsByOrg(orgId);
      const activeAckAssignments = allAckAssignments.filter(a => activeStaffIds.has(a.assignedToUserId));
      const now = new Date();
      requiredPolicyAcksCount = activeAckAssignments.length;
      completedPolicyAcksCount = activeAckAssignments.filter(a => a.status === "ACKNOWLEDGED").length;
      overduePolicyAcksCount = activeAckAssignments.filter(a => {
        if (a.status === "ACKNOWLEDGED") return false;
        if (a.dueAt && new Date(a.dueAt) < now) return true;
        return false;
      }).length;
      policyAckCoveragePercent = requiredPolicyAcksCount > 0
        ? Math.round((completedPolicyAcksCount / requiredPolicyAcksCount) * 100) : 0;

      const annualAckDocs = publishedDocs.filter(d => d.requireAnnualAck);
      if (annualAckDocs.length > 0 && activeStaff.length > 0) {
        const allAcks = await storage.getDocAcknowledgementsByOrg(orgId);
        const currentYearAcks = allAcks.filter(a => a.acknowledgedAt >= currentYearStart);
        const currentYearAckSet = new Set(currentYearAcks.map(a => `${a.userId}::${a.documentVersionId}`));
        const pendingAssignmentSet = new Set(
          activeAckAssignments
            .filter(a => a.status !== "ACKNOWLEDGED")
            .map(a => `${a.assignedToUserId}::${a.documentVersionId}`)
        );

        for (const doc of annualAckDocs) {
          const versions = await storage.getComplianceDocVersionsByDoc(doc.id);
          const publishedVersions = versions.filter(v => v.status === "PUBLISHED");
          if (publishedVersions.length === 0) continue;
          const latestVersion = publishedVersions[0];

          for (const member of activeStaff) {
            const hasCurrentYearAck = publishedVersions.some(v =>
              currentYearAckSet.has(`${member.id}::${v.id}`)
            );
            const hasPendingAssignment = publishedVersions.some(v =>
              pendingAssignmentSet.has(`${member.id}::${v.id}`)
            );
            if (!hasCurrentYearAck && !hasPendingAssignment) {
              annualReackGaps.push({
                staffName: member.name,
                documentTitle: doc.title,
                documentId: doc.id,
                latestVersionId: latestVersion.id,
              });
            }
          }
        }

        if (annualReackGaps.length > 0) {
          requiredPolicyAcksCount += annualReackGaps.length;
          policyAckCoveragePercent = requiredPolicyAcksCount > 0
            ? Math.round((completedPolicyAcksCount / requiredPolicyAcksCount) * 100) : 0;
        }
      }
    } catch {}

    let policiesPresentRisk = 0;
    if (publishedOfficePoliciesCount === 0) {
      policiesPresentRisk = 100;
    } else {
      const missingCount = missingPolicyData.missingPolicies.length;
      const totalReq = missingPolicyData.requiredPoliciesTotal;
      policiesPresentRisk = totalReq > 0 ? Math.round((missingCount / totalReq) * 100) : 0;
      if (missingPolicyData.exposureControlMissing) {
        policiesPresentRisk = Math.min(100, policiesPresentRisk + 20);
      }
    }

    let ackCoverageRisk = 0;
    if (publishedOfficePoliciesCount === 0) {
      ackCoverageRisk = 50;
    } else if (requiredPolicyAcksCount === 0) {
      ackCoverageRisk = 60;
    } else {
      ackCoverageRisk = Math.max(0, 100 - policyAckCoveragePercent);
      if (overduePolicyAcksCount > 0) {
        ackCoverageRisk = Math.min(100, ackCoverageRisk + Math.min(overduePolicyAcksCount * 3, 15));
      }
    }

    const combinedRisk = Math.min(Math.round(
      trainingRisk * RISK_SCORE_WEIGHTS.TRAINING +
      taskRisk * RISK_SCORE_WEIGHTS.TASKS +
      policiesPresentRisk * RISK_SCORE_WEIGHTS.POLICIES_PRESENT +
      ackCoverageRisk * RISK_SCORE_WEIGHTS.ACK_COVERAGE
    ), 100);
    const auditReadinessPercent = Math.max(0, 100 - combinedRisk);

    let auditExposureLevel: "LOW" | "MODERATE" | "HIGH" | "CRITICAL" = "LOW";
    if (auditReadinessPercent >= 90) auditExposureLevel = "LOW";
    else if (auditReadinessPercent >= 70) auditExposureLevel = "MODERATE";
    else if (auditReadinessPercent >= 40) auditExposureLevel = "HIGH";
    else auditExposureLevel = "CRITICAL";

    type TopIssue = { severity: "CRITICAL" | "HIGH" | "MEDIUM"; title: string; description: string; count: number; ctaLabel: string; href: string; tooltipSteps?: string[] };
    const topIssues: TopIssue[] = [];

    if (total === 0 && activeStaff.length > 0) {
      topIssues.push({
        severity: "CRITICAL",
        title: "No training assigned",
        description: "No staff have any training assignments. Assign HIPAA and OSHA training to all staff immediately.",
        count: activeStaff.length,
        ctaLabel: "Assign Training",
        href: "/app/training",
      });
    }
    if (overdue.length > 0) {
      const overdueStaffIds = new Set(overdue.map(a => a.userId));
      topIssues.push({
        severity: overdue.length >= 5 ? "CRITICAL" : "HIGH",
        title: `${overdue.length} overdue training assignment${overdue.length > 1 ? "s" : ""}`,
        description: `${overdueStaffIds.size} staff member${overdueStaffIds.size > 1 ? "s" : ""} have past-due training that would be flagged in an audit.`,
        count: overdue.length,
        ctaLabel: "View Overdue",
        href: "/app/reminders",
      });
    }
    if (overdueTaskCount > 0) {
      topIssues.push({
        severity: overdueTaskCount >= 3 ? "CRITICAL" : "HIGH",
        title: `${overdueTaskCount} overdue compliance task${overdueTaskCount > 1 ? "s" : ""}`,
        description: "These compliance activities are past due and represent documentation gaps in an audit.",
        count: overdueTaskCount,
        ctaLabel: "Review Tasks",
        href: "/app/tasks",
      });
    }
    if (staffNoTrainingIds.size > 0) {
      topIssues.push({
        severity: staffNoTrainingIds.size >= 3 ? "HIGH" : "MEDIUM",
        title: `${staffNoTrainingIds.size} staff without training`,
        description: "These team members have no training assigned and would appear as compliance gaps.",
        count: staffNoTrainingIds.size,
        ctaLabel: "View Tracker",
        href: "/app/tracker",
      });
    }
    if (staffBehindIds.size > 0) {
      topIssues.push({
        severity: "MEDIUM",
        title: `${staffBehindIds.size} staff below 70% completion`,
        description: "Staff members have completed less than 70% of their assigned training.",
        count: staffBehindIds.size,
        ctaLabel: "View Tracker",
        href: "/app/tracker",
      });
    }
    if (incompleteTaskCount > 0 && overdueTaskCount === 0) {
      topIssues.push({
        severity: "MEDIUM",
        title: `${incompleteTaskCount} incomplete compliance task${incompleteTaskCount > 1 ? "s" : ""}`,
        description: "Compliance activities still need to be completed for the current year.",
        count: incompleteTaskCount,
        ctaLabel: "Review Tasks",
        href: "/app/tasks",
      });
    }
    if (!org?.complianceOfficerUserId) {
      topIssues.push({
        severity: "MEDIUM",
        title: "No Compliance Officer designated",
        description: "OSHA requires a designated compliance officer. Assign one in your organization settings.",
        count: 1,
        ctaLabel: "Organization Settings",
        href: "/app/org",
      });
    }
    if (hipaaCoveragePercent < 100 && hipaaTotal > 0) {
      const uniqueStaffCount = new Set(hipaaGapDetails.map(g => g.staffName)).size;
      const hipaaDesc = `${hipaaCompleted} of ${hipaaTotal} HIPAA training assignments completed.`
        + (hipaaGapCount > 0 ? ` ${uniqueStaffCount} staff member${uniqueStaffCount !== 1 ? "s" : ""} need${uniqueStaffCount === 1 ? "s" : ""} modules assigned.` : "");
      topIssues.push({
        severity: hipaaCoveragePercent < 50 ? "HIGH" : "MEDIUM",
        title: `HIPAA training ${hipaaCoveragePercent}% complete`,
        description: hipaaDesc,
        count: hipaaTotal - hipaaCompleted,
        ctaLabel: "View Training",
        href: "/app/tracker",
      });
    }
    if (oshaCoveragePercent < 100 && oshaTotal > 0) {
      const uniqueStaffCount = new Set(oshaGapDetails.map(g => g.staffName)).size;
      const oshaDesc = `${oshaCompleted} of ${oshaTotal} OSHA training assignments completed.`
        + (oshaGapCount > 0 ? ` ${uniqueStaffCount} staff member${uniqueStaffCount !== 1 ? "s" : ""} need${uniqueStaffCount === 1 ? "s" : ""} modules assigned.` : "");
      topIssues.push({
        severity: oshaCoveragePercent < 50 ? "HIGH" : "MEDIUM",
        title: `OSHA training ${oshaCoveragePercent}% complete`,
        description: oshaDesc,
        count: oshaTotal - oshaCompleted,
        ctaLabel: "View Training",
        href: "/app/tracker",
      });
    }

    if (missingPolicyData.missingPolicies.length > 0) {
      const missingCount = missingPolicyData.missingPolicies.length;
      let severity: "CRITICAL" | "HIGH" | "MEDIUM" = "MEDIUM";
      if (missingPolicyData.exposureControlMissing) severity = "CRITICAL";
      else if (missingCount >= 3) severity = "HIGH";
      topIssues.push({
        severity,
        title: "Missing Required Policies",
        description: `${missingCount} of ${missingPolicyData.requiredPoliciesTotal} minimum HIPAA/OSHA policies are missing or not published.`,
        count: missingCount,
        ctaLabel: "Fix Now",
        href: "/app/compliance?tab=policies",
        tooltipSteps: [
          "Go to Compliance Tracker \u2192 Policies tab",
          "Import core templates (HIPAA Privacy, Security, Incident Response, OSHA Exposure Control, etc.)",
          "Customize each policy for your practice",
          "Publish the policy",
          "Assign acknowledgements to Entire Office",
        ],
      });
    }
    if (publishedOfficePoliciesCount === 0) {
      topIssues.push({
        severity: missingPolicyData.missingPolicies.length >= 3 ? "CRITICAL" : "HIGH",
        title: "No Office Policies Published",
        description: "Policies help document expectations and support audit readiness.",
        count: 0,
        ctaLabel: "Fix Now",
        href: "/app/compliance?tab=policies",
        tooltipSteps: [
          "Go to Compliance Tracker \u2192 Policies tab",
          "Import core templates (HIPAA Privacy, HIPAA Security, Incident Response, Sanctions, OSHA Exposure Control)",
          "Customize for your practice",
          "Publish the policy",
          "Assign acknowledgements to Entire Office",
        ],
      });
    }
    if (overduePolicyAcksCount > 0) {
      topIssues.push({
        severity: overduePolicyAcksCount >= 5 ? "HIGH" : "MEDIUM",
        title: `${overduePolicyAcksCount} overdue policy acknowledgment${overduePolicyAcksCount > 1 ? "s" : ""}`,
        description: "Staff have not acknowledged required policies by their due date.",
        count: overduePolicyAcksCount,
        ctaLabel: "View Policies",
        href: "/app/compliance?tab=policies",
      });
    }
    if (annualReackGaps.length > 0) {
      const byDoc = new Map<string, string[]>();
      for (const g of annualReackGaps) {
        if (!byDoc.has(g.documentTitle)) byDoc.set(g.documentTitle, []);
        byDoc.get(g.documentTitle)!.push(g.staffName);
      }
      const uniqueStaff = new Set(annualReackGaps.map(g => g.staffName));
      const docDetails = Array.from(byDoc.entries()).map(([title, names]) =>
        `"${title}" (${names.length} staff)`
      ).join(", ");
      topIssues.push({
        severity: annualReackGaps.length >= 10 ? "HIGH" : "MEDIUM",
        title: `${annualReackGaps.length} missing annual policy re-acknowledgement${annualReackGaps.length !== 1 ? "s" : ""}`,
        description: `${uniqueStaff.size} staff member${uniqueStaff.size !== 1 ? "s" : ""} need to re-acknowledge policies this year: ${docDetails}.`,
        count: annualReackGaps.length,
        ctaLabel: "View Policies",
        href: "/app/compliance?tab=policies",
      });
    }

    topIssues.sort((a, b) => {
      const severityOrder = { CRITICAL: 0, HIGH: 1, MEDIUM: 2 };
      if (severityOrder[a.severity] !== severityOrder[b.severity]) {
        return severityOrder[a.severity] - severityOrder[b.severity];
      }
      return b.count - a.count;
    });

    type RiskFactor = { severity: "CRITICAL" | "HIGH" | "MEDIUM"; title: string; count: number; ctaLabel: string; href: string };
    const riskFactors: RiskFactor[] = [];

    if (total === 0 && activeStaff.length > 0) {
      riskFactors.push({ severity: "CRITICAL", title: "No training assigned to any staff", count: activeStaff.length, ctaLabel: "Assign Training", href: "/app/training" });
    }
    if (overdue.length >= 5) {
      riskFactors.push({ severity: "CRITICAL", title: `${overdue.length} overdue training assignments`, count: overdue.length, ctaLabel: "View Overdue", href: "/app/reminders" });
    } else if (overdue.length > 0) {
      riskFactors.push({ severity: "HIGH", title: `${overdue.length} overdue training assignment${overdue.length > 1 ? "s" : ""}`, count: overdue.length, ctaLabel: "View Overdue", href: "/app/reminders" });
    }
    if (overdueTaskCount >= 3) {
      riskFactors.push({ severity: "CRITICAL", title: `${overdueTaskCount} overdue compliance tasks`, count: overdueTaskCount, ctaLabel: "Review Tasks", href: "/app/tasks" });
    } else if (overdueTaskCount > 0) {
      riskFactors.push({ severity: "HIGH", title: `${overdueTaskCount} overdue compliance task${overdueTaskCount > 1 ? "s" : ""}`, count: overdueTaskCount, ctaLabel: "Review Tasks", href: "/app/tasks" });
    }
    if (staffNoTrainingIds.size > 0) {
      riskFactors.push({ severity: staffNoTrainingIds.size >= 3 ? "HIGH" : "MEDIUM", title: `${staffNoTrainingIds.size} staff without any training assigned`, count: staffNoTrainingIds.size, ctaLabel: "View Tracker", href: "/app/tracker" });
    }
    if (staffBehindIds.size > 0) {
      riskFactors.push({ severity: "MEDIUM", title: `${staffBehindIds.size} staff below 70% training completion`, count: staffBehindIds.size, ctaLabel: "View Tracker", href: "/app/tracker" });
    }
    if (!org?.complianceOfficerUserId) {
      riskFactors.push({ severity: "MEDIUM", title: "No Compliance Officer designated", count: 1, ctaLabel: "Organization Settings", href: "/app/org" });
    }
    if (incompleteTaskCount > 0) {
      riskFactors.push({ severity: incompleteTaskCount > 4 ? "HIGH" : "MEDIUM", title: `${incompleteTaskCount} compliance tasks incomplete this year`, count: incompleteTaskCount, ctaLabel: "Review Tasks", href: "/app/tasks" });
    }
    if (missingPolicyData.missingPolicies.length > 0) {
      const missingCount = missingPolicyData.missingPolicies.length;
      let sev: "CRITICAL" | "HIGH" | "MEDIUM" = "MEDIUM";
      if (missingPolicyData.exposureControlMissing) sev = "CRITICAL";
      else if (missingCount >= 3) sev = "HIGH";
      riskFactors.push({ severity: sev, title: `${missingCount} required policies missing`, count: missingCount, ctaLabel: "Fix Now", href: "/app/compliance?tab=policies" });
    }
    if (overduePolicyAcksCount > 0) {
      riskFactors.push({ severity: overduePolicyAcksCount >= 5 ? "HIGH" : "MEDIUM", title: `${overduePolicyAcksCount} overdue policy acknowledgments`, count: overduePolicyAcksCount, ctaLabel: "View Policies", href: "/app/compliance?tab=policies" });
    }
    if (annualReackGaps.length > 0) {
      riskFactors.push({ severity: annualReackGaps.length >= 10 ? "HIGH" : "MEDIUM", title: `${annualReackGaps.length} annual policy re-acknowledgement${annualReackGaps.length !== 1 ? "s" : ""} missing`, count: annualReackGaps.length, ctaLabel: "View Policies", href: "/app/compliance?tab=policies" });
    }

    riskFactors.sort((a, b) => {
      const severityOrder = { CRITICAL: 0, HIGH: 1, MEDIUM: 2 };
      return severityOrder[a.severity] - severityOrder[b.severity];
    });

    const auditLog = await storage.getAuditEventsByOrg(orgId);
    const recentActivity = await Promise.all(auditLog.slice(0, 5).map(async (e) => {
      const meta = (e.metadata || {}) as Record<string, any>;
      let description = "";
      try {
        switch (e.type) {
          case "COMPLIANCE_DOC_CREATED": {
            description = meta.title || "New document created";
            break;
          }
          case "COMPLIANCE_DOC_VERSION_PUBLISHED": {
            if (meta.documentId) {
              const d = await storage.getComplianceDoc(meta.documentId);
              description = d ? `${d.title} published` : "Document version published";
            } else { description = "Document version published"; }
            break;
          }
          case "DOC_ACK_ASSIGNED": {
            if (meta.documentId) {
              const d = await storage.getComplianceDoc(meta.documentId);
              description = d ? `${d.title} — ${meta.assignedCount || ''} staff assigned` : `${meta.assignedCount || ''} staff assigned`;
            } else { description = `${meta.assignedCount || ''} acknowledgments assigned`; }
            break;
          }
          case "DOC_ACKNOWLEDGED": {
            if (meta.assignmentId) {
              const assignment = await storage.getDocAckAssignment(meta.assignmentId);
              if (assignment) {
                const user = await storage.getUser(assignment.assignedToUserId);
                const version = await storage.getComplianceDocVersion(assignment.documentVersionId);
                const doc = version ? await storage.getComplianceDoc(version.documentId) : null;
                description = `${user?.name || 'Staff'} acknowledged ${doc?.title || 'document'}`;
              } else { description = "Document acknowledged"; }
            } else { description = "Document acknowledged"; }
            break;
          }
          case "USER_LOGIN": {
            description = meta.email || "User logged in";
            break;
          }
          case "COMPLIANCE_EVIDENCE_UPLOADED": {
            description = meta.taskTitle ? `${meta.taskTitle} — ${meta.fileName || 'file uploaded'}` : (meta.fileName || "Evidence uploaded");
            break;
          }
          case "COMPLIANCE_EVIDENCE_DELETED": {
            description = meta.fileName || "Evidence deleted";
            break;
          }
          case "TRAINING_ASSIGNED": {
            description = meta.moduleName || meta.trackName || "Training assigned";
            break;
          }
          case "TRAINING_COMPLETED": {
            description = meta.moduleName || "Training completed";
            break;
          }
          default: {
            description = meta.title || meta.description || Object.values(meta).filter(v => typeof v === 'string').join(" — ") || e.type.replace(/_/g, " ").toLowerCase();
          }
        }
      } catch { description = Object.values(meta).filter(v => typeof v === 'string').join(" — ") || ""; }
      return {
        type: e.type.replace(/_/g, " "),
        description,
        date: new Date(e.createdAt).toLocaleDateString(),
      };
    }));

    const totalOverdue = overdue.length + overdueTaskCount;

    res.json({
      role: currentUser.role,
      isAdmin: true,
      orgName: org?.name || "",
      auditReadinessPercent,
      auditExposureLevel,
      totalStaff: activeStaff.length,
      staffFullyCompliantCount: staffFullyCompliantIds.size,
      staffNoTrainingCount: staffNoTrainingIds.size,
      staffBehindCount: staffBehindIds.size,
      hipaaCoveragePercent,
      hipaaTotal,
      hipaaCompleted,
      hipaaGapCount,
      oshaCoveragePercent,
      oshaTotal,
      oshaCompleted,
      oshaGapCount,
      overdueAssignmentsCount: overdue.length,
      overdueTaskCount,
      incompleteComplianceTasksCount: incompleteTaskCount,
      totalOverdueItems: totalOverdue + overduePolicyAcksCount,
      completionPercentage,
      topIssues: topIssues.slice(0, 5),
      riskFactors,
      recentActivity,
      policiesCoveragePercent: missingPolicyData.policiesCoveragePercent,
      policiesRequiredTotal: missingPolicyData.requiredPoliciesTotal,
      policiesSatisfiedCount: missingPolicyData.requiredPoliciesSatisfiedCount,
      policiesMissingCount: missingPolicyData.missingPolicies.length,
      policyAckCoveragePercent,
      policyAcksRequired: requiredPolicyAcksCount,
      policyAcksCompleted: completedPolicyAcksCount,
      policyAcksOverdue: overduePolicyAcksCount,
      annualReackGapCount: annualReackGaps.length,
      annualReackGaps: annualReackGaps.slice(0, 20),
      publishedOfficePoliciesCount,
      missingPolicies: missingPolicyData.missingPolicies,
      riskWeights: RISK_SCORE_WEIGHTS,
      riskComponents: {
        trainingRisk,
        taskRisk,
        policiesPresentRisk,
        ackCoverageRisk,
      },
    });
  });

  // Records
  app.get("/api/records", requireAuth, async (req, res) => {
    const orgId = req.session.orgId!;
    const user = await storage.getUser(req.session.userId!);
    const isAdmin = user?.role === "OWNER" || user?.role === "OFFICE_ADMIN" || user?.role === "COMPLIANCE_OFFICER";

    const allAssignments = isAdmin
      ? await storage.getAssignmentsByOrg(orgId)
      : await storage.getAssignmentsByUser(req.session.userId!);

    const modules = await storage.getAllModules();
    const staff = await storage.getUsersByOrg(orgId);
    const certs = await storage.getCertificatesByOrg(orgId);

    const trainingLogs = await Promise.all(
      allAssignments.map(async (a) => {
        const mod = modules.find((m) => m.id === a.moduleTemplateId);
        const staffMember = staff.find((s) => s.id === a.userId);
        const attempts = await storage.getAttemptsByAssignment(a.id);
        const bestAttempt = attempts.find((att) => att.passed) || attempts[0];
        const cert = certs.find((c) => c.assignmentId === a.id);

        return {
          id: a.id,
          userName: staffMember?.name || "Unknown",
          userEmail: staffMember?.email || "",
          moduleTitle: mod?.title || "Unknown",
          track: mod?.track || "",
          status: a.status,
          score: bestAttempt?.score ?? null,
          completedAt: bestAttempt?.completedAt ? bestAttempt.completedAt.toISOString() : null,
          dueDate: a.dueDate ? a.dueDate.toISOString() : null,
          certificateNumber: cert?.certificateNumber ?? null,
        };
      })
    );

    const certificateRecords = certs
      .filter((c) => isAdmin || c.userId === req.session.userId)
      .map((c) => {
        const mod = modules.find((m) => m.id === c.moduleTemplateId);
        const staffMember = staff.find((s) => s.id === c.userId);
        return {
          id: c.id,
          userName: staffMember?.name || "Unknown",
          moduleTitle: mod?.title || "Unknown",
          track: mod?.track || "",
          certificateNumber: c.certificateNumber,
          issuedAt: c.issuedAt.toISOString(),
        };
      });

    res.json({ trainingLogs, certificates: certificateRecords });
  });

  // Audit log
  app.get("/api/audit-log", requireRole("OWNER", "OFFICE_ADMIN", "COMPLIANCE_OFFICER"), async (req, res) => {
    const events = await storage.getAuditEventsByOrg(req.session.orgId!);
    const staff = await storage.getUsersByOrg(req.session.orgId!);
    const enriched = events.map((e) => {
      const actor = staff.find((s) => s.id === e.actorUserId);
      return { ...e, actorName: actor?.name || "System" };
    });
    res.json(enriched);
  });

  // My certificates (for any authenticated user)
  app.get("/api/my-certificates", requireAuth, async (req, res) => {
    const certs = await storage.getCertificatesByUser(req.session.userId!);
    const modules = await storage.getAllModules();
    const user = await storage.getUser(req.session.userId!);
    const org = await storage.getOrganization(req.session.orgId!);
    const enriched = certs.map((c) => {
      const mod = modules.find((m) => m.id === c.moduleTemplateId);
      return {
        ...c,
        moduleName: mod?.title || "Unknown",
        moduleTrack: mod?.track || "",
        userName: user?.name || "Unknown",
        orgName: org?.name || "Unknown",
        issuedAt: c.issuedAt.toISOString(),
      };
    });
    res.json(enriched);
  });

  // Staff training view - assigned modules with completion status
  app.get("/api/my-training", requireAuth, async (req, res) => {
    const assignments = await storage.getAssignmentsByUser(req.session.userId!);
    const modules = await storage.getAllModules();
    const result = assignments.map((a) => {
      const mod = modules.find((m) => m.id === a.moduleTemplateId);
      return {
        id: a.id,
        moduleId: a.moduleTemplateId,
        moduleTitle: mod?.title || "Unknown",
        moduleTrack: mod?.track || "",
        estMinutes: mod?.estMinutes || 0,
        version: mod?.version || 1,
        status: a.status,
        dueDate: a.dueDate ? a.dueDate.toISOString() : null,
      };
    });
    res.json(result);
  });

  // Reminders
  app.get("/api/reminders", requireRole("OWNER", "OFFICE_ADMIN", "COMPLIANCE_OFFICER"), async (req, res) => {
    const orgId = req.session.orgId!;
    const allAssignments = await storage.getAssignmentsByOrg(orgId);
    const modules = await storage.getAllModules();
    const staff = await storage.getUsersByOrg(orgId);

    const now = new Date();
    const sevenDays = new Date();
    sevenDays.setDate(sevenDays.getDate() + 7);

    const upcoming = allAssignments
      .filter((a) => a.dueDate && a.status !== "COMPLETED" && a.dueDate > now && a.dueDate <= sevenDays)
      .map((a) => {
        const mod = modules.find((m) => m.id === a.moduleTemplateId);
        const user = staff.find((s) => s.id === a.userId);
        const daysUntil = Math.ceil((a.dueDate!.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
        return {
          id: a.id,
          userName: user?.name || "Unknown",
          moduleTitle: mod?.title || "Unknown",
          track: mod?.track || "",
          dueDate: a.dueDate!.toISOString(),
          status: "UPCOMING" as const,
          daysUntilDue: daysUntil,
        };
      });

    const overdue = allAssignments
      .filter((a) => a.dueDate && a.status !== "COMPLETED" && a.dueDate < now)
      .map((a) => {
        const mod = modules.find((m) => m.id === a.moduleTemplateId);
        const user = staff.find((s) => s.id === a.userId);
        const daysOverdue = Math.ceil((now.getTime() - a.dueDate!.getTime()) / (1000 * 60 * 60 * 24));
        return {
          id: a.id,
          userName: user?.name || "Unknown",
          moduleTitle: mod?.title || "Unknown",
          track: mod?.track || "",
          dueDate: a.dueDate!.toISOString(),
          status: "OVERDUE" as const,
          daysUntilDue: -daysOverdue,
        };
      });

    res.json({ upcoming, overdue });
  });

  app.get("/api/reminders/summary", requireAuth, async (req, res) => {
    const orgId = req.session.orgId!;
    const allAssignments = await storage.getAssignmentsByOrg(orgId);
    const now = new Date();
    const overdueCount = allAssignments.filter((a) => a.dueDate && a.status !== "COMPLETED" && a.dueDate < now).length;
    res.json({ overdueCount });
  });

  // Exports
  app.get("/api/exports", requireRole("OWNER", "OFFICE_ADMIN", "COMPLIANCE_OFFICER"), async (req, res) => {
    const exports = await storage.getExportJobsByOrg(req.session.orgId!);
    res.json(exports);
  });

  app.post("/api/exports", requireRole("OWNER", "OFFICE_ADMIN", "COMPLIANCE_OFFICER"), async (req, res) => {
    try {
      const { dateFrom, dateTo, sections: rawSections } = req.body;
      const defaultSections = ["trainingRecords", "complianceDocuments", "certificates", "staffRoster", "policies", "acknowledgmentLogs"];
      const sections: string[] = Array.isArray(rawSections) && rawSections.length > 0 ? rawSections : defaultSections;
      const orgId = req.session.orgId!;
      const org = await storage.getOrganization(orgId);
      const staff = await storage.getUsersByOrg(orgId);
      const allModules = await storage.getAllModules();
      const assignments = sections.includes("trainingRecords") ? await storage.getAssignmentsByOrg(orgId) : [];
      const certificates = sections.includes("certificates") ? await storage.getCertificatesByOrg(orgId) : [];
      const auditEvents = await storage.getAuditEventsByOrg(orgId);
      const dateFromParsed = dateFrom ? new Date(dateFrom) : undefined;
      const dateToParsed = dateTo ? new Date(dateTo) : undefined;
      if (dateToParsed) {
        dateToParsed.setHours(23, 59, 59, 999);
      }
      const exportYear = dateFromParsed ? dateFromParsed.getFullYear() : new Date().getFullYear();
      const includeCompDocs = sections.includes("complianceDocuments");
      const allTaskInstances = includeCompDocs ? await storage.getComplianceTaskInstancesByOrg(orgId) : [];
      const taskInstances = allTaskInstances.filter(ti => {
        if (dateFromParsed && ti.dueDate && new Date(ti.dueDate) < dateFromParsed) return false;
        if (dateToParsed && ti.dueDate && new Date(ti.dueDate) > dateToParsed) return false;
        if (!ti.dueDate && ti.year !== exportYear) return false;
        return true;
      });
      const templates = includeCompDocs ? await storage.getAllComplianceTaskTemplates() : [];
      const evidenceRecords = includeCompDocs ? await storage.getEvidenceByOrg(orgId, dateFromParsed, dateToParsed) : [];

      const checklistItemMap = new Map<string, string>();
      const evidenceTaskInstanceIds = [...new Set(evidenceRecords.map(e => e.taskInstanceId))];
      for (const tiId of evidenceTaskInstanceIds) {
        const items = await storage.getChecklistItemsByInstance(tiId);
        for (const item of items) {
          checklistItemMap.set(item.id, item.label);
        }
      }

      const slugify = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
      const stripLeadingVerbs = (text: string) => {
        const verbs = ["upload", "create", "complete", "review", "prepare", "submit", "document", "assess", "conduct", "verify", "confirm", "update", "identify", "determine", "perform", "establish", "develop", "maintain", "ensure", "provide", "record", "generate", "download", "attach", "include", "list", "check"];
        const lower = text.toLowerCase().trim();
        for (const verb of verbs) {
          if (lower.startsWith(verb + " ")) {
            return text.trim().substring(verb.length + 1);
          }
          if (lower.startsWith(verb + "ed ")) {
            return text.trim().substring(verb.length + 3);
          }
        }
        return text.trim();
      };

      const taskInstanceMap = new Map<string, string>();
      for (const ti of allTaskInstances) {
        const tmpl = templates.find(t => t.id === ti.templateId);
        taskInstanceMap.set(ti.id, tmpl?.title || "unknown_task");
      }

      const evidenceFiles: Array<{ buffer: Buffer; archivePath: string }> = [];
      const usedPaths = new Set<string>();
      for (const ev of evidenceRecords) {
        const fileExists = await existsInObjectStorage(ev.filePath);
        if (fileExists) {
          const taskTitle = taskInstanceMap.get(ev.taskInstanceId) || "unknown_task";
          const taskSlug = slugify(taskTitle);
          let itemSlug = "general";
          if (ev.checklistItemId) {
            const itemLabel = checklistItemMap.get(ev.checklistItemId);
            if (itemLabel) {
              itemSlug = slugify(stripLeadingVerbs(itemLabel)) || "general";
            }
          }
          let archiveName = ev.fileName;
          let fullPath = `compliance_documents/${taskSlug}/${itemSlug}/${archiveName}`;
          if (usedPaths.has(fullPath)) {
            const ext = archiveName.includes(".") ? archiveName.substring(archiveName.lastIndexOf(".")) : "";
            const base = archiveName.includes(".") ? archiveName.substring(0, archiveName.lastIndexOf(".")) : archiveName;
            let counter = 2;
            while (usedPaths.has(`compliance_documents/${taskSlug}/${itemSlug}/${base}_${counter}${ext}`)) counter++;
            archiveName = `${base}_${counter}${ext}`;
            fullPath = `compliance_documents/${taskSlug}/${itemSlug}/${archiveName}`;
          }
          usedPaths.add(fullPath);
          const { buffer } = await downloadFromObjectStorage(ev.filePath);
          evidenceFiles.push({ buffer, archivePath: fullPath });
        }
      }

      let policiesText = "";
      const policyFiles: Array<{ name: string; content: string; buffer?: Buffer }> = [];
      if (sections.includes("policies")) {
        try {
          const compDocs = await storage.getComplianceDocsByOrg(orgId);
          const policiesData: string[] = ["OFFICE POLICIES", ""];
          for (const doc of compDocs) {
            const latestVer = await storage.getLatestComplianceDocVersion(doc.id);
            policiesData.push(`Title: ${doc.title}`);
            policiesData.push(`Category: ${doc.category}`);
            policiesData.push(`Status: ${doc.status}`);
            policiesData.push(`Latest Version: ${latestVer ? `v${latestVer.versionNumber}` : "N/A"}`);
            policiesData.push("");
            const safeTitle = doc.title.replace(/[^a-zA-Z0-9_\- ]/g, "").replace(/\s+/g, "_").substring(0, 60);
            if (latestVer?.bodyMarkdown) {
              policyFiles.push({
                name: `policies/${safeTitle}_v${latestVer.versionNumber}.md`,
                content: latestVer.bodyMarkdown,
              });
            } else if (latestVer?.fileKey && latestVer?.fileName) {
              try {
                const { buffer } = await downloadFromObjectStorage(latestVer.fileKey);
                const ext = latestVer.fileName.substring(latestVer.fileName.lastIndexOf(".")) || ".pdf";
                policyFiles.push({
                  name: `policies/${safeTitle}_v${latestVer.versionNumber}${ext}`,
                  content: buffer.toString("base64"),
                  buffer,
                });
              } catch (e) { /* file may not exist in storage */ }
            }
          }
          if (policiesData.length > 2) {
            policiesText = policiesData.join("\n");
          }
        } catch (e) { /* policies table may not exist yet */ }
      }

      let acknowledgmentCsv = "";
      if (sections.includes("acknowledgmentLogs")) {
        try {
          const acks = await storage.getDocAcknowledgementsByOrg(orgId);
          if (acks.length > 0) {
            const ackRows: string[] = [];
            for (const a of acks) {
              const ackUser = staff.find(s => s.id === a.userId);
              const userName = ackUser?.name || "Unknown User";
              const userEmail = ackUser?.email || "";
              let docTitle = "Unknown Document";
              let versionNum = "";
              try {
                const ver = await storage.getComplianceDocVersion(a.documentVersionId);
                if (ver) {
                  versionNum = `v${ver.versionNumber}`;
                  const doc = await storage.getComplianceDoc(ver.documentId);
                  if (doc) docTitle = doc.title;
                }
              } catch (e) { /* version may not exist */ }
              ackRows.push(`"${userName}","${userEmail}","${docTitle}","${versionNum}","${new Date(a.acknowledgedAt).toLocaleString()}"`);
            }
            acknowledgmentCsv = [
              "Staff Name,Email,Document Title,Version,Acknowledged At",
              ...ackRows
            ].join("\n");
          }
        } catch (e) { /* ack table may not exist yet */ }
      }

      const exportsDir = path.join(process.cwd(), "exports");
      if (!fs.existsSync(exportsDir)) fs.mkdirSync(exportsDir, { recursive: true });

      const zipFileName = `audit_pack_${orgId}_${Date.now()}.zip`;
      const zipFilePath = path.join(exportsDir, zipFileName);
      const output = fs.createWriteStream(zipFilePath);
      const archive = archiver("zip", { zlib: { level: 9 } });

      await new Promise<void>((resolve, reject) => {
        output.on("close", resolve);
        archive.on("error", reject);
        archive.pipe(output);

        const orgName = org?.name || "Organization";
        const dateRange = `${dateFrom || "Start"} to ${dateTo || "Present"}`;

        const summary = [
          `COMPLIANCE AUDIT PACK`,
          `Organization: ${orgName}`,
          `Date Range: ${dateRange}`,
          `Generated: ${new Date().toISOString()}`,
          ``,
          `=== ORGANIZATION SUMMARY ===`,
          `Name: ${orgName}`,
          `Address: ${org?.address || "N/A"}`,
          `Active Staff: ${staff.filter(s => s.isActive).length}`,
          `Total Staff: ${staff.length}`,
          ``,
          `=== STAFF ROSTER ===`,
          ...staff.map(s => `${s.name} | ${s.email} | ${s.role} | ${s.jobFunction || "N/A"} | ${s.isActive ? "Active" : "Inactive"}`),
          ``,
          `=== TRAINING ASSIGNMENTS ===`,
          `Total Assignments: ${assignments.length}`,
          `Completed: ${assignments.filter(a => a.status === "COMPLETED").length}`,
          `In Progress: ${assignments.filter(a => a.status === "IN_PROGRESS").length}`,
          `Not Started: ${assignments.filter(a => a.status === "NOT_STARTED").length}`,
          `Overdue: ${assignments.filter(a => a.status === "OVERDUE").length}`,
          ``,
          `--- Assignment Details ---`,
          ...assignments.map(a => {
            const user = staff.find(s => s.id === a.userId);
            const mod = allModules.find(m => m.id === a.moduleTemplateId);
            return `${user?.name || "Unknown"} | ${mod?.title || "Unknown Module"} | ${a.status} | Due: ${a.dueDate ? new Date(a.dueDate).toLocaleDateString() : "N/A"}`;
          }),
          ``,
          `=== CERTIFICATES ===`,
          `Total Certificates: ${certificates.length}`,
          ``,
          ...certificates.map(c => {
            const user = staff.find(s => s.id === c.userId);
            const mod = allModules.find(m => m.id === c.moduleTemplateId);
            return `${c.certificateNumber} | ${user?.name || "Unknown"} | ${mod?.title || "Unknown Module"} | ${new Date(c.issuedAt).toLocaleDateString()}`;
          }),
          ``,
          `=== COMPLIANCE TASKS (${dateFrom || exportYear} - ${dateTo || exportYear}) ===`,
          ...taskInstances.map(ti => {
            const tmpl = templates.find(t => t.id === ti.templateId);
            return `${tmpl?.title || "Unknown"} | ${ti.status} | Due: ${ti.dueDate ? new Date(ti.dueDate).toLocaleDateString() : "N/A"}`;
          }),
          ``,
          `=== EVIDENCE FILES ===`,
          `Total Evidence Documents: ${evidenceRecords.length}`,
          ``,
          ...evidenceRecords.map(e => `${e.fileName} | Uploaded: ${new Date(e.createdAt).toLocaleDateString()} | Size: ${(e.fileSize / 1024).toFixed(1)} KB`),
          ``,
          `=== AUDIT LOG (Last 100 Events) ===`,
          ...auditEvents.slice(0, 100).map(ae => `${new Date(ae.createdAt).toISOString()} | ${ae.type} | ${JSON.stringify(ae.metadata || {})}`),
        ].join("\n");

        archive.append(summary, { name: "compliance_summary.txt" });

        if (sections.includes("staffRoster")) {
          const staffCsv = [
            "Name,Email,Role,Job Function,Hire Date,Active",
            ...staff.map(s => `"${s.name}","${s.email}","${s.role}","${s.jobFunction || ""}","${s.hireDate ? new Date(s.hireDate).toLocaleDateString() : ""}","${s.isActive}"`)
          ].join("\n");
          archive.append(staffCsv, { name: "staff_roster.csv" });
        }

        if (sections.includes("trainingRecords")) {
          const trainingCsv = [
            "Staff Name,Module,Status,Due Date,Track",
            ...assignments.map(a => {
              const user = staff.find(s => s.id === a.userId);
              const mod = allModules.find(m => m.id === a.moduleTemplateId);
              return `"${user?.name || "Unknown"}","${mod?.title || "Unknown"}","${a.status}","${a.dueDate ? new Date(a.dueDate).toLocaleDateString() : ""}","${mod?.track || ""}"`;
            })
          ].join("\n");
          archive.append(trainingCsv, { name: "training_records.csv" });
        }

        if (sections.includes("certificates")) {
          const certsCsv = [
            "Certificate Number,Staff Name,Module,Issued Date",
            ...certificates.map(c => {
              const user = staff.find(s => s.id === c.userId);
              const mod = allModules.find(m => m.id === c.moduleTemplateId);
              return `"${c.certificateNumber}","${user?.name || "Unknown"}","${mod?.title || "Unknown"}","${new Date(c.issuedAt).toLocaleDateString()}"`;
            })
          ].join("\n");
          archive.append(certsCsv, { name: "certificates.csv" });
        }

        if (includeCompDocs) {
          for (const ef of evidenceFiles) {
            archive.append(ef.buffer, { name: ef.archivePath });
          }
        }

        if (policiesText) {
          archive.append(policiesText, { name: "policies_summary.txt" });
        }

        for (const pf of policyFiles) {
          archive.append(pf.buffer || pf.content, { name: pf.name });
        }

        if (acknowledgmentCsv) {
          archive.append(acknowledgmentCsv, { name: "acknowledgment_logs.csv" });
        }

        archive.finalize();
      });

      const exportJob = await storage.createExportJob({
        orgId,
        requestedByUserId: req.session.userId!,
        dateFrom: dateFrom ? new Date(dateFrom) : null,
        dateTo: dateTo ? new Date(dateTo) : null,
        status: "COMPLETED",
        zipPath: zipFileName,
      });

      await storage.createAuditEvent({
        orgId,
        actorUserId: req.session.userId!,
        type: "AUDIT_PACK_EXPORTED",
        metadata: { dateFrom, dateTo, exportId: exportJob.id, evidenceCount: evidenceRecords.length },
      });

      res.json(exportJob);
    } catch (err: any) {
      console.error("Export error:", err);
      res.status(400).json({ message: err.message });
    }
  });

  app.get("/api/exports/:exportId/download", requireRole("OWNER", "OFFICE_ADMIN", "COMPLIANCE_OFFICER"), async (req, res) => {
    try {
      const exportJob = await storage.getExportJob(req.params.exportId);
      if (!exportJob || exportJob.orgId !== req.session.orgId!) {
        return res.status(404).json({ message: "Export not found" });
      }
      if (!exportJob.zipPath) {
        return res.status(404).json({ message: "No download file available for this export" });
      }
      const zipFilePath = path.join(process.cwd(), "exports", exportJob.zipPath);
      if (!fs.existsSync(zipFilePath)) {
        return res.status(404).json({ message: "Export file no longer available" });
      }
      const org = await storage.getOrganization(req.session.orgId!);
      const orgSlug = (org?.name || "org").replace(/[^a-zA-Z0-9]/g, "_").toLowerCase();
      const downloadName = `audit_pack_${orgSlug}_${new Date(exportJob.createdAt).toISOString().split("T")[0]}.zip`;
      res.download(zipFilePath, downloadName);
    } catch (err: any) {
      res.status(400).json({ message: err.message });
    }
  });

  // Billing stub
  app.get("/api/billing", requireRole("OWNER"), async (req, res) => {
    const staff = await storage.getUsersByOrg(req.session.orgId!);
    const activeCount = staff.filter((s) => s.isActive).length;
    res.json({
      plan: "Professional",
      staffCount: activeCount,
      pricePerStaff: 12,
      totalMonthly: activeCount * 12,
    });
  });

  // Compliance Tasks
  app.get("/api/tasks", requireRole("OWNER", "OFFICE_ADMIN", "COMPLIANCE_OFFICER"), async (req, res) => {
    const orgId = req.session.orgId!;
    const year = req.query.year ? parseInt(req.query.year as string) : new Date().getFullYear();

    await ensureYearlyTaskInstances(orgId);

    const instances = await storage.getComplianceTaskInstancesByOrg(orgId, year);
    const templates = await storage.getAllComplianceTaskTemplates();
    const staff = await storage.getUsersByOrg(orgId);

    const enriched = await Promise.all(instances.map(async (inst) => {
      const template = templates.find(t => t.id === inst.templateId);
      const checklistItems = await storage.getChecklistItemsByInstance(inst.id);
      const completedBy = inst.completedByUserId ? staff.find(s => s.id === inst.completedByUserId) : null;
      const totalChecklist = checklistItems.length;
      const completedChecklist = checklistItems.filter(c => c.isCompleted).length;

      return {
        ...inst,
        title: template?.title || "Unknown",
        description: template?.description || "",
        track: template?.track || "",
        riskWeight: template?.riskWeight || 0,
        completedByName: completedBy?.name || null,
        totalChecklist,
        completedChecklist,
        dueDate: inst.dueDate ? inst.dueDate.toISOString() : null,
        completedAt: inst.completedAt ? inst.completedAt.toISOString() : null,
        createdAt: inst.createdAt.toISOString(),
        updatedAt: inst.updatedAt.toISOString(),
      };
    }));

    const total = enriched.length;
    const completed = enriched.filter(t => t.status === "COMPLETED").length;
    const overdue = enriched.filter(t => t.status === "OVERDUE").length;
    const inProgress = enriched.filter(t => t.status === "IN_PROGRESS").length;
    const notStarted = enriched.filter(t => t.status === "NOT_STARTED").length;

    res.json({
      tasks: enriched,
      summary: { total, completed, overdue, inProgress, notStarted, year },
    });
  });

  app.get("/api/tasks/:id", requireRole("OWNER", "OFFICE_ADMIN", "COMPLIANCE_OFFICER"), async (req, res) => {
    const instance = await storage.getComplianceTaskInstance(req.params.id);
    if (!instance || instance.orgId !== req.session.orgId!) {
      return res.status(404).json({ message: "Task not found" });
    }

    const template = await storage.getComplianceTaskTemplate(instance.templateId);
    const checklistItems = await storage.getChecklistItemsByInstance(instance.id);
    const evidence = await storage.getEvidenceByInstance(instance.id);
    const staff = await storage.getUsersByOrg(req.session.orgId!);

    const completedBy = instance.completedByUserId ? staff.find(s => s.id === instance.completedByUserId) : null;

    const checklistTemplates = template ? await storage.getChecklistItemTemplatesByTask(template.id) : [];
    const enrichedChecklist = await Promise.all(checklistItems.map(async (item) => {
      const itemEvidence = evidence.filter(e => e.checklistItemId === item.id);
      const completedByUser = item.completedByUserId ? staff.find(s => s.id === item.completedByUserId) : null;
      const templateItem = checklistTemplates.find(t => t.id === item.templateItemId);
      return {
        ...item,
        completedAt: item.completedAt ? item.completedAt.toISOString() : null,
        completedByName: completedByUser?.name || null,
        evidenceGuidance: templateItem?.evidenceGuidance || null,
        evidence: itemEvidence.map(e => ({
          ...e,
          createdAt: e.createdAt.toISOString(),
          uploadedByName: staff.find(s => s.id === e.uploadedByUserId)?.name || "Unknown",
        })),
      };
    }));

    const generalEvidence = evidence.filter(e => !e.checklistItemId).map(e => ({
      ...e,
      createdAt: e.createdAt.toISOString(),
      uploadedByName: staff.find(s => s.id === e.uploadedByUserId)?.name || "Unknown",
    }));

    res.json({
      ...instance,
      title: template?.title || "Unknown",
      description: template?.description || "",
      track: template?.track || "",
      riskWeight: template?.riskWeight || 0,
      completedByName: completedBy?.name || null,
      dueDate: instance.dueDate ? instance.dueDate.toISOString() : null,
      completedAt: instance.completedAt ? instance.completedAt.toISOString() : null,
      createdAt: instance.createdAt.toISOString(),
      updatedAt: instance.updatedAt.toISOString(),
      checklist: enrichedChecklist,
      generalEvidence,
    });
  });

  app.patch("/api/tasks/:id/status", requireRole("OWNER", "OFFICE_ADMIN", "COMPLIANCE_OFFICER"), async (req, res) => {
    const instance = await storage.getComplianceTaskInstance(req.params.id);
    if (!instance || instance.orgId !== req.session.orgId!) {
      return res.status(404).json({ message: "Task not found" });
    }

    const { status, notes } = req.body;
    if (!["NOT_STARTED", "IN_PROGRESS", "COMPLETED", "OVERDUE"].includes(status)) {
      return res.status(400).json({ message: "Invalid status" });
    }

    if (status === "COMPLETED") {
      const checklistItems = await storage.getChecklistItemsByInstance(instance.id);
      const evidenceRequiredItems = checklistItems.filter(c => c.requiresEvidence);
      for (const item of evidenceRequiredItems) {
        if (!item.isCompleted) {
          return res.status(400).json({ message: "All checklist items requiring evidence must be completed before marking this task as complete" });
        }
        const itemEvidence = await storage.getEvidenceByChecklistItem(item.id);
        if (itemEvidence.length === 0) {
          return res.status(400).json({ message: `Checklist item "${item.label}" requires evidence to be uploaded` });
        }
      }
      const allCompleted = checklistItems.every(c => c.isCompleted);
      if (!allCompleted) {
        return res.status(400).json({ message: "All checklist items must be completed before marking this task as complete" });
      }
    }

    const updateData: any = { status };
    if (status === "COMPLETED") {
      updateData.completedAt = new Date();
      updateData.completedByUserId = req.session.userId;
    } else {
      updateData.completedAt = null;
      updateData.completedByUserId = null;
    }
    if (notes !== undefined) updateData.notes = notes;

    const updated = await storage.updateComplianceTaskInstance(instance.id, updateData);

    const template = await storage.getComplianceTaskTemplate(instance.templateId);
    await storage.createAuditEvent({
      orgId: req.session.orgId!,
      actorUserId: req.session.userId!,
      type: "COMPLIANCE_TASK_UPDATED",
      metadata: { task: template?.title, status, year: instance.year },
    });

    res.json(updated);
  });

  app.patch("/api/tasks/:taskId/checklist/:itemId", requireRole("OWNER", "OFFICE_ADMIN", "COMPLIANCE_OFFICER"), async (req, res) => {
    const instance = await storage.getComplianceTaskInstance(req.params.taskId);
    if (!instance || instance.orgId !== req.session.orgId!) {
      return res.status(404).json({ message: "Task not found" });
    }

    const item = await storage.getChecklistItem(req.params.itemId);
    if (!item || item.taskInstanceId !== instance.id) {
      return res.status(404).json({ message: "Checklist item not found" });
    }

    const { isCompleted } = req.body;

    if (isCompleted && item.requiresEvidence) {
      const itemEvidence = await storage.getEvidenceByChecklistItem(item.id);
      if (itemEvidence.length === 0) {
        return res.status(400).json({ message: "Evidence must be uploaded before completing this item" });
      }
    }

    const updated = await storage.updateChecklistItem(item.id, {
      isCompleted: !!isCompleted,
      completedAt: isCompleted ? new Date() : null,
      completedByUserId: isCompleted ? req.session.userId! : null,
    });

    if (instance.status === "NOT_STARTED" && isCompleted) {
      await storage.updateComplianceTaskInstance(instance.id, { status: "IN_PROGRESS" });
    }

    res.json(updated);
  });

  app.post("/api/tasks/:taskId/evidence", requireRole("OWNER", "OFFICE_ADMIN", "COMPLIANCE_OFFICER"), upload.single("file"), async (req, res) => {
    try {
      const instance = await storage.getComplianceTaskInstance(req.params.taskId);
      if (!instance || instance.orgId !== req.session.orgId!) {
        return res.status(404).json({ message: "Task not found" });
      }

      if (!req.file) {
        return res.status(400).json({ message: "No file uploaded" });
      }

      const objectPath = await uploadToObjectStorage(req.file.buffer, req.file.originalname, req.file.mimetype);

      const evidence = await storage.createEvidence({
        taskInstanceId: instance.id,
        checklistItemId: req.body.checklistItemId || null,
        orgId: req.session.orgId!,
        fileName: req.file.originalname,
        filePath: objectPath,
        fileSize: req.file.size,
        mimeType: req.file.mimetype,
        uploadedByUserId: req.session.userId!,
      });

      const template = await storage.getComplianceTaskTemplate(instance.templateId);
      await storage.createAuditEvent({
        orgId: req.session.orgId!,
        actorUserId: req.session.userId!,
        type: "COMPLIANCE_EVIDENCE_UPLOADED",
        metadata: { task: template?.title, fileName: req.file.originalname },
      });

      res.json(evidence);
    } catch (err: any) {
      res.status(400).json({ message: err.message });
    }
  });

  app.put("/api/tasks/:taskId/evidence/:evidenceId", requireRole("OWNER", "OFFICE_ADMIN", "COMPLIANCE_OFFICER"), upload.single("file"), async (req, res) => {
    try {
      const instance = await storage.getComplianceTaskInstance(req.params.taskId);
      if (!instance || instance.orgId !== req.session.orgId!) {
        return res.status(404).json({ message: "Task not found" });
      }

      const evidence = await storage.getEvidence(req.params.evidenceId);
      if (!evidence || evidence.taskInstanceId !== instance.id) {
        return res.status(404).json({ message: "Evidence not found" });
      }

      if (!req.file) {
        return res.status(400).json({ message: "No file uploaded" });
      }

      await deleteFromObjectStorage(evidence.filePath);

      const objectPath = await uploadToObjectStorage(req.file.buffer, req.file.originalname, req.file.mimetype);

      const updated = await storage.updateEvidence(evidence.id, {
        fileName: req.file.originalname,
        filePath: objectPath,
        fileSize: req.file.size,
        mimeType: req.file.mimetype,
        uploadedByUserId: req.session.userId!,
        createdAt: new Date(),
      });

      const template = await storage.getComplianceTaskTemplate(instance.templateId);
      await storage.createAuditEvent({
        orgId: req.session.orgId!,
        actorUserId: req.session.userId!,
        type: "COMPLIANCE_EVIDENCE_REUPLOADED",
        metadata: { task: template?.title, oldFileName: evidence.fileName, newFileName: req.file.originalname },
      });

      res.json(updated);
    } catch (err: any) {
      res.status(400).json({ message: err.message });
    }
  });

  app.get("/api/tasks/:taskId/evidence-status", requireAuth, async (req, res) => {
    const instance = await storage.getComplianceTaskInstance(req.params.taskId);
    if (!instance || instance.orgId !== req.session.orgId!) {
      return res.status(404).json({ message: "Task not found" });
    }
    const allEvidence = await storage.getEvidenceByInstance(instance.id);
    const statuses: Record<string, boolean> = {};
    for (const ev of allEvidence) {
      statuses[ev.id] = await existsInObjectStorage(ev.filePath);
    }
    res.json(statuses);
  });

  app.delete("/api/tasks/:taskId/evidence/:evidenceId", requireRole("OWNER", "OFFICE_ADMIN", "COMPLIANCE_OFFICER"), async (req, res) => {
    const instance = await storage.getComplianceTaskInstance(req.params.taskId);
    if (!instance || instance.orgId !== req.session.orgId!) {
      return res.status(404).json({ message: "Task not found" });
    }

    const evidence = await storage.getEvidence(req.params.evidenceId);
    if (!evidence || evidence.taskInstanceId !== instance.id) {
      return res.status(404).json({ message: "Evidence not found" });
    }

    await deleteFromObjectStorage(evidence.filePath);
    await storage.deleteEvidence(evidence.id);

    await storage.createAuditEvent({
      orgId: req.session.orgId!,
      actorUserId: req.session.userId!,
      type: "COMPLIANCE_EVIDENCE_DELETED",
      metadata: { fileName: evidence.fileName },
    });

    res.json({ success: true });
  });

  app.get("/api/evidence/:evidenceId/download", requireAuth, async (req, res) => {
    try {
      const evidence = await storage.getEvidence(req.params.evidenceId);
      if (!evidence || evidence.orgId !== req.session.orgId!) {
        return res.status(404).json({ message: "Evidence not found" });
      }
      const { buffer, contentType } = await downloadFromObjectStorage(evidence.filePath);
      res.set({
        "Content-Type": contentType,
        "Content-Disposition": `attachment; filename="${encodeURIComponent(evidence.fileName)}"`,
      });
      res.send(buffer);
    } catch (err) {
      res.status(404).json({ message: "File not found" });
    }
  });

  app.get("/api/uploads/:filename", requireAuth, async (_req, res) => {
    res.status(404).json({ message: "File not found. Evidence files have been migrated to cloud storage." });
  });

  // =============================================
  // PLATFORM ADMIN ROUTES
  // =============================================

  app.get("/api/admin/overview", requirePlatformAdmin, async (_req, res) => {
    const allOrgs = await storage.getAllOrganizations();
    const activeCount = allOrgs.filter(o => o.status === "ACTIVE").length;
    const suspendedCount = allOrgs.filter(o => o.status === "SUSPENDED").length;
    const closedCount = allOrgs.filter(o => o.status === "CLOSED").length;
    res.json({ totalOrgs: allOrgs.length, activeCount, suspendedCount, closedCount });
  });

  app.get("/api/admin/tenants", requirePlatformAdmin, async (_req, res) => {
    const allOrgs = await storage.getAllOrganizations();
    const tenantsWithStats = await Promise.all(allOrgs.map(async (org) => {
      const orgUsers = await storage.getUsersByOrg(org.id);
      const activeStaff = orgUsers.filter(u => u.isActive).length;
      const owner = orgUsers.find(u => u.role === "OWNER");
      const auditEvents = await storage.getAuditEventsByOrg(org.id);
      const lastActivity = auditEvents.length > 0 ? auditEvents[0].createdAt : org.createdAt;
      return {
        ...org,
        staffCount: activeStaff,
        totalUsers: orgUsers.length,
        ownerEmail: owner?.email || "N/A",
        ownerName: owner?.name || "N/A",
        lastActivity,
      };
    }));
    res.json(tenantsWithStats);
  });

  app.get("/api/admin/tenants/:orgId", requirePlatformAdmin, async (req, res) => {
    const org = await storage.getOrganization(req.params.orgId);
    if (!org) return res.status(404).json({ message: "Organization not found" });

    const orgUsers = await storage.getUsersByOrg(org.id);
    const assignments = await storage.getAssignmentsByOrg(org.id);
    const certificates = await storage.getCertificatesByOrg(org.id);
    const auditEvents = await storage.getAuditEventsByOrg(org.id);
    const exports = await storage.getExportJobsByOrg(org.id);
    const deletionReqs = await storage.getDeletionRequestsByOrg(org.id);

    res.json({
      org,
      stats: {
        totalUsers: orgUsers.length,
        activeUsers: orgUsers.filter(u => u.isActive).length,
        totalAssignments: assignments.length,
        completedAssignments: assignments.filter(a => a.status === "COMPLETED").length,
        totalCertificates: certificates.length,
        totalAuditEvents: auditEvents.length,
        lastExportDate: exports.length > 0 ? exports[0].createdAt : null,
      },
      users: orgUsers.map(({ passwordHash, ...u }) => u),
      recentAuditEvents: auditEvents.slice(0, 20),
      deletionRequests: deletionReqs,
    });
  });

  app.post("/api/admin/tenants/:orgId/suspend", requirePlatformAdmin, async (req, res) => {
    try {
      const { reason } = suspendTenantSchema.parse(req.body);
      const org = await storage.getOrganization(req.params.orgId);
      if (!org) return res.status(404).json({ message: "Organization not found" });
      if (org.status === "CLOSED") return res.status(400).json({ message: "Cannot suspend a closed organization" });

      await storage.updateOrganization(org.id, {
        status: "SUSPENDED",
        sessionVersion: (org.sessionVersion || 1) + 1,
        suspendedAt: new Date(),
      } as any);

      await storage.createAuditEvent({
        orgId: org.id,
        actorUserId: req.session.userId!,
        type: "PLATFORM_TENANT_SUSPEND",
        metadata: { reason: reason || "No reason provided" },
      });

      res.json({ success: true });
    } catch (err: any) {
      res.status(400).json({ message: err.message });
    }
  });

  app.post("/api/admin/tenants/:orgId/unsuspend", requirePlatformAdmin, async (req, res) => {
    try {
      const org = await storage.getOrganization(req.params.orgId);
      if (!org) return res.status(404).json({ message: "Organization not found" });
      if (org.status !== "SUSPENDED") return res.status(400).json({ message: "Organization is not suspended" });

      await storage.updateOrganization(org.id, {
        status: "ACTIVE",
        sessionVersion: (org.sessionVersion || 1) + 1,
        suspendedAt: null,
      } as any);

      await storage.createAuditEvent({
        orgId: org.id,
        actorUserId: req.session.userId!,
        type: "PLATFORM_TENANT_UNSUSPEND",
        metadata: {},
      });

      res.json({ success: true });
    } catch (err: any) {
      res.status(400).json({ message: err.message });
    }
  });

  app.post("/api/admin/tenants/:orgId/close", requirePlatformAdmin, async (req, res) => {
    try {
      const org = await storage.getOrganization(req.params.orgId);
      if (!org) return res.status(404).json({ message: "Organization not found" });
      if (org.status === "CLOSED") return res.status(400).json({ message: "Organization is already closed" });

      await storage.updateOrganization(org.id, {
        status: "CLOSED",
        sessionVersion: (org.sessionVersion || 1) + 1,
        closedAt: new Date(),
      } as any);

      await storage.deactivateOrgUsers(org.id);

      await storage.createAuditEvent({
        orgId: org.id,
        actorUserId: req.session.userId!,
        type: "PLATFORM_TENANT_CLOSE",
        metadata: { reason: req.body.reason || "Closed by platform admin" },
      });

      res.json({ success: true });
    } catch (err: any) {
      res.status(400).json({ message: err.message });
    }
  });

  // =============================================
  // OWNER ORG CLOSE ROUTES
  // =============================================

  app.post("/api/org/close", requireRole("OWNER"), async (req, res) => {
    try {
      const data = closeOrgSchema.parse(req.body);
      const org = await storage.getOrganization(req.session.orgId!);
      if (!org) return res.status(404).json({ message: "Organization not found" });

      if (data.confirmName !== org.name) {
        return res.status(400).json({ message: "Organization name does not match" });
      }

      const user = await storage.getUser(req.session.userId!);
      if (!user) return res.status(401).json({ message: "Unauthorized" });
      const validPw = await bcrypt.compare(data.password, user.passwordHash);
      if (!validPw) return res.status(400).json({ message: "Password is incorrect" });

      await storage.updateOrganization(org.id, {
        status: "CLOSED",
        sessionVersion: (org.sessionVersion || 1) + 1,
        closedAt: new Date(),
      } as any);

      await storage.deactivateOrgUsers(org.id);

      await storage.createAuditEvent({
        orgId: org.id,
        actorUserId: req.session.userId!,
        type: "ORGANIZATION_CLOSED",
        metadata: { closedBy: user.name },
      });

      req.session.destroy(() => {});
      res.json({ success: true });
    } catch (err: any) {
      res.status(400).json({ message: err.message });
    }
  });

  app.post("/api/org/request-deletion", requireRole("OWNER"), async (req, res) => {
    try {
      const { reason } = deletionRequestSchema.parse(req.body);
      await storage.createDeletionRequest({
        orgId: req.session.orgId!,
        requestedByUserId: req.session.userId!,
        reason: reason || null,
        status: "PENDING",
      });

      await storage.createAuditEvent({
        orgId: req.session.orgId!,
        actorUserId: req.session.userId!,
        type: "DELETION_REQUESTED",
        metadata: { reason },
      });

      res.json({ success: true });
    } catch (err: any) {
      res.status(400).json({ message: err.message });
    }
  });

  app.post("/api/org/export-final-audit-pack", requireRole("OWNER"), async (req, res) => {
    try {
      const exportJob = await storage.createExportJob({
        orgId: req.session.orgId!,
        requestedByUserId: req.session.userId!,
        status: "COMPLETED",
        dateFrom: null,
        dateTo: null,
      });

      await storage.createAuditEvent({
        orgId: req.session.orgId!,
        actorUserId: req.session.userId!,
        type: "FINAL_AUDIT_PACK_EXPORTED",
        metadata: { exportId: exportJob.id },
      });

      res.json({ success: true, exportId: exportJob.id });
    } catch (err: any) {
      res.status(400).json({ message: err.message });
    }
  });

  // ========== A) PLATFORM ADMIN - POLICY TEMPLATES ==========

  app.get("/api/admin/policy-templates", requirePlatformAdmin, async (req, res) => {
    try {
      const templates = await storage.getAllPolicyTemplates();
      const result = await Promise.all(templates.map(async (t) => {
        const latestVersion = await storage.getLatestPolicyTemplateVersion(t.id);
        return { ...t, latestVersion: latestVersion || null };
      }));
      res.json(result);
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.post("/api/admin/policy-templates", requirePlatformAdmin, async (req, res) => {
    try {
      const { title, category, description, bodyMarkdown } = req.body;
      if (!title || !category) {
        return res.status(400).json({ message: "title and category are required" });
      }
      const template = await storage.createPolicyTemplate({
        title,
        category,
        description: description || null,
        status: "ACTIVE",
        createdByUserId: req.session.userId!,
      });
      const version = await storage.createPolicyTemplateVersion({
        templateId: template.id,
        versionNumber: 1,
        bodyMarkdown: bodyMarkdown || null,
        createdByUserId: req.session.userId!,
      });
      await storage.createAuditEvent({
        orgId: req.session.orgId || "PLATFORM",
        actorUserId: req.session.userId!,
        type: "POLICY_TEMPLATE_CREATED",
        metadata: { templateId: template.id, title },
      });
      res.json({ ...template, versions: [version] });
    } catch (err: any) {
      res.status(400).json({ message: err.message });
    }
  });

  app.get("/api/admin/policy-templates/:id", requirePlatformAdmin, async (req, res) => {
    try {
      const template = await storage.getPolicyTemplate(req.params.id);
      if (!template) return res.status(404).json({ message: "Template not found" });
      const versions = await storage.getPolicyTemplateVersionsByTemplate(template.id);
      res.json({ ...template, versions });
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.patch("/api/admin/policy-templates/:id", requirePlatformAdmin, async (req, res) => {
    try {
      const template = await storage.getPolicyTemplate(req.params.id);
      if (!template) return res.status(404).json({ message: "Template not found" });
      const { title, description, status } = req.body;
      const updates: any = {};
      if (title !== undefined) updates.title = title;
      if (description !== undefined) updates.description = description;
      if (status !== undefined) updates.status = status;
      const updated = await storage.updatePolicyTemplate(template.id, updates);
      await storage.createAuditEvent({
        orgId: req.session.orgId || "PLATFORM",
        actorUserId: req.session.userId!,
        type: "POLICY_TEMPLATE_UPDATED",
        metadata: { templateId: template.id, updates },
      });
      res.json(updated);
    } catch (err: any) {
      res.status(400).json({ message: err.message });
    }
  });

  app.post("/api/admin/policy-templates/:id/versions", requirePlatformAdmin, async (req, res) => {
    try {
      const template = await storage.getPolicyTemplate(req.params.id);
      if (!template) return res.status(404).json({ message: "Template not found" });
      const existingVersions = await storage.getPolicyTemplateVersionsByTemplate(template.id);
      const nextVersion = existingVersions.length + 1;
      const { bodyMarkdown } = req.body;
      const version = await storage.createPolicyTemplateVersion({
        templateId: template.id,
        versionNumber: nextVersion,
        bodyMarkdown: bodyMarkdown || null,
        createdByUserId: req.session.userId!,
      });
      res.json(version);
    } catch (err: any) {
      res.status(400).json({ message: err.message });
    }
  });

  app.post("/api/admin/policy-templates/:id/versions/upload", requirePlatformAdmin, upload.single("file"), async (req, res) => {
    try {
      const template = await storage.getPolicyTemplate(req.params.id);
      if (!template) return res.status(404).json({ message: "Template not found" });
      if (!req.file) return res.status(400).json({ message: "No file uploaded" });
      const existingVersions = await storage.getPolicyTemplateVersionsByTemplate(template.id);
      const nextVersion = existingVersions.length + 1;
      const objectPath = await uploadToObjectStorage(req.file.buffer, req.file.originalname, req.file.mimetype);
      const version = await storage.createPolicyTemplateVersion({
        templateId: template.id,
        versionNumber: nextVersion,
        fileKey: objectPath,
        fileName: req.file.originalname,
        fileMimeType: req.file.mimetype,
        fileSize: req.file.size,
        createdByUserId: req.session.userId!,
      });
      res.json(version);
    } catch (err: any) {
      res.status(400).json({ message: err.message });
    }
  });

  // ========== B) TENANT - COMPLIANCE DOCUMENTS ==========

  app.get("/api/compliance-docs", requireAuth, checkOrgStatus, async (req, res) => {
    try {
      const docs = await storage.getComplianceDocsByOrg(req.session.orgId!);
      res.json(docs);
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.post("/api/compliance-docs", requireRole("OWNER", "OFFICE_ADMIN", "COMPLIANCE_OFFICER"), checkOrgStatus, async (req, res) => {
    try {
      const { title, category, description } = req.body;
      if (!title || !category) {
        return res.status(400).json({ message: "title and category are required" });
      }
      const matchedReq = MINIMUM_REQUIRED_POLICIES.find(r => r.key === category);
      const doc = await storage.createComplianceDoc({
        orgId: req.session.orgId!,
        title,
        category,
        description: description || null,
        requirementKey: matchedReq ? matchedReq.key : null,
        status: "DRAFT",
        createdByUserId: req.session.userId!,
      });
      const version = await storage.createComplianceDocVersion({
        documentId: doc.id,
        versionNumber: 1,
        createdByUserId: req.session.userId!,
      });
      await storage.createAuditEvent({
        orgId: req.session.orgId!,
        actorUserId: req.session.userId!,
        type: "COMPLIANCE_DOC_CREATED",
        metadata: { documentId: doc.id, title },
      });
      res.json({ ...doc, versions: [version] });
    } catch (err: any) {
      res.status(400).json({ message: err.message });
    }
  });

  app.get("/api/compliance-docs/:id", requireAuth, checkOrgStatus, async (req, res) => {
    try {
      const doc = await storage.getComplianceDoc(req.params.id);
      if (!doc || doc.orgId !== req.session.orgId) {
        return res.status(404).json({ message: "Document not found" });
      }
      const versions = await storage.getComplianceDocVersionsByDoc(doc.id);
      res.json({ ...doc, versions });
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.patch("/api/compliance-docs/:id", requireRole("OWNER", "OFFICE_ADMIN", "COMPLIANCE_OFFICER"), checkOrgStatus, async (req, res) => {
    try {
      const doc = await storage.getComplianceDoc(req.params.id);
      if (!doc || doc.orgId !== req.session.orgId) {
        return res.status(404).json({ message: "Document not found" });
      }
      const { title, description, status, category, requirementKey, requireAnnualAck, assignOnHire } = req.body;
      const updates: any = {};
      if (title !== undefined) updates.title = title;
      if (description !== undefined) updates.description = description;
      if (status !== undefined) updates.status = status;
      if (category !== undefined) updates.category = category;
      if (requirementKey !== undefined) updates.requirementKey = requirementKey;
      if (requireAnnualAck !== undefined) updates.requireAnnualAck = requireAnnualAck;
      if (assignOnHire !== undefined) updates.assignOnHire = assignOnHire;
      const updated = await storage.updateComplianceDoc(doc.id, updates);
      res.json(updated);
    } catch (err: any) {
      res.status(400).json({ message: err.message });
    }
  });

  app.post("/api/compliance-docs/:id/versions", requireRole("OWNER", "OFFICE_ADMIN", "COMPLIANCE_OFFICER"), checkOrgStatus, async (req, res) => {
    try {
      const doc = await storage.getComplianceDoc(req.params.id);
      if (!doc || doc.orgId !== req.session.orgId) {
        return res.status(404).json({ message: "Document not found" });
      }
      const existingVersions = await storage.getComplianceDocVersionsByDoc(doc.id);
      const nextVersion = existingVersions.length + 1;
      const { bodyMarkdown } = req.body;
      const version = await storage.createComplianceDocVersion({
        documentId: doc.id,
        versionNumber: nextVersion,
        bodyMarkdown: bodyMarkdown || null,
        createdByUserId: req.session.userId!,
      });
      await storage.createAuditEvent({
        orgId: req.session.orgId!,
        actorUserId: req.session.userId!,
        type: "COMPLIANCE_DOC_VERSION_CREATED",
        metadata: { documentId: doc.id, versionId: version.id, versionNumber: nextVersion },
      });
      res.json(version);
    } catch (err: any) {
      res.status(400).json({ message: err.message });
    }
  });

  app.post("/api/compliance-docs/:id/versions/upload", requireRole("OWNER", "OFFICE_ADMIN", "COMPLIANCE_OFFICER"), upload.single("file"), checkOrgStatus, async (req, res) => {
    try {
      const doc = await storage.getComplianceDoc(req.params.id);
      if (!doc || doc.orgId !== req.session.orgId) {
        return res.status(404).json({ message: "Document not found" });
      }
      if (!req.file) return res.status(400).json({ message: "No file uploaded" });
      const existingVersions = await storage.getComplianceDocVersionsByDoc(doc.id);
      const nextVersion = existingVersions.length + 1;
      const objectPath = await uploadToObjectStorage(req.file.buffer, req.file.originalname, req.file.mimetype);
      const version = await storage.createComplianceDocVersion({
        documentId: doc.id,
        versionNumber: nextVersion,
        fileKey: objectPath,
        fileName: req.file.originalname,
        fileMimeType: req.file.mimetype,
        fileSize: req.file.size,
        createdByUserId: req.session.userId!,
      });
      await storage.createAuditEvent({
        orgId: req.session.orgId!,
        actorUserId: req.session.userId!,
        type: "COMPLIANCE_DOC_VERSION_CREATED",
        metadata: { documentId: doc.id, versionId: version.id, versionNumber: nextVersion, fileName: req.file.originalname },
      });
      res.json(version);
    } catch (err: any) {
      res.status(400).json({ message: err.message });
    }
  });

  app.patch("/api/compliance-doc-versions/:id/publish", requireRole("OWNER", "OFFICE_ADMIN", "COMPLIANCE_OFFICER"), checkOrgStatus, async (req, res) => {
    try {
      const version = await storage.getComplianceDocVersion(req.params.id);
      if (!version) return res.status(404).json({ message: "Version not found" });
      const doc = await storage.getComplianceDoc(version.documentId);
      if (!doc || doc.orgId !== req.session.orgId) {
        return res.status(404).json({ message: "Document not found" });
      }
      const updated = await storage.updateComplianceDocVersion(version.id, { publishedAt: new Date() } as any);
      await storage.updateComplianceDoc(doc.id, { status: "PUBLISHED" } as any);
      await storage.createAuditEvent({
        orgId: req.session.orgId!,
        actorUserId: req.session.userId!,
        type: "COMPLIANCE_DOC_VERSION_PUBLISHED",
        metadata: { documentId: doc.id, versionId: version.id },
      });
      res.json(updated);
    } catch (err: any) {
      res.status(400).json({ message: err.message });
    }
  });

  app.delete("/api/compliance-doc-versions/:id", requireRole("OWNER", "OFFICE_ADMIN", "COMPLIANCE_OFFICER"), checkOrgStatus, async (req, res) => {
    try {
      const version = await storage.getComplianceDocVersion(req.params.id);
      if (!version) return res.status(404).json({ message: "Version not found" });
      const doc = await storage.getComplianceDoc(version.documentId);
      if (!doc || doc.orgId !== req.session.orgId) {
        return res.status(404).json({ message: "Document not found" });
      }
      const allVersions = await storage.getComplianceDocVersionsByDoc(doc.id);
      if (allVersions.length <= 1) {
        return res.status(400).json({ message: "Cannot delete the only version of a document. Delete the entire document instead." });
      }
      const assignments = await storage.getDocAckAssignmentsByVersion(version.id);
      if (assignments.length > 0) {
        return res.status(400).json({ message: "Cannot delete a version that has been assigned to users. Remove assignments first." });
      }
      const acknowledgements = await storage.getDocAcknowledgementsByVersion(version.id);
      if (acknowledgements.length > 0) {
        return res.status(400).json({ message: "Cannot delete a version that has acknowledgements." });
      }
      if (version.fileKey) {
        try {
          await deleteFromObjectStorage(version.fileKey);
        } catch {}
      }
      await storage.deleteComplianceDocVersion(version.id);
      await storage.createAuditEvent({
        orgId: req.session.orgId!,
        actorUserId: req.session.userId!,
        type: "COMPLIANCE_DOC_VERSION_DELETED",
        metadata: { documentId: doc.id, versionNumber: version.versionNumber },
      });
      res.json({ success: true });
    } catch (err: any) {
      res.status(400).json({ message: err.message });
    }
  });

  app.get("/api/compliance-doc-versions/:id/download", requireAuth, checkOrgStatus, async (req, res) => {
    try {
      const version = await storage.getComplianceDocVersion(req.params.id);
      if (!version) return res.status(404).json({ message: "Version not found" });
      const doc = await storage.getComplianceDoc(version.documentId);
      if (!doc || doc.orgId !== req.session.orgId) {
        return res.status(404).json({ message: "Document not found" });
      }
      if (!version.fileKey) {
        return res.status(404).json({ message: "No file attached to this version" });
      }
      const { buffer, contentType } = await downloadFromObjectStorage(version.fileKey);
      res.setHeader("Content-Type", contentType);
      res.setHeader("Content-Disposition", `attachment; filename="${version.fileName || 'download'}"`);
      res.send(buffer);
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  // ========== C) TENANT - VIEW PLATFORM TEMPLATES ==========

  app.get("/api/policy-templates", requireAuth, checkOrgStatus, async (req, res) => {
    try {
      const templates = await storage.getActivePolicyTemplates();
      const result = await Promise.all(templates.map(async (t) => {
        const latestVersion = await storage.getLatestPolicyTemplateVersion(t.id);
        return { ...t, latestVersion: latestVersion || null };
      }));
      res.json(result);
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.get("/api/policy-templates/:id", requireAuth, checkOrgStatus, async (req, res) => {
    try {
      const template = await storage.getPolicyTemplate(req.params.id);
      if (!template || template.status !== "ACTIVE") {
        return res.status(404).json({ message: "Template not found" });
      }
      const latestVersion = await storage.getLatestPolicyTemplateVersion(template.id);
      res.json({ ...template, latestVersion: latestVersion || null });
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.post("/api/policy-templates/:id/import", requireRole("OWNER", "OFFICE_ADMIN", "COMPLIANCE_OFFICER"), checkOrgStatus, async (req, res) => {
    try {
      const template = await storage.getPolicyTemplate(req.params.id);
      if (!template || template.status !== "ACTIVE") {
        return res.status(404).json({ message: "Template not found" });
      }
      const latestVersion = await storage.getLatestPolicyTemplateVersion(template.id);
      const doc = await storage.createComplianceDoc({
        orgId: req.session.orgId!,
        title: template.title,
        category: template.category,
        description: template.description || null,
        requirementKey: template.requirementKey || null,
        status: "DRAFT",
        sourceTemplateId: template.id,
        sourceTemplateVersionId: latestVersion?.id || null,
        createdByUserId: req.session.userId!,
      });
      const version = await storage.createComplianceDocVersion({
        documentId: doc.id,
        versionNumber: 1,
        bodyMarkdown: latestVersion?.bodyMarkdown || null,
        createdByUserId: req.session.userId!,
      });
      await storage.createAuditEvent({
        orgId: req.session.orgId!,
        actorUserId: req.session.userId!,
        type: "COMPLIANCE_DOC_CREATED",
        metadata: { documentId: doc.id, title: template.title, importedFromTemplateId: template.id },
      });
      res.json({ ...doc, versions: [version] });
    } catch (err: any) {
      res.status(400).json({ message: err.message });
    }
  });

  // ========== D) ACKNOWLEDGMENT ROUTES ==========

  app.post("/api/compliance-doc-versions/:id/assign", requireRole("OWNER", "OFFICE_ADMIN", "COMPLIANCE_OFFICER"), checkOrgStatus, async (req, res) => {
    try {
      const version = await storage.getComplianceDocVersion(req.params.id);
      if (!version) return res.status(404).json({ message: "Version not found" });
      const doc = await storage.getComplianceDoc(version.documentId);
      if (!doc || doc.orgId !== req.session.orgId) {
        return res.status(404).json({ message: "Document not found" });
      }
      const { userIds, role, roles, dueAt, entireOffice } = req.body;
      const parsedDueAt = dueAt ? new Date(dueAt) : null;
      let targetUserIds: string[] = [];
      if (entireOffice) {
        const orgUsers = await storage.getUsersByOrg(req.session.orgId!);
        targetUserIds = orgUsers.filter((u) => u.isActive).map((u) => u.id);
      } else if (roles && Array.isArray(roles) && roles.length > 0) {
        const orgUsers = await storage.getUsersByOrg(req.session.orgId!);
        targetUserIds = orgUsers
          .filter((u) => u.isActive && roles.includes(u.role))
          .map((u) => u.id);
      } else if (userIds && Array.isArray(userIds)) {
        targetUserIds = userIds;
      } else if (role) {
        const orgUsers = await storage.getUsersByOrg(req.session.orgId!);
        targetUserIds = orgUsers
          .filter((u) => u.isActive && u.role === role)
          .map((u) => u.id);
      } else {
        return res.status(400).json({ message: "userIds, roles, role, or entireOffice is required" });
      }
      const created: any[] = [];
      for (const uid of targetUserIds) {
        const existing = await storage.getDocAckAssignmentByUserAndVersion(uid, version.id);
        if (existing) continue;
        const assignment = await storage.createDocAckAssignment({
          orgId: req.session.orgId!,
          documentVersionId: version.id,
          assignedToUserId: uid,
          assignedByUserId: req.session.userId!,
          dueAt: parsedDueAt,
          status: "ASSIGNED",
        });
        created.push(assignment);
      }
      await storage.createAuditEvent({
        orgId: req.session.orgId!,
        actorUserId: req.session.userId!,
        type: "DOC_ACK_ASSIGNED",
        metadata: { documentId: doc.id, versionId: version.id, assignedCount: created.length },
      });
      for (const assignment of created) {
        try {
          const assignedUser = await storage.getUser(assignment.assignedToUserId);
          if (assignedUser?.email) {
            await emailService.sendDocAssignedEmail(
              assignedUser.email,
              assignedUser.name,
              doc.title,
              parsedDueAt
            );
          }
        } catch (emailErr) {
          console.error("Failed to send doc assignment email:", emailErr);
        }
      }
      res.json({ assigned: created.length, assignments: created });
    } catch (err: any) {
      res.status(400).json({ message: err.message });
    }
  });

  app.get("/api/compliance-doc-versions/:id/assignments", requireAuth, checkOrgStatus, async (req, res) => {
    try {
      const version = await storage.getComplianceDocVersion(req.params.id);
      if (!version) return res.status(404).json({ message: "Version not found" });
      const doc = await storage.getComplianceDoc(version.documentId);
      if (!doc || doc.orgId !== req.session.orgId) {
        return res.status(404).json({ message: "Document not found" });
      }
      const assignments = await storage.getDocAckAssignmentsByVersion(version.id);
      const enriched = await Promise.all(assignments.map(async (a) => {
        const user = await storage.getUser(a.assignedToUserId);
        return { ...a, assignedToName: user?.name || user?.email || a.assignedToUserId };
      }));
      res.json(enriched);
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.get("/api/doc-assignments/ack-tracker", requireRole("OWNER", "OFFICE_ADMIN", "COMPLIANCE_OFFICER"), checkOrgStatus, async (req, res) => {
    try {
      const orgId = req.session.orgId!;
      const staff = await storage.getUsersByOrg(orgId);
      const activeStaff = staff.filter(s => s.isActive);
      const allAssignments = await storage.getDocAckAssignmentsByOrg(orgId);
      const docs = await storage.getComplianceDocsByOrg(orgId);
      const docMap = new Map(docs.map(d => [d.id, d]));

      const allVersions: any[] = [];
      for (const doc of docs) {
        const versions = await storage.getComplianceDocVersionsByDoc(doc.id);
        for (const v of versions) {
          allVersions.push({ ...v, documentTitle: doc.title, documentCategory: doc.category });
        }
      }
      const versionMap = new Map(allVersions.map(v => [v.id, v]));

      const now = new Date();
      const tracker = activeStaff.map(member => {
        const userAssignments = allAssignments.filter(a => a.assignedToUserId === member.id);
        const pending = userAssignments.filter(a => a.status !== "ACKNOWLEDGED");
        const overdue = pending.filter(a => a.dueAt && new Date(a.dueAt) < now);
        const acknowledged = userAssignments.filter(a => a.status === "ACKNOWLEDGED");

        const pendingDocs = pending.map(a => {
          const version = versionMap.get(a.documentVersionId);
          return {
            assignmentId: a.id,
            documentVersionId: a.documentVersionId,
            documentTitle: version?.documentTitle || "Unknown",
            documentCategory: version?.documentCategory || "",
            versionNumber: version?.versionNumber ?? 0,
            status: a.status,
            dueAt: a.dueAt ? (a.dueAt as Date).toISOString() : null,
            isOverdue: !!(a.dueAt && new Date(a.dueAt) < now),
          };
        });

        return {
          userId: member.id,
          userName: `${member.firstName || ""} ${member.lastName || ""}`.trim() || member.email,
          email: member.email,
          role: member.role,
          jobFunction: member.jobFunction || null,
          totalAssigned: userAssignments.length,
          acknowledgedCount: acknowledged.length,
          pendingCount: pending.length,
          overdueCount: overdue.length,
          pendingDocs,
        };
      });

      const staffWithPending = tracker.filter(t => t.pendingCount > 0);
      staffWithPending.sort((a, b) => b.overdueCount - a.overdueCount || b.pendingCount - a.pendingCount);

      const totalPending = staffWithPending.reduce((sum, t) => sum + t.pendingCount, 0);
      const totalOverdue = staffWithPending.reduce((sum, t) => sum + t.overdueCount, 0);

      res.json({
        tracker: staffWithPending,
        allStaff: tracker,
        summary: {
          totalStaff: activeStaff.length,
          staffWithPending: staffWithPending.length,
          totalPending,
          totalOverdue,
        },
      });
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.get("/api/doc-assignments/user/:userId", requireAuth, checkOrgStatus, async (req, res) => {
    try {
      const targetUser = await storage.getUser(req.params.userId);
      if (!targetUser || targetUser.orgId !== req.session.orgId) {
        return res.status(404).json({ message: "User not found" });
      }
      const assignments = await storage.getDocAckAssignmentsByUser(req.params.userId);
      const enriched = await Promise.all(assignments.map(async (a) => {
        const version = await storage.getComplianceDocVersion(a.documentVersionId);
        let documentTitle: string | undefined;
        let versionNumber: number | undefined;
        if (version) {
          versionNumber = version.versionNumber;
          const doc = await storage.getComplianceDoc(version.documentId);
          if (doc) {
            documentTitle = doc.title;
          }
        }
        return { ...a, documentTitle, versionNumber };
      }));
      res.json(enriched);
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.get("/api/doc-assignments/mine", requireAuth, checkOrgStatus, async (req, res) => {
    try {
      const assignments = await storage.getDocAckAssignmentsByUser(req.session.userId!);
      const enriched = await Promise.all(assignments.map(async (a) => {
        const version = await storage.getComplianceDocVersion(a.documentVersionId);
        let documentId: string | undefined;
        let documentTitle: string | undefined;
        let versionNumber: number | undefined;
        let category: string | undefined;
        if (version) {
          documentId = version.documentId;
          versionNumber = version.versionNumber;
          const doc = await storage.getComplianceDoc(version.documentId);
          if (doc) {
            documentTitle = doc.title;
            category = doc.category;
          }
        }
        return { ...a, documentId, documentTitle, versionNumber, category };
      }));
      res.json(enriched);
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.post("/api/doc-assignments/check-annual-reack", requireAuth, checkOrgStatus, async (req, res) => {
    try {
      const userId = req.session.userId!;
      const orgId = req.session.orgId!;
      const currentYear = new Date().getFullYear();
      const assignments = await storage.getDocAckAssignmentsByUser(userId);
      let created = 0;

      const pendingDocIds = new Set<string>();
      for (const a of assignments) {
        if (a.status !== "ACKNOWLEDGED") {
          const version = await storage.getComplianceDocVersion(a.documentVersionId);
          if (version) pendingDocIds.add(version.documentId);
        }
      }

      for (const a of assignments) {
        if (a.status !== "ACKNOWLEDGED") continue;
        const version = await storage.getComplianceDocVersion(a.documentVersionId);
        if (!version) continue;
        const doc = await storage.getComplianceDoc(version.documentId);
        if (!doc || !doc.requireAnnualAck || doc.status !== "PUBLISHED") continue;
        if (pendingDocIds.has(doc.id)) continue;

        const ack = await storage.getDocAcknowledgementByUserAndVersion(userId, a.documentVersionId);
        const ackYear = ack?.acknowledgedAt ? new Date(ack.acknowledgedAt).getFullYear() : 0;
        if (ackYear >= currentYear) continue;

        const latestVersion = await storage.getLatestPublishedVersion(doc.id);
        const targetVersionId = latestVersion?.id || a.documentVersionId;

        const existing = await storage.getDocAckAssignmentByUserAndVersion(userId, targetVersionId);
        if (existing && existing.status !== "ACKNOWLEDGED") continue;

        await storage.createDocAckAssignment({
          orgId,
          documentVersionId: targetVersionId,
          assignedToUserId: userId,
          assignedByUserId: userId,
          status: "PENDING",
          dueAt: null,
        });
        pendingDocIds.add(doc.id);
        created++;
      }

      res.json({ created });
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.post("/api/doc-assignments/:id/acknowledge", requireAuth, checkOrgStatus, async (req, res) => {
    try {
      const assignment = await storage.getDocAckAssignment(req.params.id);
      if (!assignment || assignment.assignedToUserId !== req.session.userId) {
        return res.status(404).json({ message: "Assignment not found" });
      }
      await storage.updateDocAckAssignment(assignment.id, { status: "ACKNOWLEDGED" } as any);
      const ack = await storage.createDocAcknowledgement({
        orgId: assignment.orgId,
        documentVersionId: assignment.documentVersionId,
        userId: req.session.userId!,
        ipAddress: (req.ip || req.headers["x-forwarded-for"] as string) || null,
        userAgent: req.headers["user-agent"] || null,
      });
      await storage.createAuditEvent({
        orgId: assignment.orgId,
        actorUserId: req.session.userId!,
        type: "DOC_ACKNOWLEDGED",
        metadata: { assignmentId: assignment.id, documentVersionId: assignment.documentVersionId },
      });
      res.json(ack);
    } catch (err: any) {
      res.status(400).json({ message: err.message });
    }
  });

  app.get("/api/doc-acknowledgements", requireAuth, checkOrgStatus, async (req, res) => {
    try {
      const acks = await storage.getDocAcknowledgementsByOrg(req.session.orgId!);
      res.json(acks);
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  // ========== E) BRANDING ==========

  app.post("/api/org/logo", requireRole("OWNER", "OFFICE_ADMIN"), upload.single("logo"), checkOrgStatus, async (req, res) => {
    try {
      if (!req.file) return res.status(400).json({ message: "No file uploaded" });
      const orgId = req.session.orgId!;
      const org = await storage.getOrganization(orgId);
      if (!org) return res.status(404).json({ message: "Organization not found" });
      if (org.logoKey) {
        await deleteFromObjectStorage(org.logoKey).catch(() => {});
      }
      const uniqueId = crypto.randomUUID();
      const safeName = req.file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
      const objectPath = `${getPrivateObjectDir()}/logos/${orgId}-${uniqueId}-${safeName}`;
      const { bucketName, objectName } = parseObjectPath(objectPath);
      const bucket = objectStorageClient.bucket(bucketName);
      const file = bucket.file(objectName);
      await file.save(req.file.buffer, { contentType: req.file.mimetype });
      await storage.updateOrganization(orgId, { logoKey: objectPath } as any);
      res.json({ logoKey: objectPath });
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.get("/api/org/logo", requireAuth, checkOrgStatus, async (req, res) => {
    try {
      const org = await storage.getOrganization(req.session.orgId!);
      if (!org || !org.logoKey) return res.status(404).json({ message: "No logo found" });
      const { buffer, contentType } = await downloadFromObjectStorage(org.logoKey);
      res.setHeader("Content-Type", contentType);
      res.send(buffer);
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  app.delete("/api/org/logo", requireRole("OWNER", "OFFICE_ADMIN"), checkOrgStatus, async (req, res) => {
    try {
      const org = await storage.getOrganization(req.session.orgId!);
      if (!org || !org.logoKey) return res.status(404).json({ message: "No logo found" });
      await deleteFromObjectStorage(org.logoKey);
      await storage.updateOrganization(org.id, { logoKey: null } as any);
      res.json({ ok: true });
    } catch (err: any) {
      res.status(500).json({ message: err.message });
    }
  });

  return httpServer;
}
