import { Router } from 'express';
import { z } from 'zod';
import { SUPPORT_TOPICS_META } from '../../config/catalog.js';
import { storageService } from '../../config/storage.js';
import { getPrisma } from '../../db/prisma.js';
import { authenticate, requireRole } from '../../middlewares/auth.js';
import { upload } from '../../middlewares/upload.js';
import { validateBody } from '../../middlewares/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { generatePrefixedId } from '../../utils/crypto.js';
import { NotFoundError } from '../../utils/errors.js';
import { notifyAllAdmins } from '../admin/adminShared.js';

const createTicketSchema = z.object({
  category: z.string().trim().min(2).default('earnings'),
  topic: z.string().trim().optional(),
  rideId: z.string().optional(),
  txnReference: z.string().optional(),
  disputedAmountInr: z.coerce.number().nonnegative().optional(),
  description: z.string().trim().min(5),
});

const replySchema = z.object({
  message: z.string().trim().min(2),
});

export const driverSupportRouter = Router();

driverSupportRouter.use(authenticate, requireRole('captain', 'admin'));

driverSupportRouter.get(
  '/topics',
  asyncHandler(async (_req, res) => {
    res.json({ topics: SUPPORT_TOPICS_META });
  })
);

driverSupportRouter.get(
  '/tickets',
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    const tickets = await prisma.supportTicket.findMany({
      where: { userId: req.user!.userId, roleScope: 'captain' },
      include: { responses: { orderBy: { createdAt: 'asc' } } },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ tickets });
  })
);

driverSupportRouter.post(
  '/tickets',
  upload.single('attachment'),
  validateBody(createTicketSchema),
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    let attachmentUrl: string | null = null;
    let attachmentName: string | null = null;

    if (req.file) {
      const saved = await storageService.saveBuffer({
        folder: 'support-driver',
        originalName: req.file.originalname,
        mimeType: req.file.mimetype,
        buffer: req.file.buffer,
      });
      attachmentUrl = saved.publicUrl;
      attachmentName = saved.originalName;
    }

    const ticketCode = `ART-${Math.floor(100000 + Math.random() * 900000)}`;
    const ticket = await prisma.supportTicket.create({
      data: {
        id: generatePrefixedId('TCK'),
        ticketCode,
        userId: req.user!.userId,
        roleScope: 'captain',
        category: req.body.category,
        topic: req.body.topic ?? req.body.category,
        rideId: req.body.rideId ?? null,
        txnReference: req.body.txnReference ?? null,
        disputedAmountInr:
          req.body.disputedAmountInr !== undefined
            ? req.body.disputedAmountInr.toFixed(2)
            : null,
        description: req.body.description,
        attachmentUrl,
        attachmentName,
        status: 'open',
        responses: {
          create: {
            id: generatePrefixedId('TR'),
            senderRole: 'support',
            message: `Captain Support Ticket ${ticketCode} logged. Partner Ops will review shortly.`,
          },
        },
      },
      include: { responses: true },
    });

    await notifyAllAdmins({
      kind: 'sos',
      category: 'system_alert',
      title: `Captain Support Ticket ${ticketCode}`,
      message: `${req.body.topic ?? req.body.category}: ${req.body.description}`,
      targetRoute: '/safety',
      targetEntityId: ticket.id,
      severity: 'warning',
      socketEvent: 'admin:support_ticket',
    });

    res.status(201).json(ticket);
  })
);

driverSupportRouter.get(
  '/tickets/:ticketId',
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    const ticket = await prisma.supportTicket.findUnique({
      where: { id: req.params.ticketId },
      include: { responses: { orderBy: { createdAt: 'asc' } } },
    });
    if (!ticket || ticket.userId !== req.user!.userId) {
      throw new NotFoundError('Support ticket not found.');
    }
    res.json(ticket);
  })
);

driverSupportRouter.post(
  '/tickets/:ticketId/responses',
  validateBody(replySchema),
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    const ticket = await prisma.supportTicket.findUnique({
      where: { id: req.params.ticketId },
    });
    if (!ticket || ticket.userId !== req.user!.userId) {
      throw new NotFoundError('Support ticket not found.');
    }
    const response = await prisma.supportTicketResponse.create({
      data: {
        id: generatePrefixedId('TR'),
        ticketId: ticket.id,
        senderRole: 'driver',
        message: req.body.message,
      },
    });
    res.status(201).json(response);
  })
);
