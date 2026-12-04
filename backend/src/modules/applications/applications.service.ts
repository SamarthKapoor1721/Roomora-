import fs from 'node:fs';
import path from 'node:path';
import { env } from '../../config/env';
import { Prisma } from '@prisma/client';
import { ownerApplicationOrThrow } from '../../lib/access';
import { aiClient } from '../../lib/aiClient';
import { badRequest, conflict, forbidden, notFound } from '../../lib/errors';
import { notify } from '../../lib/notify';
import { parsePage } from '../../lib/pagination';
import { prisma } from '../../lib/prisma';
import { activeRoomOccupancy, effectiveFood, remainingApplicationSpots } from '../rooms/rooms.service';
import { assignmentsService } from '../assignments/assignments.service';
import { MAX_PROOF_COUNT, REQUIRED_DOCUMENTS } from './applications.schema';
import { proofSubmissionReceipt } from './proofSubmission';
import { assessEligibility } from './screening';

const ACTIVE_STATUSES: Prisma.ApplicationWhereInput['status'][] = [
  'SUBMITTED',
  'DOCS_PENDING',
  'UNDER_AI_REVIEW',
  'AI_COMPLETE',
  'OWNER_REVIEW',
];

function checkApplicationOccupants(room: Parameters<typeof remainingApplicationSpots>[0], occupants: number) {
  const remaining = remainingApplicationSpots(room);
  if (!remaining) throw conflict('No spots remain in this room.');
  if (occupants > remaining) throw badRequest(`Only ${remaining} ${remaining === 1 ? 'spot is' : 'spots are'} available in this room.`);
}

async function draftTransaction<T>(work: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
  try { return await prisma.$transaction(work); }
  catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034') {
      throw conflict('The application changed in another request. Refresh and try again.');
    }
    throw error;
  }
}

