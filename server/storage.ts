import { eq, and, desc, gte, lte, or, ne, sql, inArray, isNull } from "drizzle-orm";
import { db } from "./db";
import {
  organizations, users, moduleTemplates, quizQuestions,
  assignments, quizAttempts, certificates, auditEvents, exportJobs, trackLabels,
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
}

export const storage = new DatabaseStorage();
