import { Router } from 'express';
import { z } from 'zod';
import { storageService } from '../../config/storage.js';
import { getPrisma } from '../../db/prisma.js';
import { authenticate, requireRole } from '../../middlewares/auth.js';
import { uploadMiddleware } from '../../middlewares/upload.js';
import { validateBody } from '../../middlewares/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { NotFoundError } from '../../utils/errors.js';
import { buildPaginatedResponse, parsePagination } from '../../utils/pagination.js';

const createTicketSchema = z.object({
  issueCategory: z.string().trim().min(2),
  rideId: z.string().optional(),
  txnReference: z.string().optional(),
  disputedAmountInr: z.coerce.number().nonnegative().optional(),
  description: z.string().trim().min(5, 'Describe the issue in at least 5 characters.'),
});

const replySchema = z.object({
  message: z.string().trim().min(1),
});

export const supportRouter = Router();

supportRouter.use(authenticate, requireRole('captain', 'admin'));

supportRouter.get('/categories', (_req, res) => {
  res.json({
    categories: [
      'UPI Paid but Unsettled',
      'Missing Surge / Pass Bonus',
      'Incorrect Deduction',
      'Cancelled Ride Fee Missing',
      'Document Verification Help',
      'On-Trip Safety & Emergency Desk',
    ],
  });
});

supportRouter.get(
  '/tickets',
  asyncHandler(async (req, res) => {
    const params = parsePagination(req.query);
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const where = {
      driverId: req.user!.userId,
      ...(status ? { status } : {}),
    };

    const [items, total] = await Promise.all([
      getPrisma().supportTicket.findMany({
        where,
        include: { responses: { orderBy: { createdAt: 'asc' } } },
        orderBy: { createdAt: 'desc' },
        skip: params.skip,
        take: params.limit,
      }),
      getPrisma().supportTicket.count({ where }),
    ]);

    res.json(buildPaginatedResponse(items, total, params));
  })
);

supportRouter.get(
  '/tickets/:ticketId',
  asyncHandler(async (req, res) => {
    const ticket = await getPrisma().supportTicket.findFirst({
      where: {
        OR: [{ id: req.params.ticketId }, { ticketCode: req.params.ticketId }],
        driverId: req.user!.userId,
      },
      include: { responses: { orderBy: { createdAt: 'asc' } } },
    });
    if (!ticket) throw new NotFoundError('Support ticket not found.');
    res.json(ticket);
  })
);

supportRouter.post(
  '/tickets',
  uploadMiddleware.single('attachment'),
  validateBody(createTicketSchema),
  asyncHandler(async (req, res) => {
    const body = req.body as z.infer<typeof createTicketSchema>;
    let attachmentUrl: string | null = null;
    let attachmentName: string | null = null;
    if (req.file) {
      const saved = await storageService.saveUploadedFile(
        req.file,
        `drivers/${req.user!.userId}/tickets`
      );
      attachmentUrl = saved.url;
      attachmentName = saved.fileName;
    }

    const ticketCode = `ART-${Math.floor(1000 + Math.random() * 8999)}`;
    const created = await getPrisma().supportTicket.create({
      data: {
        ticketCode,
        driverId: req.user!.userId,
        issueCategory: body.issueCategory,
        rideId: body.rideId ?? null,
        txnReference: body.txnReference ?? null,
        disputedAmountInr:
          body.disputedAmountInr !== undefined ? String(body.disputedAmountInr) : null,
        description: body.description,
        attachmentUrl,
        attachmentName,
        status: 'open',
      },
      include: { responses: true },
    });

    res.status(201).json(created);
  })
);

supportRouter.post(
  '/tickets/:ticketId/responses',
  validateBody(replySchema),
  asyncHandler(async (req, res) => {
    const ticket = await getPrisma().supportTicket.findFirst({
      where: { id: req.params.ticketId, driverId: req.user!.userId },
    });
    if (!ticket && req.user!.role !== 'admin') {
      throw new NotFoundError('Support ticket not found.');
    }

    const reply = await getPrisma().supportTicketResponse.create({
      data: {
        ticketId: req.params.ticketId,
        senderRole: req.user!.role === 'admin' ? 'support' : 'driver',
        senderId: req.user!.userId,
        message: req.body.message,
      },
    });
    res.status(201).json(reply);
  })
);
