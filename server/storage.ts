import { eq, and, desc, gte, lte, or, ne, sql, inArray, isNull, isNotNull } from "drizzle-orm";
import { db } from "./db";
import {
  organizations, users, moduleTemplates, quizQuestions,
  assignments, quizAttempts, certificates, auditEvents, exportJobs, trackLabels,
  complianceTaskTemplates, complianceTaskInstances, complianceChecklistItemTemplates,
  complianceChecklistItems, complianceTaskEvidence, customJobFunctions, deletionRequests,
  inviteTokens, passwordResetTokens, pendingLogins, emailJobs, verificationTokens,
  policyTemplates, policyTemplateVersions, complianceDocuments, complianceDocumentVersions,
  docAckAssignments, docAcknowledgements,
  type Organization, type InsertOrganization,
  type User, type InsertUser,
  type ModuleTemplate, type InsertModuleTemplate,
  type QuizQuestion, type InsertQuizQuestion,
  type Assignment, type InsertAssignment,
  type QuizAttempt, type InsertQuizAttempt,
  type Certificate, type InsertCertificate,
  type AuditEvent, type InsertAuditEvent,
  type ExportJob, type InsertExportJob,
  type TrackLabel, type InsertTrackLabel,
  type ComplianceTaskTemplate, type InsertComplianceTaskTemplate,
  type ComplianceTaskInstance, type InsertComplianceTaskInstance,
  type ComplianceChecklistItemTemplate, type InsertComplianceChecklistItemTemplate,
  type ComplianceChecklistItem, type InsertComplianceChecklistItem,
  type ComplianceTaskEvidence, type InsertComplianceTaskEvidence,
  type CustomJobFunction, type InsertCustomJobFunction,
  type DeletionRequest, type InsertDeletionRequest,
  type InviteToken, type InsertInviteToken,
  type PasswordResetToken, type InsertPasswordResetToken,
  type PendingLogin, type InsertPendingLogin,
  type EmailJob, type InsertEmailJob,
  type VerificationToken, type InsertVerificationToken,
  type PolicyTemplate, type InsertPolicyTemplate,
  type PolicyTemplateVersion, type InsertPolicyTemplateVersion,
  type ComplianceDocument, type InsertComplianceDocument,
  type ComplianceDocumentVersion, type InsertComplianceDocumentVersion,
  type DocAckAssignment, type InsertDocAckAssignment,
  type DocAcknowledgement, type InsertDocAcknowledgement,
} from "@shared/schema";

export interface IStorage {
  createOrganization(org: InsertOrganization): Promise<Organization>;
  getOrganization(id: string): Promise<Organization | undefined>;
  updateOrganization(id: string, data: Partial<InsertOrganization>): Promise<Organization>;

  createUser(user: InsertUser): Promise<User>;
  getUser(id: string): Promise<User | undefined>;
  getUserByEmail(email: string): Promise<User | undefined>;
  getUsersByOrg(orgId: string): Promise<User[]>;
  updateUser(id: string, data: Partial<InsertUser>): Promise<User>;

  getAllModules(): Promise<ModuleTemplate[]>;
  getModule(id: string): Promise<ModuleTemplate | undefined>;
  createModule(mod: InsertModuleTemplate): Promise<ModuleTemplate>;
  updateModule(id: string, data: Partial<InsertModuleTemplate>): Promise<ModuleTemplate>;
  getModulesByOrg(orgId: string): Promise<ModuleTemplate[]>;
  getPublishedModulesForOrg(orgId: string): Promise<ModuleTemplate[]>;
  getAssignAtHireModules(orgId: string): Promise<ModuleTemplate[]>;
  deleteModule(id: string): Promise<void>;

  getLibraryModuleByKey(title: string, version: string, track: string): Promise<ModuleTemplate | undefined>;
  deleteQuizQuestionsByModule(moduleId: string): Promise<void>;

  getQuestionsByModule(moduleId: string): Promise<QuizQuestion[]>;
  getQuestion(id: string): Promise<QuizQuestion | undefined>;
  createQuizQuestion(q: InsertQuizQuestion): Promise<QuizQuestion>;
  updateQuizQuestion(id: string, data: Partial<InsertQuizQuestion>): Promise<QuizQuestion>;
  deleteQuizQuestion(id: string): Promise<void>;

  createAssignment(a: InsertAssignment): Promise<Assignment>;
  getAssignment(id: string): Promise<Assignment | undefined>;
  getAssignmentsByOrg(orgId: string): Promise<Assignment[]>;
  getAssignmentsByUser(userId: string): Promise<Assignment[]>;
  getAssignmentByUserAndModule(userId: string, moduleId: string): Promise<Assignment | undefined>;
  updateAssignment(id: string, data: Partial<InsertAssignment>): Promise<Assignment>;
  deleteAssignment(id: string): Promise<void>;

  createQuizAttempt(a: InsertQuizAttempt): Promise<QuizAttempt>;
  getAttemptsByAssignment(assignmentId: string): Promise<QuizAttempt[]>;

  createCertificate(c: InsertCertificate): Promise<Certificate>;
  getCertificatesByOrg(orgId: string): Promise<Certificate[]>;
  getCertificatesByUser(userId: string): Promise<Certificate[]>;
  getCertificateByAssignment(assignmentId: string): Promise<Certificate | undefined>;

  createAuditEvent(e: InsertAuditEvent): Promise<AuditEvent>;
  getAuditEventsByOrg(orgId: string): Promise<AuditEvent[]>;