export const applicationsService = {
  // ---------- Tenant actions ----------
  async apply(tenantId: string, input: Record<string, unknown>) {
    const room = await prisma.room.findUnique({
      where: { id: input.roomId as string },
      include: { property: true, assignments: activeRoomOccupancy },
    });
    if (!room) throw notFound('Room not found');
    if (!room.applicationsOpen) throw conflict('Applications are not open for this room');
    if (room.status === 'INACTIVE') throw conflict('This room is not available');

    const existing = await prisma.application.findFirst({
      where: {
        tenantId,
        roomId: room.id,
        status: { in: ACTIVE_STATUSES as never },
      },
    });
    if (existing) throw conflict('You already have an active application for this room');

    const alreadyAssigned = await prisma.roomAssignment.findFirst({
      where: { tenantId, roomId: room.id, isActive: true },
    });
    if (alreadyAssigned) throw conflict('You are already assigned to this room');

    checkApplicationOccupants(room, (input.occupants as number) ?? 1);

    const food = effectiveFood(room, room.property);
    const foodOptIn = food.foodEnabled ? Boolean(input.foodOptIn) : false;

    const application = await prisma.application.create({
      data: {
        roomId: room.id,
        tenantId,
        status: 'DOCS_PENDING',
        applicantName: input.applicantName as string,
        dateOfBirth: input.dateOfBirth as string,
        monthlyIncome: (input.monthlyIncome as number) ?? null,
        employmentStatus: (input.employmentStatus as string) ?? null,
        employerName: (input.employerName as string) ?? null,
        currentState: input.currentState as string | undefined,
        currentCity: input.currentCity as string | undefined,
        currentAddress: (input.currentAddress as string) ?? null,
        moveInDate: (input.moveInDate as Date) ?? null,
        occupants: (input.occupants as number) ?? 1,
        hasFamilyMembers: Boolean(input.hasFamilyMembers),
        familyDetails: input.hasFamilyMembers ? (input.familyDetails as string) : null,
        hasPets: Boolean(input.hasPets),
        smoker: Boolean(input.smoker),
        notes: (input.notes as string) ?? null,
        foodOptIn,
        plannedProofCount: (input.plannedProofCount as number | undefined) ?? REQUIRED_DOCUMENTS.length,
        submittedAt: new Date(),
      },
    });

    await notify({
      userId: room.property.ownerId,
      type: 'APPLICATION_UPDATE',
      title: 'New tenant application',
      body: `A tenant applied for ${room.name}. Awaiting documents.`,
      relatedType: 'APPLICATION',
      relatedId: application.id,
    });

    return application;
  },

  async updateDraft(tenantId: string, id: string, input: Record<string, unknown>) {
    const app = await this.tenantAppOrThrow(tenantId, id);
    if (!['DOCS_PENDING', 'SUBMITTED'].includes(app.status)) {
      throw conflict('Application can no longer be edited');
    }
    const hasFamilyMembers = (input.hasFamilyMembers as boolean | undefined) ?? app.hasFamilyMembers;
    const familyDetails = (input.familyDetails as string | undefined) ?? app.familyDetails;
    const occupants = (input.occupants as number | undefined) ?? app.occupants;
    if (input.occupants !== undefined) {
      const room = await prisma.room.findUniqueOrThrow({ where: { id: app.roomId }, include: { assignments: activeRoomOccupancy } });
      checkApplicationOccupants(room, occupants);
    }
    if (hasFamilyMembers && (!familyDetails || familyDetails.trim().length < 10 || occupants < 2)) {
      throw badRequest('Describe the family members moving in and include them in the occupant count');
    }
    if (!hasFamilyMembers && input.familyDetails) throw badRequest('Select the family members checkbox to add these details');
    if (typeof input.plannedProofCount === 'number') {
      const plannedProofCount = input.plannedProofCount;
      return draftTransaction(async (tx) => {
        const current = await tx.application.findUnique({ where: { id } });
        if (!current || current.tenantId !== tenantId) throw notFound('Application not found');
        if (!['DOCS_PENDING', 'SUBMITTED'].includes(current.status)) throw conflict('Application can no longer be edited');
        const updated = await tx.application.update({ where: { id }, data: { ...input, ...(hasFamilyMembers ? {} : { familyDetails: null }) } as never });
        const uploaded = await tx.applicationDocument.count({ where: { applicationId: id } });
        if (plannedProofCount < uploaded) throw badRequest('The proof count cannot be lower than the files already uploaded. Remove extra files first.');
        return updated;
      });
    }
    const updated = await prisma.application.updateMany({
      where: { id, tenantId, status: { in: ['DOCS_PENDING', 'SUBMITTED'] } },
      data: { ...input, ...(hasFamilyMembers ? {} : { familyDetails: null }) } as never,
    });
    if (!updated.count) throw conflict('Application can no longer be edited');
    return prisma.application.findUniqueOrThrow({ where: { id } });
  },

  async remove(tenantId: string, id: string) {
    const documents = await draftTransaction(async (tx) => {
      const app = await tx.application.findFirst({ where: { id, tenantId }, include: { documents: true, assignments: true } });
      if (!app) throw notFound('Application not found');
      if (app.status === 'UNDER_AI_REVIEW') throw conflict('Wait until screening finishes before deleting this application');
      if (app.assignments.length || app.status === 'APPROVED') throw conflict('Applications linked to a tenancy cannot be deleted');
      await tx.notification.deleteMany({ where: { relatedType: 'APPLICATION', relatedId: id } });
      await tx.warning.deleteMany({ where: { relatedType: 'APPLICATION', relatedId: id } });
      await tx.application.delete({ where: { id } });
      return app.documents;
    });
    for (const document of documents) {
      const absolute = path.resolve(env.upload.dir, document.path);
      const relative = path.relative(env.upload.dir, absolute);
      if (relative.startsWith('..') || path.isAbsolute(relative)) continue;
      await fs.promises.unlink(absolute).catch((error: NodeJS.ErrnoException) => {
        if (error.code !== 'ENOENT') console.error('Failed to delete application file', document.id, error.code);
      });
    }
  },

  async withdraw(tenantId: string, id: string) {
    const app = await this.tenantAppOrThrow(tenantId, id);
    if (['APPROVED', 'REJECTED', 'WITHDRAWN'].includes(app.status)) {
      throw conflict('Application is already finalised');
    }
    return prisma.application.update({ where: { id }, data: { status: 'WITHDRAWN' } });
  },

  async addDocument(
    tenantId: string,
    id: string,
    file: Express.Multer.File,
    type: string,
    relPath: string,
  ) {
    try {
      const handle = await fs.promises.open(file.path, 'r');
      try {
        const header = Buffer.alloc(5);
        const { bytesRead } = await handle.read(header, 0, header.length, 0);
        if (file.mimetype !== 'application/pdf' || bytesRead !== 5 || header.toString() !== '%PDF-') {
          throw badRequest('Application documents must contain a valid PDF file');
        }
      } finally { await handle.close(); }
      return await prisma.$transaction(async (tx) => {
        const app = await tx.application.findUnique({ where: { id } });
        if (!app) throw notFound('Application not found');
        if (app.tenantId !== tenantId) throw forbidden('This is not your application');
        if (!['DOCS_PENDING', 'SUBMITTED'].includes(app.status)) throw conflict('Documents are locked once screening has started');
        // Serialize uploads so parallel requests cannot use the same remaining slots.
        await tx.application.update({ where: { id }, data: { updatedAt: new Date() } });
        const documents = await tx.applicationDocument.findMany({
          where: { applicationId: id }, select: { type: true, mimeType: true },
        });
        if (documents.length >= MAX_PROOF_COUNT) throw badRequest(`You can upload up to ${MAX_PROOF_COUNT} documents. Remove a file to make room.`);
        const providedTypes = new Set<string>(documents.filter((doc) => doc.mimeType === 'application/pdf').map((doc) => doc.type));
        providedTypes.add(type);
        const slotsNeeded = REQUIRED_DOCUMENTS.filter((required) => !providedTypes.has(required)).length;
        if (documents.length + 1 + slotsNeeded > MAX_PROOF_COUNT) throw badRequest('Upload the missing required proofs first.');
        return tx.applicationDocument.create({ data: {
          applicationId: id, type: type as never, originalName: file.originalname,
          storedName: file.filename, mimeType: file.mimetype, sizeBytes: file.size, path: relPath,
        } });
      });
    } catch (error) {
      await fs.promises.unlink(file.path).catch(() => undefined);
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034') {
        throw conflict('Another upload is in progress. Please retry this file.');
      }
      throw error;
    }
  },

  async removeDocument(tenantId: string, id: string, docId: string) {
    return draftTransaction(async (tx) => {
      const app = await tx.application.findUnique({ where: { id } });
      if (!app || app.tenantId !== tenantId) throw notFound('Application not found');
      if (!['DOCS_PENDING', 'SUBMITTED'].includes(app.status)) throw conflict('Documents are locked once screening has started');
      await tx.application.update({ where: { id }, data: { updatedAt: new Date() } });
      const doc = await tx.applicationDocument.findFirst({ where: { id: docId, applicationId: id } });
      if (!doc) throw notFound('Document not found');
      await tx.applicationDocument.delete({ where: { id: docId } });
    });
  },

  /** Tenant submits for AI screening once documents are uploaded. */
  async submitForScreening(tenantId: string, id: string) {
    await draftTransaction(async (tx) => {
      const app = await tx.application.findFirst({ where: { id, tenantId }, include: { documents: true } });
      if (!app) throw notFound('Application not found');
      if (!['DOCS_PENDING', 'SUBMITTED'].includes(app.status)) throw conflict(`Application cannot be screened from status ${app.status}`);
      const pdfs = app.documents.filter((doc) => doc.mimeType === 'application/pdf');
      const providedTypes = new Set(pdfs.map((doc) => doc.type));
      const missing = REQUIRED_DOCUMENTS.filter((type) => !providedTypes.has(type));
      if (missing.length > 0) throw badRequest(`Upload all required documents before screening. Missing: ${missing.join(', ')}`);
      await tx.application.update({ where: { id }, data: { status: 'UNDER_AI_REVIEW', plannedProofCount: pdfs.length } });
    });

    // Run AI screening (eligibility + doc verification + summary). Non-blocking
    // for the request would need a queue; here we await but each call has its
    // own fallback so it always resolves quickly enough.
    await runAiScreening(id);

    return prisma.application.findUnique({
      where: { id },
      include: { eligibility: true, docVerification: true, summary: true },
    });
  },

  // ---------- Tenant reads ----------
  async listForTenant(tenantId: string, query: Record<string, unknown>) {
    const { skip, take, page, pageSize } = parsePage(query);
    const where: Prisma.ApplicationWhereInput = { tenantId };
    if (query.status) where.status = query.status as never;

    const [items, total] = await Promise.all([
      prisma.application.findMany({
        where,
        skip,
        take,
        orderBy: { createdAt: 'desc' },
        include: {
          room: { include: { property: { select: { name: true, city: true } } } },
          eligibility: { select: { source: true, score: true, scoreLabel: true, recommendation: true } },
          docVerification: { select: { source: true, overallStatus: true, consistencyScore: true } },
          _count: { select: { documents: true } },
        },
      }),
      prisma.application.count({ where }),
    ]);
    return { items, meta: { page, pageSize, total } };
  },

  async getForTenant(tenantId: string, id: string) {
    const app = await prisma.application.findFirst({
      where: { id, tenantId },
      include: {
        room: { include: { property: true, assignments: activeRoomOccupancy } },
        documents: true,
        eligibility: true,
        docVerification: true,
        summary: true,
        assignments: { take: 1 },
      },
    });
    if (!app) throw notFound('Application not found');
    const { assignments, room: { assignments: activeAssignments, ...room }, ...result } = app;
    return {
      ...result,
      room: { ...room, applicationSpotsAvailable: remainingApplicationSpots({ ...room, assignments: activeAssignments }) },
      assignment: assignments[0] ?? null,
    };
  },

  // ---------- Owner reads ----------
  async listForOwner(ownerId: string, query: Record<string, unknown>) {
    const { skip, take, page, pageSize } = parsePage(query);
    const where: Prisma.ApplicationWhereInput = { room: { property: { ownerId } } };
    if (query.status) where.status = query.status as never;
    if (query.roomId) where.roomId = query.roomId as string;
    if (query.propertyId) where.room = { property: { ownerId }, propertyId: query.propertyId as string };

    const [items, total] = await Promise.all([
      prisma.application.findMany({
        where,
        skip,
        take,
        orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
        include: {
          tenant: { select: { id: true, fullName: true, email: true, phone: true } },
          room: { include: { property: { select: { id: true, name: true } } } },
          eligibility: true,
          docVerification: true,
          summary: true,
          _count: { select: { documents: true } },
        },
      }),
      prisma.application.count({ where }),
    ]);
    return { items, meta: { page, pageSize, total } };
  },

  async getForOwner(ownerId: string, id: string) {
    return ownerApplicationOrThrow(ownerId, id);
  },

  /** Owner can re-trigger AI screening (advisory only). */
  async rerunAi(ownerId: string, id: string) {
    const app = await ownerApplicationOrThrow(ownerId, id);
    if (['APPROVED', 'REJECTED', 'WITHDRAWN'].includes(app.status)) {
      throw conflict('Cannot rescreen a finalised application');
    }
    await runAiScreening(id);
    return prisma.application.findUnique({
      where: { id },
      include: { eligibility: true, docVerification: true, summary: true },
    });
  },

  /**
   * Owner's manual decision. This is the ONLY place an application is approved
   * or rejected. AI never calls this.
   */
  async decide(ownerId: string, id: string, input: Record<string, unknown>) {
    const app = await ownerApplicationOrThrow(ownerId, id);
    if (['APPROVED', 'REJECTED', 'WITHDRAWN'].includes(app.status)) {
      throw conflict(`Application already ${app.status.toLowerCase()}`);
    }

    if (input.decision === 'REJECT') {
      const updated = await prisma.application.update({
        where: { id },
        data: {
          status: 'REJECTED',
          decidedAt: new Date(),
          decidedById: ownerId,
          decisionReason: (input.reason as string) ?? null,
        },
      });
      await notify({
        userId: app.tenantId,
        type: 'APPLICATION_UPDATE',
        title: 'Application decision',
        body: `Your application for ${app.room.name} was not approved.${input.reason ? ` Reason: ${input.reason}` : ''}`,
        relatedType: 'APPLICATION',
        relatedId: id,
      });
      return { application: updated };
    }

    // APPROVE -> assign tenant to room + create lease
    const lease = input.lease as
      | { startDate: Date; endDate: Date; rentDueDay: number; monthlyRent?: number; foodOptIn?: boolean; terms?: string }
      | undefined;
    if (!lease) throw badRequest('Lease details are required to approve an application');
    if (lease.endDate <= lease.startDate) throw badRequest('Lease end date must be after start date');

    const result = await assignmentsService.assignFromApplication(ownerId, {
      applicationId: id,
      lease,
    });

    await notify({
      userId: app.tenantId,
      type: 'APPLICATION_UPDATE',
      title: 'Application approved',
      body: `Your application for ${app.room.name} was approved. You have been assigned to the room.`,
      relatedType: 'APPLICATION',
      relatedId: id,
    });

    return result;
  },

  // ---------- helpers ----------
  async tenantAppOrThrow(tenantId: string, id: string) {
    const app = await prisma.application.findUnique({ where: { id } });
    if (!app) throw notFound('Application not found');
    if (app.tenantId !== tenantId) throw forbidden('This is not your application');
    return app;
  },
};

