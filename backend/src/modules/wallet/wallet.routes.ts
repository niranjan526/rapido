import { Router } from 'express';
import { z } from 'zod';
import { forUpdateClause, query, withTransaction } from '../../config/db.js';
import { authenticate } from '../../middlewares/auth.js';
import { validateBody } from '../../middlewares/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { generatePrefixedId } from '../../utils/crypto.js';
import { NotFoundError } from '../../utils/errors.js';

const topUpSchema = z.object({
  amountInr: z.number().min(50, 'Minimum top-up amount is ₹50.').max(10000, 'Maximum top-up amount is ₹10,000.'),
  paymentMethodId: z.string().min(1),
  idempotencyKey: z.string().min(3).optional(),
});

const addPaymentMethodSchema = z.object({
  type: z.enum(['cash', 'wallet', 'card', 'upi']),
  label: z.string().trim().min(2),
  subtitle: z.string().trim().min(2),
  isDefault: z.boolean().default(false),
});

export const walletRouter = Router();
walletRouter.use(authenticate);

walletRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const userId = req.user!.userId;
    let walRes = await query<{ id: string; balance_inr: string }>(
      `SELECT id, balance_inr FROM wallet_accounts WHERE user_id = $1 AND account_scope = 'customer'`,
      [userId]
    );
    if (walRes.rowCount === 0) {
      await query(
        `INSERT INTO wallet_accounts (id, user_id, account_scope, balance_inr)
         VALUES ($1, $2, 'customer', 0)`,
        [generatePrefixedId('wal'), userId]
      );
      walRes = await query<{ id: string; balance_inr: string }>(
        `SELECT id, balance_inr FROM wallet_accounts WHERE user_id = $1 AND account_scope = 'customer'`,
        [userId]
      );
    }

    const wallet = walRes.rows[0];
    const txRes = await query(
      `SELECT id, tx_type, category, title, amount_inr, reference_id, created_at
       FROM wallet_transactions WHERE wallet_id = $1 ORDER BY created_at DESC`,
      [wallet.id]
    );
    const pmRes = await query(
      `SELECT id, method_type, label, subtitle, is_default
       FROM payment_methods WHERE user_id = $1 ORDER BY is_default DESC, created_at ASC`,
      [userId]
    );

    res.json({
      balanceInr: Number(wallet.balance_inr),
      transactions: txRes.rows.map((t) => ({
        id: t.id,
        type: t.tx_type,
        category: t.category,
        title: t.title,
        dateLabel: new Date(t.created_at).toLocaleString('en-IN'),
        amountInr: Number(t.amount_inr),
        referenceId: t.reference_id ?? undefined,
      })),
      paymentMethods: pmRes.rows.map((pm) => ({
        id: pm.id,
        type: pm.method_type,
        label: pm.label,
        subtitle: pm.subtitle,
        isDefault: pm.is_default,
      })),
    });
  })
);