  createExportJob(e: InsertExportJob): Promise<ExportJob>;
  getExportJobsByOrg(orgId: string): Promise<ExportJob[]>;
  updateExportJob(id: string, data: Partial<InsertExportJob>): Promise<ExportJob>;

  getTrackLabelsByOrg(orgId: string): Promise<TrackLabel[]>;
  createTrackLabel(t: InsertTrackLabel): Promise<TrackLabel>;
  deleteTrackLabel(id: string): Promise<void>;
  updateTrackLabel(id: string, name: string): Promise<TrackLabel>;
  deleteModulesByTrack(orgId: string, trackName: string): Promise<number>;

  getAllComplianceTaskTemplates(): Promise<ComplianceTaskTemplate[]>;
  getComplianceTaskTemplate(id: string): Promise<ComplianceTaskTemplate | undefined>;
  createComplianceTaskTemplate(t: InsertComplianceTaskTemplate): Promise<ComplianceTaskTemplate>;

  getComplianceTaskInstancesByOrg(orgId: string, year?: number): Promise<ComplianceTaskInstance[]>;
  getComplianceTaskInstance(id: string): Promise<ComplianceTaskInstance | undefined>;
  createComplianceTaskInstance(t: InsertComplianceTaskInstance): Promise<ComplianceTaskInstance>;
  updateComplianceTaskInstance(id: string, data: Partial<InsertComplianceTaskInstance>): Promise<ComplianceTaskInstance>;

  getChecklistItemTemplatesByTask(taskTemplateId: string): Promise<ComplianceChecklistItemTemplate[]>;
  createChecklistItemTemplate(t: InsertComplianceChecklistItemTemplate): Promise<ComplianceChecklistItemTemplate>;

  getChecklistItemsByInstance(taskInstanceId: string): Promise<ComplianceChecklistItem[]>;
  getChecklistItem(id: string): Promise<ComplianceChecklistItem | undefined>;
  createChecklistItem(t: InsertComplianceChecklistItem): Promise<ComplianceChecklistItem>;
  updateChecklistItem(id: string, data: Partial<InsertComplianceChecklistItem>): Promise<ComplianceChecklistItem>;

  getEvidenceByInstance(taskInstanceId: string): Promise<ComplianceTaskEvidence[]>;
  getEvidenceByChecklistItem(checklistItemId: string): Promise<ComplianceTaskEvidence[]>;
  getEvidenceByOrg(orgId: string, dateFrom?: Date, dateTo?: Date): Promise<ComplianceTaskEvidence[]>;
  createEvidence(e: InsertComplianceTaskEvidence): Promise<ComplianceTaskEvidence>;
  getEvidence(id: string): Promise<ComplianceTaskEvidence | undefined>;
  updateEvidence(id: string, data: Partial<{ fileName: string; filePath: string; fileSize: number; mimeType: string; uploadedByUserId: string; createdAt: Date }>): Promise<ComplianceTaskEvidence>;
  deleteEvidence(id: string): Promise<void>;
  getExportJob(id: string): Promise<ExportJob | undefined>;

  getCustomJobFunctionsByOrg(orgId: string): Promise<CustomJobFunction[]>;
  createCustomJobFunction(data: InsertCustomJobFunction): Promise<CustomJobFunction>;
  deleteCustomJobFunction(id: string): Promise<void>;
  getCustomJobFunctionByName(orgId: string, name: string): Promise<CustomJobFunction | undefined>;

  getAllOrganizations(): Promise<Organization[]>;
  deactivateOrgUsers(orgId: string): Promise<void>;

  createDeletionRequest(data: InsertDeletionRequest): Promise<DeletionRequest>;
  getDeletionRequestsByOrg(orgId: string): Promise<DeletionRequest[]>;
  updateDeletionRequest(id: string, data: Partial<InsertDeletionRequest>): Promise<DeletionRequest>;

  createInviteToken(data: InsertInviteToken): Promise<InviteToken>;
  getInviteTokenByHash(tokenHash: string): Promise<InviteToken | undefined>;
  markInviteTokenUsed(id: string): Promise<void>;
  getActiveInviteByUserId(userId: string): Promise<InviteToken | undefined>;

  createPasswordResetToken(data: InsertPasswordResetToken): Promise<PasswordResetToken>;
  getPasswordResetTokenByHash(tokenHash: string): Promise<PasswordResetToken | undefined>;
  markPasswordResetTokenUsed(id: string): Promise<void>;

  createPendingLogin(data: InsertPendingLogin): Promise<PendingLogin>;
  getPendingLogin(id: string): Promise<PendingLogin | undefined>;
  updatePendingLogin(id: string, data: Partial<InsertPendingLogin>): Promise<PendingLogin>;
  deletePendingLogin(id: string): Promise<void>;

  createEmailJob(data: InsertEmailJob): Promise<EmailJob>;
  getEmailJobsByOrg(orgId: string): Promise<EmailJob[]>;
  updateEmailJob(id: string, data: Partial<InsertEmailJob>): Promise<EmailJob>;

  createVerificationToken(data: InsertVerificationToken): Promise<VerificationToken>;
  getVerificationTokenByHash(tokenHash: string): Promise<VerificationToken | undefined>;
  markVerificationTokenUsed(id: string): Promise<void>;
  deleteVerificationTokensByUser(userId: string): Promise<void>;

  createPolicyTemplate(data: InsertPolicyTemplate): Promise<PolicyTemplate>;
  getPolicyTemplate(id: string): Promise<PolicyTemplate | undefined>;
  getAllPolicyTemplates(): Promise<PolicyTemplate[]>;
  getActivePolicyTemplates(): Promise<PolicyTemplate[]>;
  updatePolicyTemplate(id: string, data: Partial<InsertPolicyTemplate>): Promise<PolicyTemplate>;