/**
 * Inspects document content, calculates evidence-based eligibility, and writes
 * an advisory summary. AI failures leave proofs unverified. On completion the
 * application moves to OWNER_REVIEW; the owner decides.
 */
export async function runAiScreening(applicationId: string): Promise<void> {
  const app = await prisma.application.findUnique({
    where: { id: applicationId },
    include: {
      tenant: true,
      room: { include: { property: true } },
      documents: true,
    },
  });
  if (!app) return;

  const room = app.room;

  // 1. Document verification (content extraction + applicant consistency)
  const docVerify = await aiClient.verifyDocuments({
    applicant: {
      fullName: app.applicantName ?? app.tenant.fullName,
      dateOfBirth: app.dateOfBirth,
      currentAddress: app.currentAddress,
      monthlyIncome: app.monthlyIncome ? Number(app.monthlyIncome) : null,
    },
    documents: await Promise.all(app.documents.map(async (d) => {
      let contentBase64: string | undefined;
      const absolute = path.resolve(env.upload.dir, d.path);
      const relative = path.relative(env.upload.dir, absolute);
      if (!relative.startsWith('..') && !path.isAbsolute(relative)) {
        try {
          const stat = await fs.promises.stat(absolute);
          if (stat.isFile() && stat.size <= env.upload.maxBytes) {
            contentBase64 = (await fs.promises.readFile(absolute)).toString('base64');
          }
        } catch { /* Missing files remain unverified; never infer from the filename. */ }
      }
      return { id: d.id, type: d.type, originalName: d.originalName, mimeType: d.mimeType, contentBase64 };
    })),
    requiredDocuments: [...REQUIRED_DOCUMENTS],
  });

  const submissionReceipt = proofSubmissionReceipt(app.documents, docVerify.documentResults ?? []);
  const extractedFields = { ...docVerify.extractedFields, submissionReceipt };
  await prisma.docVerificationResult.upsert({
    where: { applicationId },
    create: {
      applicationId,
      source: docVerify.source,
      overallStatus: docVerify.overallStatus,
      consistencyScore: docVerify.consistencyScore,
      extractedFields: extractedFields as never,
      inconsistencies: docVerify.inconsistencies,
      missingDocuments: docVerify.missingDocuments,
      notes: docVerify.notes,
      rawResponse: docVerify.raw as never,
      model: docVerify.model,
    },
    update: {
      source: docVerify.source,
      overallStatus: docVerify.overallStatus,
      consistencyScore: docVerify.consistencyScore,
      extractedFields: extractedFields as never,
      inconsistencies: docVerify.inconsistencies,
      missingDocuments: docVerify.missingDocuments,
      notes: docVerify.notes,
      rawResponse: docVerify.raw as never,
      model: docVerify.model,
    },
  });

  // Persist fresh per-file results, including resetting stale results on a re-run.
  for (const document of app.documents) {
    const result = docVerify.documentResults?.find((item) => item.id === document.id && item.type === document.type);
    await prisma.applicationDocument.update({
      where: { id: document.id },
      data: {
        verification: result?.status ?? 'PENDING',
        extractedData: result ? {
          ...result.extractedFields,
          ...(result.fieldChecks ? { fieldChecks: result.fieldChecks } : {}),
          reviewReason: result.reason,
        } as Prisma.InputJsonValue : {},
      },
    });
  }

  // 2. Eligibility is calculated only after inspecting actual document content.
  const eligibility = assessEligibility(app, room, docVerify);
  await prisma.eligibilityAssessment.upsert({
    where: { applicationId },
    create: {
      applicationId,
      source: eligibility.source,
      score: eligibility.score,
      scoreLabel: eligibility.scoreLabel,
      recommendation: eligibility.recommendation,
      reasons: eligibility.reasons,
      warnings: eligibility.warnings,
      missingRequirements: eligibility.missingRequirements,
      rawResponse: eligibility.raw as never,
      model: eligibility.model,
    },
    update: {
      source: eligibility.source,
      score: eligibility.score,
      scoreLabel: eligibility.scoreLabel,
      recommendation: eligibility.recommendation,
      reasons: eligibility.reasons,
      warnings: eligibility.warnings,
      missingRequirements: eligibility.missingRequirements,
      rawResponse: eligibility.raw as never,
      model: eligibility.model,
    },
  });

  // The review already contains the evidence. Build the summary without another model call.
  const summary = {
    source: 'RULE_BASED_FALLBACK' as const,
    summary: [
      submissionReceipt.description,
      `The application matched ${eligibility.score}% of the screening criteria.`,
      eligibility.recommendation === 'REVIEW' ? 'The application needs manual review.' : 'The decision is with the property owner.',
      app.hasFamilyMembers ? `The applicant reports ${app.occupants} occupants including family or relatives.` : '',
    ].filter(Boolean).join(' '),
    highlights: eligibility.reasons,
    concerns: eligibility.warnings,
    model: null,
  };
  await prisma.applicationSummary.upsert({
    where: { applicationId },
    create: { applicationId, ...summary },
    update: summary,
  });

  // Hand off to the owner. AI results are advisory; owner decides.
  await prisma.application.update({
    where: { id: applicationId },
    data: { status: 'OWNER_REVIEW' },
  });

  await notify({
    userId: room.property.ownerId,
    type: 'APPLICATION_UPDATE',
    title: eligibility.recommendation === 'REVIEW' ? 'Manual application review needed' : 'AI screening complete',
    body: eligibility.recommendation === 'REVIEW'
      ? `Document or applicant details need manual review for an application on ${room.name}.`
      : `AI screening finished for an application on ${room.name}. Review and make your decision.`,
    relatedType: 'APPLICATION',
    relatedId: applicationId,
  });
}
