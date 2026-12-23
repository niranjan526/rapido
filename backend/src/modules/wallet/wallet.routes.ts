import { Router } from 'express';
import { z } from 'zod';
import { getPrisma } from '../../db/prisma.js';
import { authenticate, optionalAuthenticate } from '../../middlewares/auth.js';
import { validateBody } from '../../middlewares/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { generatePrefixedId } from '../../utils/crypto.js';
import { d, moneyNumber } from '../../utils/decimal.js';
import { BadRequestError, NotFoundError } from '../../utils/errors.js';

const topupSchema = z.object({
  amountInr: z.number().positive().max(25000),
  paymentMethodId: z.string().trim().optional(),
  paymentMethod: z.string().trim().min(2).optional(),
  idempotencyKey: z.string().min(3).optional(),
});

const createPaymentMethodSchema = z.object({
  methodType: z.enum(['cash', 'upi', 'card', 'wallet']),
  label: z.string().trim().min(2),
  subtitle: z.string().trim().default(''),
  isDefault: z.boolean().default(false),
});

export const walletRouter = Router();

walletRouter.get(
  '/',
  optionalAuthenticate,
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    const userId = req.user?.userId ?? 'usr-101';
    const wallet = await prisma.wallet.upsert({
      where: { userId_accountScope: { userId, accountScope: 'customer' } },
      update: {},
      create: {
        id: generatePrefixedId('WLT'),
        userId,
        accountScope: 'customer',
        balanceInr: '0.00',
      },
    });

    const [transactions, paymentMethods] = await Promise.all([
      prisma.walletTransaction.findMany({
        where: { walletId: wallet.id },
        orderBy: { createdAt: 'desc' },
        take: 30,
      }),
      prisma.paymentMethod.findMany({
        where: { userId },
        orderBy: { isDefault: 'desc' },
      }),
    ]);

    res.json({
      wallet: {
        id: wallet.id,
        userId: wallet.userId,
        balanceInr: moneyNumber(wallet.balanceInr),
        currency: wallet.currency,
      },
      transactions: transactions.map((t) => ({
        id: t.id,
        txType: t.txType,
        category: t.category,
        title: t.title,
        subtitle: t.subtitle,
        amountInr: moneyNumber(t.amountInr),
        balanceAfterInr: moneyNumber(t.balanceAfterInr),
        status: t.status,
        createdAtIso: t.createdAt.toISOString(),
      })),
      paymentMethods,
    });
  })
);

const topupHandler = asyncHandler(async (req, res) => {
  const prisma = getPrisma();
  const userId = req.user!.userId;
  const { amountInr, paymentMethodId, paymentMethod, idempotencyKey } = req.body;
  const payLabel = paymentMethod ?? paymentMethodId ?? 'UPI';

  if (idempotencyKey) {
    const existingTx = await prisma.walletTransaction.findUnique({
      where: { idempotencyKey },
    });
    if (existingTx) {
      const wallet = await prisma.wallet.findUnique({ where: { id: existingTx.walletId } });
      const bal = moneyNumber(wallet!.balanceInr);
      res.json({
        idempotent: true,
        duplicatePrevented: true,
        balanceInr: bal,
        wallet: {
          id: wallet!.id,
          balanceInr: bal,
        },
        transaction: {
          id: existingTx.id,
          amountInr: moneyNumber(existingTx.amountInr),
          balanceAfterInr: moneyNumber(existingTx.balanceAfterInr),
          status: existingTx.status,
        },
      });
      return;
    }
  }

  const result = await prisma.$transaction(async (tx) => {
    let wallet = await tx.wallet.findUnique({
      where: { userId_accountScope: { userId, accountScope: 'customer' } },
    });
    if (!wallet) {
      wallet = await tx.wallet.create({
        data: {
          id: generatePrefixedId('WLT'),
          userId,
          accountScope: 'customer',
          balanceInr: '0.00',
        },
      });
    }

    const before = d(wallet.balanceInr);
    const credit = d(amountInr);
    const after = before.plus(credit);

    const updatedWallet = await tx.wallet.update({
      where: { id: wallet.id },
      data: { balanceInr: after.toFixed(2) },
    });

    const txn = await tx.walletTransaction.create({
      data: {
        id: generatePrefixedId('WTX'),
        walletId: wallet.id,
        userId,
        roleScope: 'customer',
        txType: 'credit',
        category: 'topup',
        title: 'Added Money to Wallet',
        subtitle: `${payLabel} • Instant Top-up`,
        amountInr: credit.toFixed(2),
        balanceBeforeInr: before.toFixed(2),
        balanceAfterInr: after.toFixed(2),
        status: 'completed',
        idempotencyKey: idempotencyKey ?? null,
      },
    });

    return { wallet: updatedWallet, transaction: txn };
  });

  const balanceInr = moneyNumber(result.wallet.balanceInr);
  res.status(201).json({
    balanceInr,
    wallet: {
      id: result.wallet.id,
      balanceInr,
    },
    transaction: {
      id: result.transaction.id,
      txType: result.transaction.txType,
      category: result.transaction.category,
      title: result.transaction.title,
      subtitle: result.transaction.subtitle,
      amountInr: moneyNumber(result.transaction.amountInr),
      balanceAfterInr: moneyNumber(result.transaction.balanceAfterInr),
      status: result.transaction.status,
      createdAtIso: result.transaction.createdAt.toISOString(),
    },
  });
});