  createPolicyTemplateVersion(data: InsertPolicyTemplateVersion): Promise<PolicyTemplateVersion>;
  getPolicyTemplateVersion(id: string): Promise<PolicyTemplateVersion | undefined>;
  getPolicyTemplateVersionsByTemplate(templateId: string): Promise<PolicyTemplateVersion[]>;
  getLatestPolicyTemplateVersion(templateId: string): Promise<PolicyTemplateVersion | undefined>;

  createComplianceDoc(data: InsertComplianceDocument): Promise<ComplianceDocument>;
  getComplianceDoc(id: string): Promise<ComplianceDocument | undefined>;
  getComplianceDocsByOrg(orgId: string): Promise<ComplianceDocument[]>;
  updateComplianceDoc(id: string, data: Partial<InsertComplianceDocument>): Promise<ComplianceDocument>;

  createComplianceDocVersion(data: InsertComplianceDocumentVersion): Promise<ComplianceDocumentVersion>;
  getComplianceDocVersion(id: string): Promise<ComplianceDocumentVersion | undefined>;
  getComplianceDocVersionsByDoc(documentId: string): Promise<ComplianceDocumentVersion[]>;
  getLatestComplianceDocVersion(documentId: string): Promise<ComplianceDocumentVersion | undefined>;
  updateComplianceDocVersion(id: string, data: Partial<InsertComplianceDocumentVersion>): Promise<ComplianceDocumentVersion>;

  deleteComplianceDocVersion(id: string): Promise<void>;
  createDocAckAssignment(data: InsertDocAckAssignment): Promise<DocAckAssignment>;
  getDocAckAssignmentsByVersion(documentVersionId: string): Promise<DocAckAssignment[]>;
  getDocAckAssignmentsByOrg(orgId: string): Promise<DocAckAssignment[]>;
  getDocAckAssignmentsByUser(userId: string): Promise<DocAckAssignment[]>;
  updateDocAckAssignment(id: string, data: Partial<InsertDocAckAssignment>): Promise<DocAckAssignment>;
  getDocAckAssignment(id: string): Promise<DocAckAssignment | undefined>;
  getDocAckAssignmentByUserAndVersion(userId: string, documentVersionId: string): Promise<DocAckAssignment | undefined>;

  createDocAcknowledgement(data: InsertDocAcknowledgement): Promise<DocAcknowledgement>;
  getDocAcknowledgementsByVersion(documentVersionId: string): Promise<DocAcknowledgement[]>;
  getDocAcknowledgementsByOrg(orgId: string): Promise<DocAcknowledgement[]>;
  getDocAcknowledgementByUserAndVersion(userId: string, documentVersionId: string): Promise<DocAcknowledgement | undefined>;

  getAssignOnHireComplianceDocs(orgId: string): Promise<ComplianceDocument[]>;
  getLatestPublishedVersion(documentId: string): Promise<ComplianceDocumentVersion | undefined>;
}

export class DatabaseStorage implements IStorage {
  async createOrganization(org: InsertOrganization): Promise<Organization> {
    const [result] = await db.insert(organizations).values(org).returning();
    return result;
  }

  async getOrganization(id: string): Promise<Organization | undefined> {
    const [result] = await db.select().from(organizations).where(eq(organizations.id, id));
    return result;
  }

  async updateOrganization(id: string, data: Partial<InsertOrganization>): Promise<Organization> {
    const [result] = await db.update(organizations).set(data).where(eq(organizations.id, id)).returning();
    return result;
  }

  async createUser(user: InsertUser): Promise<User> {
    const [result] = await db.insert(users).values(user).returning();
    return result;
  }

  async getUser(id: string): Promise<User | undefined> {
    const [result] = await db.select().from(users).where(eq(users.id, id));
    return result;
  }

  async getUserByEmail(email: string): Promise<User | undefined> {
    const [result] = await db.select().from(users).where(eq(users.email, email));
    return result;
  }

  async getUsersByOrg(orgId: string): Promise<User[]> {
    return db.select().from(users).where(eq(users.orgId, orgId)).orderBy(desc(users.createdAt));
  }

  async updateUser(id: string, data: Partial<InsertUser>): Promise<User> {
    const [result] = await db.update(users).set(data).where(eq(users.id, id)).returning();
    return result;
  }

  async getAllModules(): Promise<ModuleTemplate[]> {
    return db.select().from(moduleTemplates).orderBy(moduleTemplates.title);
  }

  async getModule(id: string): Promise<ModuleTemplate | undefined> {
    const [result] = await db.select().from(moduleTemplates).where(eq(moduleTemplates.id, id));
    return result;
  }

  async createModule(mod: InsertModuleTemplate): Promise<ModuleTemplate> {
    const [result] = await db.insert(moduleTemplates).values(mod).returning();
    return result;
  }

  async updateModule(id: string, data: Partial<InsertModuleTemplate>): Promise<ModuleTemplate> {
    const [result] = await db.update(moduleTemplates).set({ ...data, updatedAt: new Date() }).where(eq(moduleTemplates.id, id)).returning();
    return result;
  }

  async getModulesByOrg(orgId: string): Promise<ModuleTemplate[]> {
    return db.select().from(moduleTemplates)
      .where(eq(moduleTemplates.orgId, orgId))
      .orderBy(desc(moduleTemplates.createdAt));
  }

