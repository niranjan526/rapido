import type { Server as HttpServer } from 'node:http';
import { Server as SocketIOServer, type Socket } from 'socket.io';
import { env } from '../config/env.js';
import { getPrisma } from '../db/prisma.js';
import { verifyAccessToken } from '../middlewares/auth.js';
import type { AuthenticatedUser } from '../types/express.d.js';
import { isValidLatitude, isValidLongitude } from '../utils/geo.js';

let io: SocketIOServer | null = null;
const lastGpsUpdateMap = new Map<string, number>();

interface AuthedSocket extends Socket {
  data: {
    user?: AuthenticatedUser;
  };
}

export function initSocketServer(httpServer: HttpServer): SocketIOServer {
  const allowedOrigins = env.CORS_ORIGINS.split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  io = new SocketIOServer(httpServer, {
    cors: {
      origin(origin, callback) {
        if (!origin || allowedOrigins.includes(origin)) {
          callback(null, true);
          return;
        }
        if (
          env.NODE_ENV !== 'production' &&
          /^https?:\/\/(localhost|127\.0\.0\.1|10\.0\.2\.2|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+)(:\d+)?$/i.test(
            origin
          )
        ) {
          callback(null, true);
          return;
        }
        callback(new Error(`Origin ${origin} not allowed by Socket.IO CORS`));
      },
      credentials: true,
    },
  });

  io.use(async (socket: AuthedSocket, next) => {
    try {
      const rawToken =
        (typeof socket.handshake.auth?.token === 'string' && socket.handshake.auth.token) ||
        (typeof socket.handshake.headers.authorization === 'string' &&
          socket.handshake.headers.authorization.replace(/^Bearer\s+/i, ''));

      if (!rawToken) {
        next(new Error('Unauthorized: access token missing'));
        return;
      }

      const claims = verifyAccessToken(rawToken);
      const session = await getPrisma().driverSession.findUnique({
        where: { id: claims.sessionId },
        select: { revokedAt: true, expiresAt: true },
      });
      if (!session || session.revokedAt || session.expiresAt.getTime() < Date.now()) {
        next(new Error('Unauthorized: session revoked or expired'));
        return;
      }

      socket.data.user = claims;
      next();
    } catch {
      next(new Error('Unauthorized: invalid token'));
    }
  });

  io.on('connection', async (socket: AuthedSocket) => {
    const user = socket.data.user!;
    await socket.join(`driver:${user.userId}`);

    const driver = await getPrisma().driver.findUnique({
      where: { userId: user.userId },
      select: { currentHubId: true },
    });
    if (driver?.currentHubId) {
      await socket.join(`hub:${driver.currentHubId}`);
    }

    socket.on(
      'driver:location_update',
      async (payload: {
        latitude: number;
        longitude: number;
        heading?: number;
        speedKmh?: number;
        accuracyMeters?: number;
        rideId?: string;
      }) => {
        if (
          !payload ||
          !isValidLatitude(Number(payload.latitude)) ||
          !isValidLongitude(Number(payload.longitude))
        ) {
          socket.emit('error:validation', { message: 'Invalid GPS coordinates.' });
          return;
        }

        const nowMs = Date.now();
        const prevMs = lastGpsUpdateMap.get(user.userId) ?? 0;
        if (nowMs - prevMs < env.GPS_MIN_UPDATE_INTERVAL_MS) {
          return;
        }
        lastGpsUpdateMap.set(user.userId, nowMs);

        const prisma = getPrisma();
        const now = new Date();
        await prisma.driver.update({
          where: { userId: user.userId },
          data: {
            lastLatitude: payload.latitude,
            lastLongitude: payload.longitude,
            lastLocationAt: now,
            lastActiveAt: now,
          },
        });

        await prisma.driverLocation.create({
          data: {
            driverId: user.userId,
            latitude: payload.latitude,
            longitude: payload.longitude,
            heading: payload.heading ?? null,
            speedKmh: payload.speedKmh ?? null,
            accuracyMeters: payload.accuracyMeters ?? null,
          },
        });

        if (payload.rideId) {
          const ride = await prisma.ride.findFirst({
            where: {
              id: payload.rideId,
              assignedDriverId: user.userId,
              status: { in: ['accepted', 'arrived', 'in_progress'] },
            },
            select: { id: true },
          });
          if (ride) {
            await prisma.tripLocation.create({
              data: {
                rideId: ride.id,
                driverId: user.userId,
                latitude: payload.latitude,
                longitude: payload.longitude,
                speedKmh: payload.speedKmh ?? null,
              },
            });

            io?.to(`ride:${ride.id}`).emit('trip:driver_location', {
              rideId: ride.id,
              driverId: user.userId,
              latitude: payload.latitude,
              longitude: payload.longitude,
              speedKmh: payload.speedKmh ?? null,
              recordedAtIso: now.toISOString(),
            });
          }
        }
      }
    );

    socket.on('ride:join', async (rideId: string) => {
      if (typeof rideId !== 'string') return;
      const ride = await getPrisma().ride.findFirst({
        where: { id: rideId, assignedDriverId: user.userId },
        select: { id: true },
      });
      if (ride || user.role === 'admin') {
        await socket.join(`ride:${rideId}`);
      }
    });

    socket.on('ride:leave', async (rideId: string) => {
      if (typeof rideId === 'string') {
        await socket.leave(`ride:${rideId}`);
      }
    });
  });

  return io;
}

export function getSocketServer(): SocketIOServer | null {
  return io;
}

export function emitToDriver(driverId: string, event: string, payload: unknown): void {
  io?.to(`driver:${driverId}`).emit(event, payload);
}

export function emitToRide(rideId: string, event: string, payload: unknown): void {
  io?.to(`ride:${rideId}`).emit(event, payload);
}

export function broadcastToHub(hubId: string, event: string, payload: unknown): void {
  io?.to(`hub:${hubId}`).emit(event, payload);
}