walletRouter.post(
  '/top-up',
  validateBody(topUpSchema),
  asyncHandler(async (req, res) => {
    const body = req.body as z.infer<typeof topUpSchema>;
    const userId = req.user!.userId;

    const result = await withTransaction(async (client) => {
      if (body.idempotencyKey) {
        const dup = await client.query<{ id: string }>(
          'SELECT id FROM wallet_transactions WHERE idempotency_key = $1',
          [body.idempotencyKey]
        );
        if (dup.rowCount && dup.rowCount > 0) {
          const curWal = await client.query<{ balance_inr: string }>(
            `SELECT balance_inr FROM wallet_accounts WHERE user_id = $1 AND account_scope = 'customer'`,
            [userId]
          );
          return {
            duplicatePrevented: true,
            balanceInr: Number(curWal.rows[0]?.balance_inr ?? 0),
          };
        }
      }

      const walRes = await client.query<{ id: string; balance_inr: string }>(
        `SELECT id, balance_inr FROM wallet_accounts
         WHERE user_id = $1 AND account_scope = 'customer' ${forUpdateClause()}`,
        [userId]
      );
      const wallet = walRes.rows[0];
      if (!wallet) throw new NotFoundError('Customer wallet not found.');

      const updatedWal = await client.query<{ balance_inr: string }>(
        `UPDATE wallet_accounts
         SET balance_inr = balance_inr + $1, updated_at = NOW()
         WHERE id = $2
         RETURNING balance_inr`,
        [body.amountInr, wallet.id]
      );

      const newBalance = Number(updatedWal.rows[0].balance_inr);
      await client.query(
        `INSERT INTO wallet_transactions (id, wallet_id, tx_type, category, title, amount_inr, reference_id, idempotency_key)
         VALUES ($1, $2, 'credit', 'topup', $3, $4, $5, $6)`,
        [
          generatePrefixedId('TX'),
          wallet.id,
          `Added to Ultra Wallet`,
          body.amountInr,
          body.paymentMethodId,
          body.idempotencyKey ?? null,
        ]
      );

      await client.query(
        `UPDATE payment_methods
         SET subtitle = $1
         WHERE user_id = $2 AND method_type = 'wallet'`,
        [`Balance: ₹${newBalance.toFixed(2)}`, userId]
      );

      return {
        duplicatePrevented: false,
        balanceInr: newBalance,
      };
    });

    res.status(201).json(result);
  })
);

walletRouter.get(
  '/payment-methods',
  asyncHandler(async (req, res) => {
    const pmRes = await query(
      `SELECT id, method_type, label, subtitle, is_default
       FROM payment_methods WHERE user_id = $1 ORDER BY is_default DESC, created_at ASC`,
      [req.user!.userId]
    );
    res.json(
      pmRes.rows.map((pm) => ({
        id: pm.id,
        type: pm.method_type,
        label: pm.label,
        subtitle: pm.subtitle,
        isDefault: pm.is_default,
      }))
    );
  })
);

walletRouter.post(
  '/payment-methods',
  validateBody(addPaymentMethodSchema),
  asyncHandler(async (req, res) => {
    const body = req.body as z.infer<typeof addPaymentMethodSchema>;
    const id = generatePrefixedId('pm');
    const created = await withTransaction(async (client) => {
      if (body.isDefault) {
        await client.query('UPDATE payment_methods SET is_default = FALSE WHERE user_id = $1', [
          req.user!.userId,
        ]);
      }
      const inserted = await client.query(
        `INSERT INTO payment_methods (id, user_id, method_type, label, subtitle, is_default)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id, method_type, label, subtitle, is_default`,
        [id, req.user!.userId, body.type, body.label, body.subtitle, body.isDefault]
      );
      return inserted.rows[0];
    });
    res.status(201).json({
      id: created.id,
      type: created.method_type,
      label: created.label,
      subtitle: created.subtitle,
      isDefault: created.is_default,
    });
  })
);

walletRouter.patch(
  '/payment-methods/:id/default',
  asyncHandler(async (req, res) => {
    await withTransaction(async (client) => {
      const check = await client.query(
        'SELECT id FROM payment_methods WHERE id = $1 AND user_id = $2',
        [req.params.id, req.user!.userId]
      );
      if (check.rowCount === 0) throw new NotFoundError('Payment method not found.');
      await client.query('UPDATE payment_methods SET is_default = FALSE WHERE user_id = $1', [
        req.user!.userId,
      ]);
      await client.query('UPDATE payment_methods SET is_default = TRUE WHERE id = $1', [
        req.params.id,
      ]);
    });
    res.json({ updated: true, defaultPaymentMethodId: req.params.id });
  })
);

walletRouter.delete(
  '/payment-methods/:id',
  asyncHandler(async (req, res) => {
    const del = await query(
      'DELETE FROM payment_methods WHERE id = $1 AND user_id = $2',
      [req.params.id, req.user!.userId]
    );
    if (del.rowCount === 0) throw new NotFoundError('Payment method not found.');
    res.json({ deleted: true, id: req.params.id });
  })
);