  async getPublishedModulesForOrg(orgId: string): Promise<ModuleTemplate[]> {
    return db.select().from(moduleTemplates)
      .where(
        or(
          and(isNull(moduleTemplates.orgId), eq(moduleTemplates.status, "PUBLISHED")),
          and(eq(moduleTemplates.orgId, orgId), eq(moduleTemplates.status, "PUBLISHED"))
        )
      )
      .orderBy(moduleTemplates.title);
  }

  async getAssignAtHireModules(orgId: string): Promise<ModuleTemplate[]> {
    return db.select().from(moduleTemplates)
      .where(
        and(
          eq(moduleTemplates.assignAtHire, true),
          eq(moduleTemplates.status, "PUBLISHED"),
          or(
            isNull(moduleTemplates.orgId),
            eq(moduleTemplates.orgId, orgId)
          )
        )
      )
      .orderBy(moduleTemplates.title);
  }

  async getLibraryModuleByKey(title: string, version: string, track: string): Promise<ModuleTemplate | undefined> {
    const [result] = await db.select().from(moduleTemplates)
      .where(and(
        eq(moduleTemplates.title, title),
        eq(moduleTemplates.version, version),
        eq(moduleTemplates.track, track as any),
        eq(moduleTemplates.source, "LIBRARY"),
        isNull(moduleTemplates.orgId)
      ));
    return result;
  }

  async deleteModule(id: string): Promise<void> {
    await db.delete(quizQuestions).where(eq(quizQuestions.moduleTemplateId, id));
    await db.delete(moduleTemplates).where(eq(moduleTemplates.id, id));
  }

  async deleteQuizQuestionsByModule(moduleId: string): Promise<void> {
    await db.delete(quizQuestions).where(eq(quizQuestions.moduleTemplateId, moduleId));
  }

  async getQuestionsByModule(moduleId: string): Promise<QuizQuestion[]> {
    return db.select().from(quizQuestions).where(eq(quizQuestions.moduleTemplateId, moduleId));
  }

  async getQuestion(id: string): Promise<QuizQuestion | undefined> {
    const [result] = await db.select().from(quizQuestions).where(eq(quizQuestions.id, id));
    return result;
  }

  async createQuizQuestion(q: InsertQuizQuestion): Promise<QuizQuestion> {
    const [result] = await db.insert(quizQuestions).values(q).returning();
    return result;
  }

  async updateQuizQuestion(id: string, data: Partial<InsertQuizQuestion>): Promise<QuizQuestion> {
    const [result] = await db.update(quizQuestions).set(data).where(eq(quizQuestions.id, id)).returning();
    return result;
  }

  async deleteQuizQuestion(id: string): Promise<void> {
    await db.delete(quizQuestions).where(eq(quizQuestions.id, id));
  }

  async createAssignment(a: InsertAssignment): Promise<Assignment> {
    const [result] = await db.insert(assignments).values(a).returning();
    return result;
  }

  async getAssignment(id: string): Promise<Assignment | undefined> {
    const [result] = await db.select().from(assignments).where(eq(assignments.id, id));
    return result;
  }

  async getAssignmentsByOrg(orgId: string): Promise<Assignment[]> {
    return db.select().from(assignments).where(eq(assignments.orgId, orgId)).orderBy(desc(assignments.createdAt));
  }

  async getAssignmentsByUser(userId: string): Promise<Assignment[]> {
    return db.select().from(assignments).where(eq(assignments.userId, userId));
  }

  async getAssignmentByUserAndModule(userId: string, moduleId: string): Promise<Assignment | undefined> {
    const [result] = await db.select().from(assignments).where(
      and(eq(assignments.userId, userId), eq(assignments.moduleTemplateId, moduleId))
    );
    return result;
  }

  async updateAssignment(id: string, data: Partial<InsertAssignment>): Promise<Assignment> {
    const [result] = await db.update(assignments).set({ ...data, updatedAt: new Date() }).where(eq(assignments.id, id)).returning();
    return result;
  }

  async deleteAssignment(id: string): Promise<void> {
    await db.delete(assignments).where(eq(assignments.id, id));
  }

  async createQuizAttempt(a: InsertQuizAttempt): Promise<QuizAttempt> {
    const [result] = await db.insert(quizAttempts).values(a).returning();
    return result;
  }

  async getAttemptsByAssignment(assignmentId: string): Promise<QuizAttempt[]> {
    return db.select().from(quizAttempts).where(eq(quizAttempts.assignmentId, assignmentId)).orderBy(desc(quizAttempts.startedAt));
  }

  async createCertificate(c: InsertCertificate): Promise<Certificate> {
    const [result] = await db.insert(certificates).values(c).returning();
    return result;
  }

  async getCertificatesByOrg(orgId: string): Promise<Certificate[]> {
    return db.select().from(certificates).where(eq(certificates.orgId, orgId)).orderBy(desc(certificates.issuedAt));
  }

  async getCertificatesByUser(userId: string): Promise<Certificate[]> {
    return db.select().from(certificates).where(eq(certificates.userId, userId)).orderBy(desc(certificates.issuedAt));
  }

  async getCertificateByAssignment(assignmentId: string): Promise<Certificate | undefined> {
    const [result] = await db.select().from(certificates).where(eq(certificates.assignmentId, assignmentId));
    return result;
  }

  async createAuditEvent(e: InsertAuditEvent): Promise<AuditEvent> {
    const [result] = await db.insert(auditEvents).values(e).returning();
    return result;
  }