walletRouter.post('/topup', authenticate, validateBody(topupSchema), topupHandler);
walletRouter.post('/top-up', authenticate, validateBody(topupSchema), topupHandler);

walletRouter.patch(
  '/payment-methods/:id/default',
  authenticate,
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    const userId = req.user!.userId;
    const target = await prisma.paymentMethod.findFirst({
      where: { id: req.params.id, userId },
    });
    if (!target) {
      throw new NotFoundError('Payment method not found.');
    }
    await prisma.$transaction([
      prisma.paymentMethod.updateMany({ where: { userId }, data: { isDefault: false } }),
      prisma.paymentMethod.update({ where: { id: target.id }, data: { isDefault: true } }),
    ]);
    res.json({ updated: true, defaultMethodId: target.id });
  })
);

walletRouter.get(
  '/transactions',
  authenticate,
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    const txns = await prisma.walletTransaction.findMany({
      where: { userId: req.user!.userId, roleScope: 'customer' },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    res.json({
      transactions: txns.map((t) => ({
        id: t.id,
        txType: t.txType,
        category: t.category,
        title: t.title,
        subtitle: t.subtitle,
        amountInr: moneyNumber(t.amountInr),
        balanceAfterInr: moneyNumber(t.balanceAfterInr),
        status: t.status,
        createdAtIso: t.createdAt.toISOString(),
      })),
    });
  })
);

walletRouter.get(
  '/payment-methods',
  optionalAuthenticate,
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    const userId = req.user?.userId ?? 'usr-101';
    const paymentMethods = await prisma.paymentMethod.findMany({
      where: { userId },
      orderBy: { isDefault: 'desc' },
    });
    res.json({ paymentMethods });
  })
);

walletRouter.post(
  '/payment-methods',
  authenticate,
  validateBody(createPaymentMethodSchema),
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    const userId = req.user!.userId;
    if (req.body.isDefault) {
      await prisma.paymentMethod.updateMany({
        where: { userId },
        data: { isDefault: false },
      });
    }
    const pm = await prisma.paymentMethod.create({
      data: {
        id: generatePrefixedId('PM'),
        userId,
        methodType: req.body.methodType,
        label: req.body.label,
        subtitle: req.body.subtitle,
        isDefault: req.body.isDefault,
      },
    });
    res.status(201).json(pm);
  })
);

walletRouter.delete(
  '/payment-methods/:id',
  authenticate,
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    const deleted = await prisma.paymentMethod.deleteMany({
      where: { id: req.params.id, userId: req.user!.userId },
    });
    if (deleted.count === 0) {
      throw new NotFoundError('Payment method not found.');
    }
    res.json({ deleted: true });
  })
);
