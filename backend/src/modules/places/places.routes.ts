import { Router } from 'express';
import { z } from 'zod';
import { query } from '../../config/db.js';
import { authenticate } from '../../middlewares/auth.js';
import { validateBody } from '../../middlewares/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { generatePrefixedId } from '../../utils/crypto.js';
import { NotFoundError } from '../../utils/errors.js';

const createSavedPlaceSchema = z.object({
  title: z.string().trim().min(1),
  address: z.string().trim().min(3),
  label: z.enum(['Home', 'Work', 'Other']).default('Other'),
  latitude: z.number().optional(),
  longitude: z.number().optional(),
  isFavorite: z.boolean().default(true),
});

const toggleFavoriteSchema = z.object({
  isFavorite: z.boolean().optional(),
  title: z.string().trim().min(1).optional(),
  address: z.string().trim().min(3).optional(),
  label: z.enum(['Home', 'Work', 'Other']).optional(),
});

export const placesRouter = Router();

placesRouter.get(
  '/safe-places',
  asyncHandler(async (req, res) => {
    const category = typeof req.query.category === 'string' ? req.query.category : undefined;
    const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';

    const result = await query<{
      id: string;
      category: string;
      name: string;
      distance_label: string;
      address: string;
    }>(
      category
        ? 'SELECT * FROM safe_places WHERE category = $1 ORDER BY id'
        : 'SELECT * FROM safe_places ORDER BY id',
      category ? [category] : []
    );

    const filtered = result.rows
      .filter((row) =>
        q
          ? row.name.toLowerCase().includes(q) || row.address.toLowerCase().includes(q)
          : true
      )
      .map((row) => ({
        id: row.id,
        category: row.category,
        name: row.name,
        distanceLabel: row.distance_label,
        address: row.address,
      }));

    res.json(filtered);
  })
);

placesRouter.get('/catalog', (_req, res) => {
  res.json({
    defaultPickupAddress: '215, A.P.H.B.Colony, Srikakulam, Andhra Pradesh',
    landmarks: ['Srikakulam Junction', 'RTC Complex', '7 Road Junction'],
    recentLocations: [
      {
        id: 'rec-1',
        title: 'Municipal Complex',
        address: 'Main Road, Railway Station Rd, Amadalavalasa, AP',
      },
      {
        id: 'rec-2',
        title: 'RTC Complex',
        address: 'RTC Complex Area, Shanti Nagar Colony, Balaga, AP',
      },
      {
        id: 'rec-3',
        title: 'Arasavilli',
        address: 'Srikakulam, Andhra Pradesh, India',
      },
    ],
    popularPlaces: [
      {
        id: 'pop-bus',
        title: 'Bus Stand',
        address: 'RTC Bus Stand, Srikakulam, Andhra Pradesh',
      },
      {
        id: 'pop-rail',
        title: 'Railway station',
        address: 'Srikakulam Road Railway Station, Amadalavalasa',
      },
    ],
  });
});

placesRouter.get(
  '/saved',
  authenticate,
  asyncHandler(async (req, res) => {
    const result = await query(
      'SELECT * FROM saved_places WHERE user_id = $1 ORDER BY created_at DESC',
      [req.user!.userId]
    );
    res.json(
      result.rows.map((r) => ({
        id: r.id,
        title: r.title,
        address: r.address,
        label: r.place_type,
        latitude: r.latitude ? Number(r.latitude) : undefined,
        longitude: r.longitude ? Number(r.longitude) : undefined,
        isFavorite: r.is_favorite,
      }))
    );
  })
);

placesRouter.post(
  '/saved',
  authenticate,
  validateBody(createSavedPlaceSchema),
  asyncHandler(async (req, res) => {
    const body = req.body as z.infer<typeof createSavedPlaceSchema>;
    const id = generatePrefixedId('sav');
    const inserted = await query(
      `INSERT INTO saved_places (id, user_id, title, address, place_type, latitude, longitude, is_favorite)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING *`,
      [
        id,
        req.user!.userId,
        body.title,
        body.address,
        body.label,
        body.latitude ?? null,
        body.longitude ?? null,
        body.isFavorite,
      ]
    );
    const r = inserted.rows[0];
    res.status(201).json({
      id: r.id,
      title: r.title,
      address: r.address,
      label: r.place_type,
      latitude: r.latitude ? Number(r.latitude) : undefined,
      longitude: r.longitude ? Number(r.longitude) : undefined,
      isFavorite: r.is_favorite,
    });
  })
);

placesRouter.patch(
  '/saved/:id',
  authenticate,
  validateBody(toggleFavoriteSchema),
  asyncHandler(async (req, res) => {
    const body = req.body as z.infer<typeof toggleFavoriteSchema>;
    const existing = await query(
      'SELECT * FROM saved_places WHERE id = $1 AND user_id = $2',
      [req.params.id, req.user!.userId]
    );
    if (existing.rowCount === 0) throw new NotFoundError('Saved place not found.');
    const cur = existing.rows[0];

    const updated = await query(
      `UPDATE saved_places
       SET title = $1, address = $2, place_type = $3, is_favorite = $4
       WHERE id = $5 AND user_id = $6
       RETURNING *`,
      [
        body.title ?? cur.title,
        body.address ?? cur.address,
        body.label ?? cur.place_type,
        body.isFavorite ?? cur.is_favorite,
        req.params.id,
        req.user!.userId,
      ]
    );
    const r = updated.rows[0];
    res.json({
      id: r.id,
      title: r.title,
      address: r.address,
      label: r.place_type,
      isFavorite: r.is_favorite,
    });
  })
);

placesRouter.delete(
  '/saved/:id',
  authenticate,
  asyncHandler(async (req, res) => {
    const deleted = await query(
      'DELETE FROM saved_places WHERE id = $1 AND user_id = $2',
      [req.params.id, req.user!.userId]
    );
    if (deleted.rowCount === 0) throw new NotFoundError('Saved place not found.');
    res.json({ deleted: true, id: req.params.id });
  })
);