  async getAuditEventsByOrg(orgId: string): Promise<AuditEvent[]> {
    return db.select().from(auditEvents).where(eq(auditEvents.orgId, orgId)).orderBy(desc(auditEvents.createdAt));
  }

  async createExportJob(e: InsertExportJob): Promise<ExportJob> {
    const [result] = await db.insert(exportJobs).values(e).returning();
    return result;
  }

  async getExportJobsByOrg(orgId: string): Promise<ExportJob[]> {
    return db.select().from(exportJobs).where(eq(exportJobs.orgId, orgId)).orderBy(desc(exportJobs.createdAt));
  }

  async updateExportJob(id: string, data: Partial<InsertExportJob>): Promise<ExportJob> {
    const [result] = await db.update(exportJobs).set(data).where(eq(exportJobs.id, id)).returning();
    return result;
  }

  async getTrackLabelsByOrg(orgId: string): Promise<TrackLabel[]> {
    return db.select().from(trackLabels).where(eq(trackLabels.orgId, orgId)).orderBy(trackLabels.name);
  }

  async createTrackLabel(t: InsertTrackLabel): Promise<TrackLabel> {
    const [result] = await db.insert(trackLabels).values(t).returning();
    return result;
  }

  async deleteTrackLabel(id: string): Promise<void> {
    await db.delete(trackLabels).where(eq(trackLabels.id, id));
  }

  async updateTrackLabel(id: string, name: string): Promise<TrackLabel> {
    const [result] = await db.update(trackLabels).set({ name }).where(eq(trackLabels.id, id)).returning();
    return result;
  }

  async deleteModulesByTrack(orgId: string, trackName: string): Promise<number> {
    const mods = await db.select({ id: moduleTemplates.id }).from(moduleTemplates)
      .where(and(eq(moduleTemplates.orgId, orgId), eq(moduleTemplates.moduleTrack, trackName), eq(moduleTemplates.source, "CUSTOM")));
    for (const mod of mods) {
      await db.delete(quizQuestions).where(eq(quizQuestions.moduleTemplateId, mod.id));
      await db.delete(moduleTemplates).where(eq(moduleTemplates.id, mod.id));
    }
    return mods.length;
  }

  async getAllComplianceTaskTemplates(): Promise<ComplianceTaskTemplate[]> {
    return db.select().from(complianceTaskTemplates).orderBy(complianceTaskTemplates.sortOrder);
  }

  async getComplianceTaskTemplate(id: string): Promise<ComplianceTaskTemplate | undefined> {
    const [result] = await db.select().from(complianceTaskTemplates).where(eq(complianceTaskTemplates.id, id));
    return result;
  }

  async createComplianceTaskTemplate(t: InsertComplianceTaskTemplate): Promise<ComplianceTaskTemplate> {
    const [result] = await db.insert(complianceTaskTemplates).values(t).returning();
    return result;
  }

  async getComplianceTaskInstancesByOrg(orgId: string, year?: number): Promise<ComplianceTaskInstance[]> {
    if (year) {
      return db.select().from(complianceTaskInstances)
        .where(and(eq(complianceTaskInstances.orgId, orgId), eq(complianceTaskInstances.year, year)))
        .orderBy(complianceTaskInstances.createdAt);
    }
    return db.select().from(complianceTaskInstances)
      .where(eq(complianceTaskInstances.orgId, orgId))
      .orderBy(desc(complianceTaskInstances.year), complianceTaskInstances.createdAt);
  }

  async getComplianceTaskInstance(id: string): Promise<ComplianceTaskInstance | undefined> {
    const [result] = await db.select().from(complianceTaskInstances).where(eq(complianceTaskInstances.id, id));
    return result;
  }

  async createComplianceTaskInstance(t: InsertComplianceTaskInstance): Promise<ComplianceTaskInstance> {
    const [result] = await db.insert(complianceTaskInstances).values(t).returning();
    return result;
  }

