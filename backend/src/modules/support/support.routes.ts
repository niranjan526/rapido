import { Router } from 'express';
import { z } from 'zod';
import { SUPPORT_TOPICS_META } from '../../config/catalog.js';
import { storageService } from '../../config/storage.js';
import { getPrisma } from '../../db/prisma.js';
import { authenticate, optionalAuthenticate } from '../../middlewares/auth.js';
import { upload } from '../../middlewares/upload.js';
import { validateBody } from '../../middlewares/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { generatePrefixedId } from '../../utils/crypto.js';
import { notifyAllAdmins } from '../admin/adminShared.js';

const createTicketSchema = z.object({
  topic: z.string().trim().min(2).default('General Help'),
  category: z.string().trim().optional(),
  rideId: z.string().optional(),
  description: z.string().trim().min(5, 'Describe your issue clearly.'),
});

const chatMessageSchema = z
  .object({
    message: z.string().trim().min(1).optional(),
    text: z.string().trim().min(1).optional(),
    action: z.string().trim().optional(),
  })
  .refine((d) => Boolean(d.message || d.text), {
    message: 'Message text is required.',
  });

export const supportRouter = Router();

supportRouter.get(
  '/topics',
  asyncHandler(async (_req, res) => {
    res.json({ topics: SUPPORT_TOPICS_META });
  })
);

supportRouter.get(
  '/tickets',
  optionalAuthenticate,
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    const userId = req.user?.userId ?? 'usr-101';
    const tickets = await prisma.supportTicket.findMany({
      where: { userId, roleScope: 'customer' },
      include: { responses: { orderBy: { createdAt: 'asc' } } },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ tickets });
  })
);

supportRouter.get(
  '/tickets/:ticketId',
  authenticate,
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    const ticket = await prisma.supportTicket.findFirst({
      where: { id: req.params.ticketId, userId: req.user!.userId },
      include: { responses: { orderBy: { createdAt: 'asc' } } },
    });
    res.json(ticket);
  })
);

supportRouter.post(
  '/tickets',
  authenticate,
  upload.single('attachment'),
  validateBody(createTicketSchema),
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    let attachmentUrl: string | null = null;
    let attachmentName: string | null = null;

    if (req.file) {
      const saved = await storageService.saveBuffer({
        folder: 'support-customer',
        originalName: req.file.originalname,
        mimeType: req.file.mimetype,
        buffer: req.file.buffer,
      });
      attachmentUrl = saved.publicUrl;
      attachmentName = saved.originalName;
    }

    const ticketCode = `TKT-${Math.floor(100000 + Math.random() * 900000)}`;
    const ticket = await prisma.supportTicket.create({
      data: {
        id: generatePrefixedId('TCK'),
        ticketCode,
        userId: req.user!.userId,
        roleScope: 'customer',
        category: req.body.category ?? 'customer_support',
        topic: req.body.topic,
        rideId: req.body.rideId ?? null,
        description: req.body.description,
        attachmentUrl,
        attachmentName,
        status: 'open',
        responses: {
          create: {
            id: generatePrefixedId('TR'),
            senderRole: 'support',
            message: `Ticket ${ticketCode} received. Our support specialist will respond shortly.`,
          },
        },
      },
      include: { responses: true },
    });

    await notifyAllAdmins({
      kind: 'sos',
      category: 'system_alert',
      title: `Customer Support Ticket ${ticketCode}`,
      message: `${req.body.topic}: ${req.body.description}`,
      targetRoute: '/safety',
      targetEntityId: ticket.id,
      severity: 'warning',
      socketEvent: 'admin:support_ticket',
    });

    res.status(201).json(ticket);
  })
);

const listChatHandler = asyncHandler(async (req, res) => {
  const prisma = getPrisma();
  const userId = req.user?.userId ?? 'usr-101';
  const messages = await prisma.supportChatMessage.findMany({
    where: { userId },
    orderBy: { createdAt: 'asc' },
    take: 100,
  });
  res.json({
    messages: messages.map((m) => ({ ...m, text: m.message })),
  });
});

const postChatHandler = asyncHandler(async (req, res) => {
  const prisma = getPrisma();
  const userId = req.user?.userId ?? 'usr-101';
  const inputText = String(req.body.text ?? req.body.message ?? '').trim();
  const action = req.body.action as string | undefined;

  const userMsg = await prisma.supportChatMessage.create({
    data: {
      id: generatePrefixedId('MSG'),
      userId,
      sender: 'user',
      message: inputText,
    },
  });

  const lower = inputText.toLowerCase();
  let replyText =
    'Thanks for contacting Ultra Rapido Support. Could you share your Ride ID or pass reference?';
  if (action === 'reschedule_pass_ride' || lower.includes('reschedule')) {
    replyText =
      'Ride Schedule Options: Open your active Route Pass -> Tap Edit Timing to update your morning or evening pickup slot.';
  } else if (lower.includes('pass')) {
    replyText =
      'For Route or Distance Pass questions, open the Passes tab to check active km balance, daily schedule, or raise a ticket.';
  } else if (lower.includes('refund') || lower.includes('fare') || lower.includes('wallet')) {
    replyText =
      'Wallet top-ups and eligible fare refunds reflect instantly inside your Wallet transaction ledger.';
  } else if (lower.includes('cancel')) {
    replyText =
      'Cancelled rides before pickup never deduct distance or balance from active Distance or Route Passes.';
  }

  const botMsg = await prisma.supportChatMessage.create({
    data: {
      id: generatePrefixedId('MSG'),
      userId,
      sender: 'bot',
      message: replyText,
    },
  });

  res.status(201).json({
    userMessage: { ...userMsg, text: userMsg.message },
    botReply: { ...botMsg, text: botMsg.message },
  });
});

supportRouter.get('/chat', optionalAuthenticate, listChatHandler);
supportRouter.post('/chat', optionalAuthenticate, validateBody(chatMessageSchema), postChatHandler);
supportRouter.get('/chat/messages', optionalAuthenticate, listChatHandler);
supportRouter.post(
  '/chat/messages',
  optionalAuthenticate,
  validateBody(chatMessageSchema),
  postChatHandler
);
