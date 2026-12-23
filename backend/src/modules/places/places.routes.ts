import { Router } from 'express';
import { z } from 'zod';
import { RIDER_ZONE_HUBS, VEHICLE_PRICING_CATALOG } from '../../config/catalog.js';
import { getPrisma } from '../../db/prisma.js';
import { authenticate, optionalAuthenticate } from '../../middlewares/auth.js';
import { validateBody } from '../../middlewares/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { generatePrefixedId } from '../../utils/crypto.js';
import { d, moneyNumber } from '../../utils/decimal.js';
import { BadRequestError, NotFoundError } from '../../utils/errors.js';

const createSavedPlaceSchema = z.object({
  title: z.string().trim().min(1).optional(),
  label: z.string().trim().min(1).optional(),
  address: z.string().trim().min(2),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  placeType: z.enum(['home', 'work', 'favorite']).optional(),
});

const updateSavedPlaceSchema = createSavedPlaceSchema.partial();

const validatePromoSchema = z.object({
  code: z.string().trim().min(2),
  fareInr: z.number().nonnegative().default(100),
});

export const placesRouter = Router();

placesRouter.get(
  '/catalog',
  asyncHandler(async (_req, res) => {
    const prisma = getPrisma();
    const [safePlaces, promos] = await Promise.all([
      prisma.safePlace.findMany({ orderBy: { name: 'asc' } }),
      prisma.promoCode.findMany({ where: { isActive: true } }),
    ]);
    res.json({
      vehicles: Object.values(VEHICLE_PRICING_CATALOG),
      hubs: RIDER_ZONE_HUBS,
      safePlaces,
      promoCodes: promos.map((p) => ({
        ...p,
        maxDiscountInr: moneyNumber(p.maxDiscountInr),
        minFareInr: moneyNumber(p.minFareInr),
      })),
    });
  })
);

placesRouter.get(
  '/saved',
  optionalAuthenticate,
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    const userId = req.user?.userId ?? 'usr-101';
    const places = await prisma.savedPlace.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ places });
  })
);

placesRouter.post(
  '/saved',
  authenticate,
  validateBody(createSavedPlaceSchema),
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    const resolvedLabel = req.body.title || req.body.label || 'Favorite';
    const place = await prisma.savedPlace.create({
      data: {
        id: generatePrefixedId('SAV'),
        userId: req.user!.userId,
        label: resolvedLabel,
        address: req.body.address,
        latitude: req.body.latitude ?? null,
        longitude: req.body.longitude ?? null,
        placeType:
          req.body.placeType ??
          (resolvedLabel.toLowerCase() === 'home'
            ? 'home'
            : resolvedLabel.toLowerCase() === 'work'
              ? 'work'
              : 'favorite'),
      },
    });
    res.status(201).json({ ...place, title: place.label });
  })
);

placesRouter.patch(
  '/saved/:placeId',
  authenticate,
  validateBody(updateSavedPlaceSchema),
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    const existing = await prisma.savedPlace.findFirst({
      where: { id: req.params.placeId, userId: req.user!.userId },
    });
    if (!existing) {
      throw new NotFoundError('Saved place not found.');
    }
    const updated = await prisma.savedPlace.update({
      where: { id: existing.id },
      data: {
        ...(req.body.title || req.body.label
          ? { label: req.body.title ?? req.body.label }
          : {}),
        ...(req.body.address !== undefined ? { address: req.body.address } : {}),
        ...(req.body.latitude !== undefined ? { latitude: req.body.latitude } : {}),
        ...(req.body.longitude !== undefined ? { longitude: req.body.longitude } : {}),
      },
    });
    res.json({ ...updated, title: updated.label });
  })
);

placesRouter.delete(
  '/saved/:placeId',
  authenticate,
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    const deleted = await prisma.savedPlace.deleteMany({
      where: { id: req.params.placeId, userId: req.user!.userId },
    });
    if (deleted.count === 0) {
      throw new NotFoundError('Saved place not found.');
    }
    res.json({ deleted: true });
  })
);

const listSafePlacesHandler = asyncHandler(async (req, res) => {
  const prisma = getPrisma();
  const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
  const all = await prisma.safePlace.findMany({ orderBy: { name: 'asc' } });
  const filtered = search
    ? all.filter(
        (p) =>
          p.name.toLowerCase().includes(search) ||
          p.area.toLowerCase().includes(search) ||
          p.category.toLowerCase().includes(search)
      )
    : all;
  res.json({ safePlaces: filtered });
});

placesRouter.get('/safe', listSafePlacesHandler);
placesRouter.get('/safe-places', listSafePlacesHandler);

placesRouter.post(
  '/promos/validate',
  validateBody(validatePromoSchema),
  asyncHandler(async (req, res) => {
    const prisma = getPrisma();
    const code = req.body.code.toUpperCase();
    const promo = await prisma.promoCode.findUnique({ where: { code } });
    if (!promo || !promo.isActive || (promo.expiresAt && promo.expiresAt.getTime() < Date.now())) {
      throw new BadRequestError('Promo code is invalid or has expired.', undefined, 'INVALID_PROMO');
    }
    const minFare = d(promo.minFareInr);
    const fare = d(req.body.fareInr);
    if (fare.lt(minFare)) {
      throw new BadRequestError(
        `Minimum fare of ₹${minFare.toFixed(0)} is required for ${promo.code}.`,
        { minFareInr: minFare.toNumber() },
        'PROMO_MIN_FARE_NOT_MET'
      );
    }

    const rawDiscount = fare.mul(promo.discountPercent).div(100);
    const discount = rawDiscount.gt(d(promo.maxDiscountInr))
      ? d(promo.maxDiscountInr)
      : rawDiscount;
    const finalFare = d(Math.max(0, fare.minus(discount).toNumber()));

    res.json({
      valid: true,
      code: promo.code,
      title: promo.title,
      discountPercent: promo.discountPercent,
      discountInr: moneyNumber(discount),
      finalFareInr: moneyNumber(finalFare),
    });
  })
);