  async updateComplianceTaskInstance(id: string, data: Partial<InsertComplianceTaskInstance>): Promise<ComplianceTaskInstance> {
    const [result] = await db.update(complianceTaskInstances)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(complianceTaskInstances.id, id))
      .returning();
    return result;
  }

  async getChecklistItemTemplatesByTask(taskTemplateId: string): Promise<ComplianceChecklistItemTemplate[]> {
    return db.select().from(complianceChecklistItemTemplates)
      .where(eq(complianceChecklistItemTemplates.taskTemplateId, taskTemplateId))
      .orderBy(complianceChecklistItemTemplates.sortOrder);
  }

  async createChecklistItemTemplate(t: InsertComplianceChecklistItemTemplate): Promise<ComplianceChecklistItemTemplate> {
    const [result] = await db.insert(complianceChecklistItemTemplates).values(t).returning();
    return result;
  }

  async getChecklistItemsByInstance(taskInstanceId: string): Promise<ComplianceChecklistItem[]> {
    return db.select().from(complianceChecklistItems)
      .where(eq(complianceChecklistItems.taskInstanceId, taskInstanceId))
      .orderBy(complianceChecklistItems.sortOrder);
  }

  async getChecklistItem(id: string): Promise<ComplianceChecklistItem | undefined> {
    const [result] = await db.select().from(complianceChecklistItems).where(eq(complianceChecklistItems.id, id));
    return result;
  }

  async createChecklistItem(t: InsertComplianceChecklistItem): Promise<ComplianceChecklistItem> {
    const [result] = await db.insert(complianceChecklistItems).values(t).returning();
    return result;
  }

  async updateChecklistItem(id: string, data: Partial<InsertComplianceChecklistItem>): Promise<ComplianceChecklistItem> {
    const [result] = await db.update(complianceChecklistItems)
      .set(data)
      .where(eq(complianceChecklistItems.id, id))
      .returning();
    return result;
  }

  async getEvidenceByInstance(taskInstanceId: string): Promise<ComplianceTaskEvidence[]> {
    return db.select().from(complianceTaskEvidence)
      .where(eq(complianceTaskEvidence.taskInstanceId, taskInstanceId))
      .orderBy(desc(complianceTaskEvidence.createdAt));
  }

  async getEvidenceByChecklistItem(checklistItemId: string): Promise<ComplianceTaskEvidence[]> {
    return db.select().from(complianceTaskEvidence)
      .where(eq(complianceTaskEvidence.checklistItemId, checklistItemId))
      .orderBy(desc(complianceTaskEvidence.createdAt));
  }

  async getEvidenceByOrg(orgId: string, dateFrom?: Date, dateTo?: Date): Promise<ComplianceTaskEvidence[]> {
    const conditions = [eq(complianceTaskEvidence.orgId, orgId)];
    if (dateFrom) conditions.push(gte(complianceTaskEvidence.createdAt, dateFrom));
    if (dateTo) conditions.push(lte(complianceTaskEvidence.createdAt, dateTo));
    return db.select().from(complianceTaskEvidence)
      .where(and(...conditions))
      .orderBy(desc(complianceTaskEvidence.createdAt));
  }

  async getExportJob(id: string): Promise<ExportJob | undefined> {
    const [result] = await db.select().from(exportJobs).where(eq(exportJobs.id, id));
    return result;
  }

  async createEvidence(e: InsertComplianceTaskEvidence): Promise<ComplianceTaskEvidence> {
    const [result] = await db.insert(complianceTaskEvidence).values(e).returning();
    return result;
  }

  async getEvidence(id: string): Promise<ComplianceTaskEvidence | undefined> {
    const [result] = await db.select().from(complianceTaskEvidence).where(eq(complianceTaskEvidence.id, id));
    return result;
  }

  async updateEvidence(id: string, data: Partial<{ fileName: string; filePath: string; fileSize: number; mimeType: string; uploadedByUserId: string; createdAt: Date }>): Promise<ComplianceTaskEvidence> {
    const [result] = await db.update(complianceTaskEvidence).set(data).where(eq(complianceTaskEvidence.id, id)).returning();
    return result;
  }

  async deleteEvidence(id: string): Promise<void> {
    await db.delete(complianceTaskEvidence).where(eq(complianceTaskEvidence.id, id));
  }

  async getCustomJobFunctionsByOrg(orgId: string): Promise<CustomJobFunction[]> {
    return db.select().from(customJobFunctions).where(eq(customJobFunctions.orgId, orgId)).orderBy(customJobFunctions.name);
  }

  async createCustomJobFunction(data: InsertCustomJobFunction): Promise<CustomJobFunction> {
    const [result] = await db.insert(customJobFunctions).values(data).returning();
    return result;
  }

  async deleteCustomJobFunction(id: string): Promise<void> {
    await db.delete(customJobFunctions).where(eq(customJobFunctions.id, id));
  }

  async getCustomJobFunctionByName(orgId: string, name: string): Promise<CustomJobFunction | undefined> {
    const [result] = await db.select().from(customJobFunctions)
      .where(and(eq(customJobFunctions.orgId, orgId), eq(customJobFunctions.name, name)));
    return result;
  }

  async getAllOrganizations(): Promise<Organization[]> {
    return db.select().from(organizations).orderBy(desc(organizations.createdAt));
  }

  async deactivateOrgUsers(orgId: string): Promise<void> {
    await db.update(users).set({ isActive: false }).where(eq(users.orgId, orgId));
  }

  async createDeletionRequest(data: InsertDeletionRequest): Promise<DeletionRequest> {
    const [result] = await db.insert(deletionRequests).values(data).returning();
    return result;
  }

  async getDeletionRequestsByOrg(orgId: string): Promise<DeletionRequest[]> {
    return db.select().from(deletionRequests).where(eq(deletionRequests.orgId, orgId)).orderBy(desc(deletionRequests.createdAt));
  }

  async updateDeletionRequest(id: string, data: Partial<InsertDeletionRequest>): Promise<DeletionRequest> {
    const [result] = await db.update(deletionRequests).set(data).where(eq(deletionRequests.id, id)).returning();
    return result;
  }

  async createInviteToken(data: InsertInviteToken): Promise<InviteToken> {
    const [result] = await db.insert(inviteTokens).values(data).returning();
    return result;
  }

  async getInviteTokenByHash(tokenHash: string): Promise<InviteToken | undefined> {
    const [result] = await db.select().from(inviteTokens).where(eq(inviteTokens.tokenHash, tokenHash));
    return result;
  }

  async markInviteTokenUsed(id: string): Promise<void> {
    await db.update(inviteTokens).set({ usedAt: new Date() }).where(eq(inviteTokens.id, id));
  }

  async getActiveInviteByUserId(userId: string): Promise<InviteToken | undefined> {
    const [result] = await db.select().from(inviteTokens).where(
      and(
        eq(inviteTokens.userId, userId),
        isNull(inviteTokens.usedAt),
        gte(inviteTokens.expiresAt, new Date())
      )
    );
    return result;
  }

  async createPasswordResetToken(data: InsertPasswordResetToken): Promise<PasswordResetToken> {
    const [result] = await db.insert(passwordResetTokens).values(data).returning();
    return result;
  }

  async getPasswordResetTokenByHash(tokenHash: string): Promise<PasswordResetToken | undefined> {
    const [result] = await db.select().from(passwordResetTokens).where(eq(passwordResetTokens.tokenHash, tokenHash));
    return result;
  }

  async markPasswordResetTokenUsed(id: string): Promise<void> {
    await db.update(passwordResetTokens).set({ usedAt: new Date() }).where(eq(passwordResetTokens.id, id));
  }

  async createPendingLogin(data: InsertPendingLogin): Promise<PendingLogin> {
    const [result] = await db.insert(pendingLogins).values(data).returning();
    return result;
  }

  async getPendingLogin(id: string): Promise<PendingLogin | undefined> {
    const [result] = await db.select().from(pendingLogins).where(eq(pendingLogins.id, id));
    return result;
  }

  async updatePendingLogin(id: string, data: Partial<InsertPendingLogin>): Promise<PendingLogin> {
    const [result] = await db.update(pendingLogins).set(data).where(eq(pendingLogins.id, id)).returning();
    return result;
  }

  async deletePendingLogin(id: string): Promise<void> {
    await db.delete(pendingLogins).where(eq(pendingLogins.id, id));
  }

  async createEmailJob(data: InsertEmailJob): Promise<EmailJob> {
    const [result] = await db.insert(emailJobs).values(data).returning();
    return result;
  }

  async getEmailJobsByOrg(orgId: string): Promise<EmailJob[]> {
    return db.select().from(emailJobs).where(eq(emailJobs.orgId, orgId)).orderBy(desc(emailJobs.createdAt));
  }

  async updateEmailJob(id: string, data: Partial<InsertEmailJob>): Promise<EmailJob> {
    const [result] = await db.update(emailJobs).set(data).where(eq(emailJobs.id, id)).returning();
    return result;
  }

  async createVerificationToken(data: InsertVerificationToken): Promise<VerificationToken> {
    const [result] = await db.insert(verificationTokens).values(data).returning();
    return result;
  }

  async getVerificationTokenByHash(tokenHash: string): Promise<VerificationToken | undefined> {
    const [result] = await db.select().from(verificationTokens).where(eq(verificationTokens.tokenHash, tokenHash));
    return result;
  }

  async markVerificationTokenUsed(id: string): Promise<void> {
    await db.update(verificationTokens).set({ usedAt: new Date() }).where(eq(verificationTokens.id, id));
  }

  async deleteVerificationTokensByUser(userId: string): Promise<void> {
    await db.delete(verificationTokens).where(eq(verificationTokens.userId, userId));
  }

  async createPolicyTemplate(data: InsertPolicyTemplate): Promise<PolicyTemplate> {
    const [result] = await db.insert(policyTemplates).values(data).returning();
    return result;
  }

  async getPolicyTemplate(id: string): Promise<PolicyTemplate | undefined> {
    const [result] = await db.select().from(policyTemplates).where(eq(policyTemplates.id, id));
    return result;
  }

  async getAllPolicyTemplates(): Promise<PolicyTemplate[]> {
    return db.select().from(policyTemplates).orderBy(desc(policyTemplates.createdAt));
  }

  async getActivePolicyTemplates(): Promise<PolicyTemplate[]> {
    return db.select().from(policyTemplates).where(eq(policyTemplates.status, "ACTIVE")).orderBy(policyTemplates.title);
  }

  async updatePolicyTemplate(id: string, data: Partial<InsertPolicyTemplate>): Promise<PolicyTemplate> {
    const [result] = await db.update(policyTemplates).set({ ...data, updatedAt: new Date() }).where(eq(policyTemplates.id, id)).returning();
    return result;
  }

  async createPolicyTemplateVersion(data: InsertPolicyTemplateVersion): Promise<PolicyTemplateVersion> {
    const [result] = await db.insert(policyTemplateVersions).values(data).returning();
    return result;
  }

  async getPolicyTemplateVersion(id: string): Promise<PolicyTemplateVersion | undefined> {
    const [result] = await db.select().from(policyTemplateVersions).where(eq(policyTemplateVersions.id, id));
    return result;
  }

  async getPolicyTemplateVersionsByTemplate(templateId: string): Promise<PolicyTemplateVersion[]> {
    return db.select().from(policyTemplateVersions)
      .where(eq(policyTemplateVersions.templateId, templateId))
      .orderBy(desc(policyTemplateVersions.versionNumber));
  }

  async getLatestPolicyTemplateVersion(templateId: string): Promise<PolicyTemplateVersion | undefined> {
    const [result] = await db.select().from(policyTemplateVersions)
      .where(eq(policyTemplateVersions.templateId, templateId))
      .orderBy(desc(policyTemplateVersions.versionNumber))
      .limit(1);
    return result;
  }

  async createComplianceDoc(data: InsertComplianceDocument): Promise<ComplianceDocument> {
    const [result] = await db.insert(complianceDocuments).values(data).returning();
    return result;
  }

  async getComplianceDoc(id: string): Promise<ComplianceDocument | undefined> {
    const [result] = await db.select().from(complianceDocuments).where(eq(complianceDocuments.id, id));
    return result;
  }

  async getComplianceDocsByOrg(orgId: string): Promise<ComplianceDocument[]> {
    return db.select().from(complianceDocuments)
      .where(eq(complianceDocuments.orgId, orgId))
      .orderBy(desc(complianceDocuments.createdAt));
  }

  async updateComplianceDoc(id: string, data: Partial<InsertComplianceDocument>): Promise<ComplianceDocument> {
    const [result] = await db.update(complianceDocuments).set({ ...data, updatedAt: new Date() }).where(eq(complianceDocuments.id, id)).returning();
    return result;
  }

  async createComplianceDocVersion(data: InsertComplianceDocumentVersion): Promise<ComplianceDocumentVersion> {
    const [result] = await db.insert(complianceDocumentVersions).values(data).returning();
    return result;
  }

  async getComplianceDocVersion(id: string): Promise<ComplianceDocumentVersion | undefined> {
    const [result] = await db.select().from(complianceDocumentVersions).where(eq(complianceDocumentVersions.id, id));
    return result;
  }

  async getComplianceDocVersionsByDoc(documentId: string): Promise<ComplianceDocumentVersion[]> {
    return db.select().from(complianceDocumentVersions)
      .where(eq(complianceDocumentVersions.documentId, documentId))
      .orderBy(desc(complianceDocumentVersions.versionNumber));
  }

  async getLatestComplianceDocVersion(documentId: string): Promise<ComplianceDocumentVersion | undefined> {
    const [result] = await db.select().from(complianceDocumentVersions)
      .where(eq(complianceDocumentVersions.documentId, documentId))
      .orderBy(desc(complianceDocumentVersions.versionNumber))
      .limit(1);
    return result;
  }

  async updateComplianceDocVersion(id: string, data: Partial<InsertComplianceDocumentVersion>): Promise<ComplianceDocumentVersion> {
    const [result] = await db.update(complianceDocumentVersions).set(data).where(eq(complianceDocumentVersions.id, id)).returning();
    return result;
  }

  async deleteComplianceDocVersion(id: string): Promise<void> {
    await db.delete(complianceDocumentVersions).where(eq(complianceDocumentVersions.id, id));
  }

  async createDocAckAssignment(data: InsertDocAckAssignment): Promise<DocAckAssignment> {
    const [result] = await db.insert(docAckAssignments).values(data).returning();
    return result;
  }

  async getDocAckAssignmentsByVersion(documentVersionId: string): Promise<DocAckAssignment[]> {
    return db.select().from(docAckAssignments)
      .where(eq(docAckAssignments.documentVersionId, documentVersionId))
      .orderBy(desc(docAckAssignments.createdAt));
  }

  async getDocAckAssignmentsByOrg(orgId: string): Promise<DocAckAssignment[]> {
    return db.select().from(docAckAssignments)
      .where(eq(docAckAssignments.orgId, orgId))
      .orderBy(desc(docAckAssignments.createdAt));
  }

  async getDocAckAssignmentsByUser(userId: string): Promise<DocAckAssignment[]> {
    return db.select().from(docAckAssignments)
      .where(eq(docAckAssignments.assignedToUserId, userId))
      .orderBy(desc(docAckAssignments.createdAt));
  }

  async updateDocAckAssignment(id: string, data: Partial<InsertDocAckAssignment>): Promise<DocAckAssignment> {
    const [result] = await db.update(docAckAssignments).set({ ...data, updatedAt: new Date() }).where(eq(docAckAssignments.id, id)).returning();
    return result;
  }

  async getDocAckAssignment(id: string): Promise<DocAckAssignment | undefined> {
    const [result] = await db.select().from(docAckAssignments).where(eq(docAckAssignments.id, id));
    return result;
  }

  async getDocAckAssignmentByUserAndVersion(userId: string, documentVersionId: string): Promise<DocAckAssignment | undefined> {
    const [result] = await db.select().from(docAckAssignments)
      .where(and(eq(docAckAssignments.assignedToUserId, userId), eq(docAckAssignments.documentVersionId, documentVersionId)));
    return result;
  }

  async createDocAcknowledgement(data: InsertDocAcknowledgement): Promise<DocAcknowledgement> {
    const [result] = await db.insert(docAcknowledgements).values(data).returning();
    return result;
  }

  async getDocAcknowledgementsByVersion(documentVersionId: string): Promise<DocAcknowledgement[]> {
    return db.select().from(docAcknowledgements)
      .where(eq(docAcknowledgements.documentVersionId, documentVersionId))
      .orderBy(desc(docAcknowledgements.acknowledgedAt));
  }

  async getDocAcknowledgementsByOrg(orgId: string): Promise<DocAcknowledgement[]> {
    return db.select().from(docAcknowledgements)
      .where(eq(docAcknowledgements.orgId, orgId))
      .orderBy(desc(docAcknowledgements.acknowledgedAt));
  }

  async getDocAcknowledgementByUserAndVersion(userId: string, documentVersionId: string): Promise<DocAcknowledgement | undefined> {
    const [result] = await db.select().from(docAcknowledgements)
      .where(and(eq(docAcknowledgements.userId, userId), eq(docAcknowledgements.documentVersionId, documentVersionId)));
    return result;
  }

  async getAssignOnHireComplianceDocs(orgId: string): Promise<ComplianceDocument[]> {
    return db.select().from(complianceDocuments)
      .where(and(
        eq(complianceDocuments.orgId, orgId),
        eq(complianceDocuments.status, "PUBLISHED"),
        eq(complianceDocuments.assignOnHire, true)
      ));
  }

  async getLatestPublishedVersion(documentId: string): Promise<ComplianceDocumentVersion | undefined> {
    const [result] = await db.select().from(complianceDocumentVersions)
      .where(and(
        eq(complianceDocumentVersions.documentId, documentId),
        isNotNull(complianceDocumentVersions.publishedAt)
      ))
      .orderBy(desc(complianceDocumentVersions.versionNumber))
      .limit(1);
    return result;
  }
}

export const storage = new DatabaseStorage();
