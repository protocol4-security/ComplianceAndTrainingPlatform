import { sql } from "drizzle-orm";
import { pgTable, text, varchar, integer, boolean, timestamp, json, pgEnum } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export const roleEnum = pgEnum("role", ["OWNER", "OFFICE_ADMIN", "COMPLIANCE_OFFICER", "STAFF"]);
export const jobFunctionEnum = pgEnum("job_function", ["Dentist", "Hygienist", "Assistant", "Front Desk", "Office Manager"]);

export const BUILT_IN_JOB_FUNCTIONS = ["Dentist", "Hygienist", "Assistant", "Front Desk", "Office Manager"] as const;

export const customJobFunctions = pgTable("custom_job_functions", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  orgId: varchar("org_id").notNull().references(() => organizations.id),
  name: text("name").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});
export const trackEnum = pgEnum("track", ["HIPAA", "OSHA"]);
export const assignmentStatusEnum = pgEnum("assignment_status", ["NOT_STARTED", "IN_PROGRESS", "COMPLETED", "OVERDUE"]);

export const orgStatusEnum = pgEnum("org_status", ["ACTIVE", "SUSPENDED", "CLOSED"]);

export const organizations = pgTable("organizations", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: text("name").notNull(),
  address: text("address"),
  phone: text("phone"),
  email: text("org_email"),
  logoKey: text("logo_key"),
  calendarYearStartMonth: integer("calendar_year_start_month").default(1),
  complianceOfficerUserId: varchar("compliance_officer_user_id"),
  status: orgStatusEnum("status").notNull().default("ACTIVE"),
  sessionVersion: integer("session_version").notNull().default(1),
  suspendedAt: timestamp("suspended_at"),
  closedAt: timestamp("closed_at"),
  require2FA: boolean("require_2fa").notNull().default(false),
  inviteExpiryDays: integer("invite_expiry_days").notNull().default(7),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const users = pgTable("users", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  orgId: varchar("org_id").notNull().references(() => organizations.id),
  email: text("email").notNull().unique(),
  name: text("name").notNull(),
  role: roleEnum("role").notNull().default("STAFF"),
  platformRole: text("platform_role"),
  jobFunction: text("job_function"),
  hireDate: timestamp("hire_date"),
  terminationDate: timestamp("termination_date"),
  isActive: boolean("is_active").default(true).notNull(),
  passwordHash: text("password_hash").notNull(),
  mustChangePassword: boolean("must_change_password").notNull().default(false),
  twoFactorEnabled: boolean("two_factor_enabled").notNull().default(false),
  twoFactorChannel: text("two_factor_channel").notNull().default("EMAIL"),
  inviteStatus: text("invite_status").notNull().default("ACTIVE"),
  emailVerified: boolean("email_verified").notNull().default(false),
  invitedAt: timestamp("invited_at"),
  invitedByUserId: varchar("invited_by_user_id"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const verificationTokens = pgTable("verification_tokens", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").notNull().references(() => users.id),
  tokenHash: text("token_hash").notNull(),
  expiresAt: timestamp("expires_at").notNull(),
  usedAt: timestamp("used_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const moduleTemplates = pgTable("module_templates", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  orgId: varchar("org_id"),
  source: text("source").notNull().default("LIBRARY"),
  moduleTrack: text("module_track").notNull().default("HIPAA"),
  track: trackEnum("track").notNull(),
  title: text("title").notNull(),
  version: text("version").notNull().default("1.0"),
  estMinutes: integer("est_minutes").notNull().default(30),
  contentMarkdown: text("content_markdown").notNull(),
  videoUrl: text("video_url"),
  status: text("module_status").notNull().default("PUBLISHED"),
  createdByUserId: varchar("created_by_user_id"),
  assignAtHire: boolean("assign_at_hire").notNull().default(false),
  publishedAt: timestamp("published_at"),
  updatedAt: timestamp("updated_at").defaultNow(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const quizQuestions = pgTable("quiz_questions", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  moduleTemplateId: varchar("module_template_id").notNull().references(() => moduleTemplates.id),
  prompt: text("prompt").notNull(),
  options: json("options").$type<string[]>().notNull(),
  correctIndex: integer("correct_index").notNull(),
  explanation: text("explanation"),
});

export const assignments = pgTable("assignments", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  orgId: varchar("org_id").notNull().references(() => organizations.id),
  userId: varchar("user_id").notNull().references(() => users.id),
  moduleTemplateId: varchar("module_template_id").notNull().references(() => moduleTemplates.id),
  dueDate: timestamp("due_date"),
  status: assignmentStatusEnum("status").notNull().default("NOT_STARTED"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const quizAttempts = pgTable("quiz_attempts", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  assignmentId: varchar("assignment_id").notNull().references(() => assignments.id),
  userId: varchar("user_id").notNull().references(() => users.id),
  startedAt: timestamp("started_at").defaultNow().notNull(),
  completedAt: timestamp("completed_at"),
  score: integer("score"),
  passed: boolean("passed"),
  answers: json("answers").$type<{ questionId: string; selectedIndex: number; correct: boolean }[]>(),
});

export const certificates = pgTable("certificates", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  orgId: varchar("org_id").notNull().references(() => organizations.id),
  userId: varchar("user_id").notNull().references(() => users.id),
  moduleTemplateId: varchar("module_template_id").notNull().references(() => moduleTemplates.id),
  assignmentId: varchar("assignment_id").notNull().references(() => assignments.id),
  certificateNumber: text("certificate_number").notNull().unique(),
  pdfPath: text("pdf_path"),
  issuedAt: timestamp("issued_at").defaultNow().notNull(),
});

export const auditEvents = pgTable("audit_events", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  orgId: varchar("org_id").notNull().references(() => organizations.id),
  actorUserId: varchar("actor_user_id"),
  type: text("type").notNull(),
  metadata: json("metadata").$type<Record<string, any>>(),
  ip: text("ip"),
  userAgent: text("user_agent"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const exportJobs = pgTable("export_jobs", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  orgId: varchar("org_id").notNull().references(() => organizations.id),
  requestedByUserId: varchar("requested_by_user_id").notNull().references(() => users.id),
  dateFrom: timestamp("date_from"),
  dateTo: timestamp("date_to"),
  status: text("status").notNull().default("PENDING"),
  zipPath: text("zip_path"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const trackLabels = pgTable("track_labels", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  orgId: varchar("org_id").notNull().references(() => organizations.id),
  name: text("name").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const complianceTaskStatusEnum = pgEnum("compliance_task_status", ["NOT_STARTED", "IN_PROGRESS", "COMPLETED", "OVERDUE"]);

export const complianceTaskTemplates = pgTable("compliance_task_templates", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  title: text("title").notNull(),
  description: text("description").notNull(),
  track: text("track").notNull().default("HIPAA"),
  frequency: text("frequency").notNull().default("ANNUAL"),
  riskWeight: integer("risk_weight").notNull().default(10),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const complianceTaskInstances = pgTable("compliance_task_instances", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  orgId: varchar("org_id").notNull().references(() => organizations.id),
  templateId: varchar("template_id").notNull().references(() => complianceTaskTemplates.id),
  year: integer("year").notNull(),
  status: complianceTaskStatusEnum("status").notNull().default("NOT_STARTED"),
  dueDate: timestamp("due_date"),
  completedAt: timestamp("completed_at"),
  completedByUserId: varchar("completed_by_user_id"),
  notes: text("notes"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const complianceChecklistItemTemplates = pgTable("compliance_checklist_item_templates", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  taskTemplateId: varchar("task_template_id").notNull().references(() => complianceTaskTemplates.id),
  label: text("label").notNull(),
  requiresEvidence: boolean("requires_evidence").default(false).notNull(),
  evidenceGuidance: text("evidence_guidance"),
  sortOrder: integer("sort_order").notNull().default(0),
});

export const complianceChecklistItems = pgTable("compliance_checklist_items", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  taskInstanceId: varchar("task_instance_id").notNull().references(() => complianceTaskInstances.id),
  templateItemId: varchar("template_item_id").notNull().references(() => complianceChecklistItemTemplates.id),
  label: text("label").notNull(),
  requiresEvidence: boolean("requires_evidence").default(false).notNull(),
  isCompleted: boolean("is_completed").default(false).notNull(),
  completedAt: timestamp("completed_at"),
  completedByUserId: varchar("completed_by_user_id"),
  sortOrder: integer("sort_order").notNull().default(0),
});

export const complianceTaskEvidence = pgTable("compliance_task_evidence", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  taskInstanceId: varchar("task_instance_id").notNull().references(() => complianceTaskInstances.id),
  checklistItemId: varchar("checklist_item_id").references(() => complianceChecklistItems.id),
  orgId: varchar("org_id").notNull().references(() => organizations.id),
  fileName: text("file_name").notNull(),
  filePath: text("file_path").notNull(),
  fileSize: integer("file_size").notNull(),
  mimeType: text("mime_type").notNull(),
  uploadedByUserId: varchar("uploaded_by_user_id").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const deletionRequests = pgTable("deletion_requests", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  orgId: varchar("org_id").notNull().references(() => organizations.id),
  requestedByUserId: varchar("requested_by_user_id").notNull().references(() => users.id),
  reason: text("reason"),
  status: text("status").notNull().default("PENDING"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const inviteTokens = pgTable("invite_tokens", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  orgId: varchar("org_id").notNull().references(() => organizations.id),
  userId: varchar("user_id").notNull().references(() => users.id),
  tokenHash: text("token_hash").notNull(),
  expiresAt: timestamp("expires_at").notNull(),
  usedAt: timestamp("used_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const passwordResetTokens = pgTable("password_reset_tokens", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  orgId: varchar("org_id").notNull().references(() => organizations.id),
  userId: varchar("user_id").notNull().references(() => users.id),
  tokenHash: text("token_hash").notNull(),
  expiresAt: timestamp("expires_at").notNull(),
  usedAt: timestamp("used_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const pendingLogins = pgTable("pending_logins", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  orgId: varchar("org_id").notNull().references(() => organizations.id),
  userId: varchar("user_id").notNull().references(() => users.id),
  attempts: integer("attempts").notNull().default(0),
  otpSendCount: integer("otp_send_count").notNull().default(1),
  otpCode: varchar("otp_code", { length: 64 }),
  expiresAt: timestamp("expires_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const emailJobs = pgTable("email_jobs", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  orgId: varchar("org_id").notNull().references(() => organizations.id),
  type: text("type").notNull(),
  toEmail: text("to_email").notNull(),
  payloadJson: json("payload_json").$type<Record<string, any>>().notNull(),
  status: text("status").notNull().default("PENDING"),
  attempts: integer("attempts").notNull().default(0),
  lastError: text("last_error"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  sentAt: timestamp("sent_at"),
});

export const policyTemplateStatusEnum = pgEnum("policy_template_status", ["ACTIVE", "INACTIVE", "ARCHIVED"]);
export const complianceDocStatusEnum = pgEnum("compliance_doc_status", ["DRAFT", "PUBLISHED", "ARCHIVED"]);
export const docAckStatusEnum = pgEnum("doc_ack_status", ["ASSIGNED", "ACKNOWLEDGED", "OVERDUE"]);

export const policyTemplates = pgTable("policy_templates", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  title: text("title").notNull(),
  category: text("category").notNull(),
  description: text("description"),
  requirementKey: text("requirement_key"),
  status: policyTemplateStatusEnum("status").notNull().default("ACTIVE"),
  createdByUserId: varchar("created_by_user_id"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const policyTemplateVersions = pgTable("policy_template_versions", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  templateId: varchar("template_id").notNull().references(() => policyTemplates.id),
  versionNumber: integer("version_number").notNull().default(1),
  bodyMarkdown: text("body_markdown"),
  fileKey: text("file_key"),
  fileName: text("file_name"),
  fileMimeType: text("file_mime_type"),
  fileSize: integer("file_size"),
  createdByUserId: varchar("created_by_user_id"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const complianceDocuments = pgTable("compliance_documents", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  orgId: varchar("org_id").notNull().references(() => organizations.id),
  title: text("title").notNull(),
  category: text("category").notNull(),
  description: text("description"),
  requirementKey: text("requirement_key"),
  status: complianceDocStatusEnum("status").notNull().default("DRAFT"),
  sourceTemplateId: varchar("source_template_id"),
  sourceTemplateVersionId: varchar("source_template_version_id"),
  requireAnnualAck: boolean("require_annual_ack").notNull().default(false),
  assignOnHire: boolean("assign_on_hire").notNull().default(false),
  createdByUserId: varchar("created_by_user_id").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const complianceDocumentVersions = pgTable("compliance_document_versions", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  documentId: varchar("document_id").notNull().references(() => complianceDocuments.id),
  versionNumber: integer("version_number").notNull().default(1),
  bodyMarkdown: text("body_markdown"),
  fileKey: text("file_key"),
  fileName: text("file_name"),
  fileMimeType: text("file_mime_type"),
  fileSize: integer("file_size"),
  publishedAt: timestamp("published_at"),
  createdByUserId: varchar("created_by_user_id").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const docAckAssignments = pgTable("doc_ack_assignments", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  orgId: varchar("org_id").notNull().references(() => organizations.id),
  documentVersionId: varchar("document_version_id").notNull().references(() => complianceDocumentVersions.id),
  assignedToUserId: varchar("assigned_to_user_id").notNull().references(() => users.id),
  assignedByUserId: varchar("assigned_by_user_id").notNull(),
  dueAt: timestamp("due_at"),
  status: docAckStatusEnum("status").notNull().default("ASSIGNED"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const docAcknowledgements = pgTable("doc_acknowledgements", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  orgId: varchar("org_id").notNull().references(() => organizations.id),
  documentVersionId: varchar("document_version_id").notNull().references(() => complianceDocumentVersions.id),
  userId: varchar("user_id").notNull().references(() => users.id),
  acknowledgedAt: timestamp("acknowledged_at").defaultNow().notNull(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
});

export const insertPolicyTemplateSchema = createInsertSchema(policyTemplates).omit({ id: true, createdAt: true, updatedAt: true });
export const insertPolicyTemplateVersionSchema = createInsertSchema(policyTemplateVersions).omit({ id: true, createdAt: true });
export const insertComplianceDocumentSchema = createInsertSchema(complianceDocuments).omit({ id: true, createdAt: true, updatedAt: true });
export const insertComplianceDocumentVersionSchema = createInsertSchema(complianceDocumentVersions).omit({ id: true, createdAt: true });
export const insertDocAckAssignmentSchema = createInsertSchema(docAckAssignments).omit({ id: true, createdAt: true, updatedAt: true });
export const insertDocAcknowledgementSchema = createInsertSchema(docAcknowledgements).omit({ id: true, acknowledgedAt: true });

export const insertCustomJobFunctionSchema = createInsertSchema(customJobFunctions).omit({ id: true, createdAt: true });

export const insertOrganizationSchema = createInsertSchema(organizations).omit({ id: true, createdAt: true });
export const insertUserSchema = createInsertSchema(users).omit({ id: true, createdAt: true });
export const insertModuleTemplateSchema = createInsertSchema(moduleTemplates).omit({ id: true, createdAt: true });
export const insertQuizQuestionSchema = createInsertSchema(quizQuestions).omit({ id: true });
export const insertAssignmentSchema = createInsertSchema(assignments).omit({ id: true, createdAt: true, updatedAt: true });
export const insertQuizAttemptSchema = createInsertSchema(quizAttempts).omit({ id: true, startedAt: true });
export const insertCertificateSchema = createInsertSchema(certificates).omit({ id: true, issuedAt: true });
export const insertAuditEventSchema = createInsertSchema(auditEvents).omit({ id: true, createdAt: true });
export const insertExportJobSchema = createInsertSchema(exportJobs).omit({ id: true, createdAt: true });
export const insertTrackLabelSchema = createInsertSchema(trackLabels).omit({ id: true, createdAt: true });
export const insertComplianceTaskTemplateSchema = createInsertSchema(complianceTaskTemplates).omit({ id: true, createdAt: true });
export const insertComplianceTaskInstanceSchema = createInsertSchema(complianceTaskInstances).omit({ id: true, createdAt: true, updatedAt: true });
export const insertComplianceChecklistItemTemplateSchema = createInsertSchema(complianceChecklistItemTemplates).omit({ id: true });
export const insertComplianceChecklistItemSchema = createInsertSchema(complianceChecklistItems).omit({ id: true });
export const insertComplianceTaskEvidenceSchema = createInsertSchema(complianceTaskEvidence).omit({ id: true, createdAt: true });
export const insertDeletionRequestSchema = createInsertSchema(deletionRequests).omit({ id: true, createdAt: true, updatedAt: true });
export const insertInviteTokenSchema = createInsertSchema(inviteTokens).omit({ id: true, createdAt: true });
export const insertPasswordResetTokenSchema = createInsertSchema(passwordResetTokens).omit({ id: true, createdAt: true });
export const insertPendingLoginSchema = createInsertSchema(pendingLogins).omit({ id: true, createdAt: true });
export const insertEmailJobSchema = createInsertSchema(emailJobs).omit({ id: true, createdAt: true });
export const insertVerificationTokenSchema = createInsertSchema(verificationTokens).omit({ id: true, createdAt: true });

export type Organization = typeof organizations.$inferSelect;
export type InsertOrganization = z.infer<typeof insertOrganizationSchema>;
export type User = typeof users.$inferSelect;
export type InsertUser = z.infer<typeof insertUserSchema>;
export type ModuleTemplate = typeof moduleTemplates.$inferSelect;
export type InsertModuleTemplate = z.infer<typeof insertModuleTemplateSchema>;
export type QuizQuestion = typeof quizQuestions.$inferSelect;
export type InsertQuizQuestion = z.infer<typeof insertQuizQuestionSchema>;
export type Assignment = typeof assignments.$inferSelect;
export type InsertAssignment = z.infer<typeof insertAssignmentSchema>;
export type QuizAttempt = typeof quizAttempts.$inferSelect;
export type InsertQuizAttempt = z.infer<typeof insertQuizAttemptSchema>;
export type Certificate = typeof certificates.$inferSelect;
export type InsertCertificate = z.infer<typeof insertCertificateSchema>;
export type AuditEvent = typeof auditEvents.$inferSelect;
export type InsertAuditEvent = z.infer<typeof insertAuditEventSchema>;
export type ExportJob = typeof exportJobs.$inferSelect;
export type InsertExportJob = z.infer<typeof insertExportJobSchema>;
export type TrackLabel = typeof trackLabels.$inferSelect;
export type InsertTrackLabel = z.infer<typeof insertTrackLabelSchema>;
export type ComplianceTaskTemplate = typeof complianceTaskTemplates.$inferSelect;
export type InsertComplianceTaskTemplate = z.infer<typeof insertComplianceTaskTemplateSchema>;
export type ComplianceTaskInstance = typeof complianceTaskInstances.$inferSelect;
export type InsertComplianceTaskInstance = z.infer<typeof insertComplianceTaskInstanceSchema>;
export type ComplianceChecklistItemTemplate = typeof complianceChecklistItemTemplates.$inferSelect;
export type InsertComplianceChecklistItemTemplate = z.infer<typeof insertComplianceChecklistItemTemplateSchema>;
export type ComplianceChecklistItem = typeof complianceChecklistItems.$inferSelect;
export type InsertComplianceChecklistItem = z.infer<typeof insertComplianceChecklistItemSchema>;
export type ComplianceTaskEvidence = typeof complianceTaskEvidence.$inferSelect;
export type InsertComplianceTaskEvidence = z.infer<typeof insertComplianceTaskEvidenceSchema>;
export type CustomJobFunction = typeof customJobFunctions.$inferSelect;
export type InsertCustomJobFunction = z.infer<typeof insertCustomJobFunctionSchema>;
export type DeletionRequest = typeof deletionRequests.$inferSelect;
export type InsertDeletionRequest = z.infer<typeof insertDeletionRequestSchema>;
export type InviteToken = typeof inviteTokens.$inferSelect;
export type InsertInviteToken = z.infer<typeof insertInviteTokenSchema>;
export type PasswordResetToken = typeof passwordResetTokens.$inferSelect;
export type InsertPasswordResetToken = z.infer<typeof insertPasswordResetTokenSchema>;
export type PendingLogin = typeof pendingLogins.$inferSelect;
export type InsertPendingLogin = z.infer<typeof insertPendingLoginSchema>;
export type EmailJob = typeof emailJobs.$inferSelect;
export type InsertEmailJob = z.infer<typeof insertEmailJobSchema>;
export type VerificationToken = typeof verificationTokens.$inferSelect;
export type InsertVerificationToken = z.infer<typeof insertVerificationTokenSchema>;

export type PolicyTemplate = typeof policyTemplates.$inferSelect;
export type InsertPolicyTemplate = z.infer<typeof insertPolicyTemplateSchema>;
export type PolicyTemplateVersion = typeof policyTemplateVersions.$inferSelect;
export type InsertPolicyTemplateVersion = z.infer<typeof insertPolicyTemplateVersionSchema>;
export type ComplianceDocument = typeof complianceDocuments.$inferSelect;
export type InsertComplianceDocument = z.infer<typeof insertComplianceDocumentSchema>;
export type ComplianceDocumentVersion = typeof complianceDocumentVersions.$inferSelect;
export type InsertComplianceDocumentVersion = z.infer<typeof insertComplianceDocumentVersionSchema>;
export type DocAckAssignment = typeof docAckAssignments.$inferSelect;
export type InsertDocAckAssignment = z.infer<typeof insertDocAckAssignmentSchema>;
export type DocAcknowledgement = typeof docAcknowledgements.$inferSelect;
export type InsertDocAcknowledgement = z.infer<typeof insertDocAcknowledgementSchema>;

export const loginSchema = z.object({
  email: z.string().email("Valid email required"),
  password: z.string().min(6, "Password must be at least 6 characters"),
});

export const signupSchema = z.object({
  orgName: z.string().min(2, "Practice name required"),
  name: z.string().min(2, "Your name is required"),
  email: z.string().email("Valid email required"),
  password: z.string().min(6, "Password must be at least 6 characters"),
});

export const inviteStaffSchema = z.object({
  name: z.string().min(2, "Name required"),
  email: z.string().email("Valid email required"),
  role: z.enum(["OFFICE_ADMIN", "COMPLIANCE_OFFICER", "STAFF"]),
  jobFunction: z.string().min(1, "Job function required"),
  provisioningMode: z.enum(["INVITE_LINK", "TEMP_PASSWORD"]).default("INVITE_LINK"),
  hireDate: z.string().optional(),
});

export const assignTrainingSchema = z.object({
  userIds: z.array(z.string()).min(1, "Select at least one staff member"),
  moduleTemplateId: z.string().min(1, "Select a module"),
  dueDate: z.string().optional(),
});

export const assignTrackSchema = z.object({
  userIds: z.array(z.string()).min(1, "Select at least one staff member"),
  track: z.string().min(1, "Select a track"),
  dueDate: z.string().optional(),
});

export const assignByRoleSchema = z.object({
  jobFunction: z.string().min(1, "Select a job function"),
  moduleTemplateId: z.string().min(1, "Select a module"),
  dueDate: z.string().optional(),
});

export const assignTrackByRoleSchema = z.object({
  jobFunction: z.string().min(1, "Select a job function"),
  track: z.string().min(1, "Select a track"),
  dueDate: z.string().optional(),
});

export const bulkUploadStaffSchema = z.object({
  name: z.string().min(1, "Name required"),
  email: z.string().email("Valid email required"),
  jobFunction: z.string().optional(),
  hireDate: z.string().optional(),
});

export const createJobFunctionSchema = z.object({
  name: z.string().min(1, "Job function name required").max(100, "Job function name too long"),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Current password required"),
  newPassword: z.string().min(6, "New password must be at least 6 characters"),
});

export const resetPasswordSchema = z.object({
  newPassword: z.string().min(6, "Password must be at least 6 characters"),
});

export const forgotPasswordSchema = z.object({
  email: z.string().email("Valid email required"),
});

export const resetPasswordWithTokenSchema = z.object({
  token: z.string().min(1, "Token required"),
  newPassword: z.string().min(6, "Password must be at least 6 characters"),
});

export const acceptInviteSchema = z.object({
  token: z.string().min(1, "Token required"),
  password: z.string().min(6, "Password must be at least 6 characters"),
});

export const verifyOtpSchema = z.object({
  pendingLoginId: z.string().min(1),
  code: z.string().min(4, "Code required"),
});

export const createCustomModuleSchema = z.object({
  title: z.string().min(2, "Title is required"),
  moduleTrack: z.string().min(1, "Track is required"),
  estMinutes: z.number().min(1).max(480),
  contentMarkdown: z.string().optional(),
  videoUrl: z.string().optional(),
});

export const updateCustomModuleSchema = z.object({
  title: z.string().min(2).optional(),
  moduleTrack: z.string().min(1).optional(),
  estMinutes: z.number().min(1).max(480).optional(),
  contentMarkdown: z.string().optional(),
  videoUrl: z.string().optional(),
});

export const createTrackLabelSchema = z.object({
  name: z.string().min(1, "Track name is required").max(50, "Track name too long"),
});

export const createQuizQuestionSchema = z.object({
  prompt: z.string().min(5, "Question is required"),
  options: z.array(z.string().min(1)).min(4, "At least 4 options required"),
  correctIndex: z.number().min(0),
  explanation: z.string().optional(),
});

export const updateQuizQuestionSchema = z.object({
  prompt: z.string().min(5).optional(),
  options: z.array(z.string().min(1)).min(4).optional(),
  correctIndex: z.number().min(0).optional(),
  explanation: z.string().optional(),
});

export const closeOrgSchema = z.object({
  confirmName: z.string().min(1, "Type your organization name to confirm"),
  password: z.string().min(1, "Password required"),
});

export const suspendTenantSchema = z.object({
  reason: z.string().optional(),
});

export const deletionRequestSchema = z.object({
  reason: z.string().optional(),
});

export const forceChangePasswordSchema = z.object({
  newPassword: z.string().min(6, "Password must be at least 6 characters"),
});
