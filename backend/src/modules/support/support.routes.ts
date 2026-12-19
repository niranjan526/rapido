import { Router } from 'express';
import { z } from 'zod';
import { SUPPORT_TOPICS_META } from '../../config/catalog.js';
import { query } from '../../config/db.js';
import { authenticate } from '../../middlewares/auth.js';
import { uploadMiddleware } from '../../middlewares/upload.js';
import { validateBody } from '../../middlewares/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { generatePrefixedId } from '../../utils/crypto.js';
import { NotFoundError } from '../../utils/errors.js';

const createTicketSchema = z.object({
  topic: z.string().trim().min(2),
  description: z.string().trim().min(5),
  tripId: z.string().optional(),
  roleScope: z.enum(['customer', 'captain']).default('customer'),
});

const chatMessageSchema = z.object({
  text: z.string().trim().min(1),
  attachmentUrl: z.string().optional(),
  action: z.enum(['cancel_pass_ride', 'reschedule_pass_ride']).optional(),
});

function buildSupportBotReply(text: string, action?: string): string {
  const lower = text.toLowerCase();
  if (action === 'cancel_pass_ride' || lower.includes('cancel pass')) {
    return 'Your scheduled Route Pass slot can be cancelled free of charge from Passes -> Schedule Options. Any unused rides remain intact in your pass balance.';
  }
  if (action === 'reschedule_pass_ride' || lower.includes('reschedule')) {
    return 'You can pick a new morning or evening pickup time from Ride Schedule Options, and your daily OTP will update automatically for that slot.';
  }
  if (lower.includes('otp') || lower.includes('pin')) {
    return 'Each scheduled Route Pass ride issues an independent 4-digit OTP valid for that day and assigned captain.';
  }
  if (lower.includes('wallet') || lower.includes('refund') || lower.includes('payment')) {
    return 'Wallet top-ups settle instantaneously and cancelled ride refunds credit back to Ultra Wallet. Share the Transaction ID if you need manual review.';
  }
  return 'Thanks for reaching Ultra Rapido Support! Our 24/7 specialist team has logged your query and can escalate trip, pass, or payment issues right away.';
}

export const supportRouter = Router();

supportRouter.get('/topics', (_req, res) => {
  res.json(SUPPORT_TOPICS_META);
});

supportRouter.use(authenticate);

supportRouter.get(
  '/tickets',
  asyncHandler(async (req, res) => {
    const scope = req.query.scope === 'captain' ? 'captain' : 'customer';
    const result = await query(
      `SELECT * FROM support_tickets WHERE user_id = $1 AND role_scope = $2 ORDER BY created_at DESC`,
      [req.user!.userId, scope]
    );
    res.json(result.rows);
  })
);

supportRouter.get(
  '/tickets/:id',
  asyncHandler(async (req, res) => {
    const result = await query(
      'SELECT * FROM support_tickets WHERE id = $1 AND user_id = $2',
      [req.params.id, req.user!.userId]
    );
    if (result.rowCount === 0) throw new NotFoundError('Support ticket not found.');
    res.json(result.rows[0]);
  })
);

supportRouter.post(
  '/tickets',
  uploadMiddleware.single('attachment'),
  validateBody(createTicketSchema),
  asyncHandler(async (req, res) => {
    const body = req.body as z.infer<typeof createTicketSchema>;
    const id = generatePrefixedId('TKT');
    const attachmentUrl = req.file ? `/uploads/${req.file.filename}` : null;

    const inserted = await query(
      `INSERT INTO support_tickets (id, user_id, role_scope, trip_id, topic, description, attachment_url, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, 'open')
       RETURNING *`,
      [
        id,
        req.user!.userId,
        body.roleScope,
        body.tripId ?? null,
        body.topic,
        body.description,
        attachmentUrl,
      ]
    );
    res.status(201).json(inserted.rows[0]);
  })
);

supportRouter.get(
  '/chat/messages',
  asyncHandler(async (req, res) => {
    const result = await query(
      'SELECT * FROM support_chat_messages WHERE user_id = $1 ORDER BY created_at ASC',
      [req.user!.userId]
    );
    res.json(
      result.rows.map((m) => ({
        id: m.id,
        sender: m.sender,
        text: m.text,
        attachmentUrl: m.attachment_url ?? undefined,
        timestampLabel: new Date(m.created_at).toLocaleTimeString('en-IN', {
          hour: '2-digit',
          minute: '2-digit',
        }),
      }))
    );
  })
);

supportRouter.post(
  '/chat/messages',
  uploadMiddleware.single('attachment'),
  validateBody(chatMessageSchema),
  asyncHandler(async (req, res) => {
    const body = req.body as z.infer<typeof chatMessageSchema>;
    const attachmentUrl = req.file ? `/uploads/${req.file.filename}` : body.attachmentUrl ?? null;

    const userMsg = await query(
      `INSERT INTO support_chat_messages (id, user_id, sender, text, attachment_url)
       VALUES ($1, $2, 'user', $3, $4)
       RETURNING *`,
      [generatePrefixedId('MSG'), req.user!.userId, body.text, attachmentUrl]
    );

    const botText = buildSupportBotReply(body.text, body.action);
    const botMsg = await query(
      `INSERT INTO support_chat_messages (id, user_id, sender, text)
       VALUES ($1, $2, 'bot', $3)
       RETURNING *`,
      [generatePrefixedId('MSG'), req.user!.userId, botText]
    );

    res.status(201).json({
      userMessage: {
        id: userMsg.rows[0].id,
        sender: 'user',
        text: userMsg.rows[0].text,
        attachmentUrl: userMsg.rows[0].attachment_url ?? undefined,
      },
      botReply: {
        id: botMsg.rows[0].id,
        sender: 'bot',
        text: botMsg.rows[0].text,
      },
    });
  })
);
