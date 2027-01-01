import type { Server as HttpServer } from 'node:http';
import jwt from 'jsonwebtoken';
import { Server as SocketIOServer, type Socket } from 'socket.io';
import { env } from '../config/env.js';
import { getPrisma } from '../db/prisma.js';
import type { AccessTokenPayload } from '../middlewares/auth.js';

let io: SocketIOServer | null = null;

interface AuthedSocket extends Socket {
  data: {
    user?: AccessTokenPayload;
    driverId?: string;
    activeZoneId?: string;
  };
}

export function initSocketServer(httpServer: HttpServer): SocketIOServer {
  io = new SocketIOServer(httpServer, {
    cors: {
      origin: env.CORS_ORIGIN_LIST.length > 0 ? env.CORS_ORIGIN_LIST : '*',
      credentials: true,
    },
    transports: ['websocket', 'polling'],
  });

  io.use(async (socket: AuthedSocket, next) => {
    try {
      const rawToken =
        (typeof socket.handshake.auth?.token === 'string' && socket.handshake.auth.token) ||
        (typeof socket.handshake.headers.authorization === 'string' &&
        socket.handshake.headers.authorization.startsWith('Bearer ')
          ? socket.handshake.headers.authorization.slice('Bearer '.length).trim()
          : '');

      if (!rawToken) {
        return next(new Error('UNAUTHORIZED: Missing Bearer token'));
      }

      const decoded = jwt.verify(rawToken, env.JWT_ACCESS_SECRET) as AccessTokenPayload;
      if (decoded.type !== 'access' || !decoded.userId) {
        return next(new Error('UNAUTHORIZED: Invalid token payload'));
      }

      const prisma = getPrisma();
      if (decoded.sessionId) {
        const session = await prisma.userSession.findUnique({
          where: { id: decoded.sessionId },
        });
        if (!session || session.revokedAt || session.expiresAt.getTime() <= Date.now()) {
          return next(new Error('UNAUTHORIZED: Session revoked or expired'));
        }
      }

      socket.data.user = decoded;
      if (decoded.role === 'captain' || decoded.role === 'admin') {
        const driver = await prisma.driver.findUnique({
          where: { userId: decoded.userId },
          select: { id: true, activeZoneId: true },
        });
        if (driver) {
          socket.data.driverId = driver.id;
          socket.data.activeZoneId = driver.activeZoneId;
        }
      }
      return next();
    } catch {
      return next(new Error('UNAUTHORIZED: Authentication failed'));
    }
  });

  io.on('connection', (socket: AuthedSocket) => {
    const user = socket.data.user;
    if (user) {
      socket.join(`user:${user.userId}`);
      if (user.role === 'admin') {
        socket.join('admin:ops');
      }
    }
    if (socket.data.driverId) {
      socket.join(`driver:${socket.data.driverId}`);
      socket.join('captains:online');
    }
    if (socket.data.activeZoneId) {
      socket.join(`hub:${socket.data.activeZoneId}`);
    }

    socket.on('hub:subscribe', (zoneId: unknown) => {
      if (typeof zoneId === 'string' && zoneId.trim()) {
        socket.join(`hub:${zoneId.trim()}`);
      }
    });

    socket.on('ride:join', async (rideId: unknown) => {
      if (typeof rideId !== 'string' || !rideId.trim() || !user) return;
      const prisma = getPrisma();
      const ride = await prisma.ride.findUnique({
        where: { id: rideId.trim() },
        select: { id: true, customerId: true, driverId: true },
      });
      if (!ride) return;
      const isParticipant =
        user.role === 'admin' ||
        ride.customerId === user.userId ||
        (socket.data.driverId && ride.driverId === socket.data.driverId);
      if (isParticipant) {
        socket.join(`ride:${ride.id}`);
      }
    });

    socket.on(
      'driver:location',
      async (payload: {
        latitude?: number;
        longitude?: number;
        heading?: number;
        speedKmh?: number;
        rideId?: string;
      }) => {
        if (!socket.data.driverId) return;
        const { latitude, longitude, heading, speedKmh, rideId } = payload ?? {};
        if (
          typeof latitude !== 'number' ||
          typeof longitude !== 'number' ||
          latitude < -90 ||
          latitude > 90 ||
          longitude < -180 ||
          longitude > 180
        ) {
          return;
        }
        try {
          const prisma = getPrisma();
          const now = new Date();
          await prisma.driver.update({
            where: { id: socket.data.driverId },
            data: {
              currentLat: latitude,
              currentLng: longitude,
              lastLocationAt: now,
              lastActiveAt: now,
            },
          });
          if (rideId) {
            const ride = await prisma.ride.findUnique({
              where: { id: rideId },
              select: { id: true, customerId: true, driverId: true },
            });
            if (ride && ride.driverId === socket.data.driverId) {
              const recordedAtIso = now.toISOString();
              const locPayload = {
                rideId: ride.id,
                driverId: socket.data.driverId,
                latitude,
                longitude,
                heading: heading ?? null,
                speedKmh: speedKmh ?? null,
                recordedAt: recordedAtIso,
                recordedAtIso,
              };
              emitToRide(ride.id, 'ride:driver_location', locPayload);
              emitToRide(ride.id, 'trip:driver_location', locPayload);
              if (ride.customerId) {
                emitToUser(ride.customerId, 'ride:driver_location', locPayload);
                emitToUser(ride.customerId, 'trip:driver_location', locPayload);
              }
            }
          }
        } catch {
          // Ignore transient socket telemetry write failures
        }
      }
    );
  });

  return io;
}

export function getSocketServer(): SocketIOServer | null {
  return io;
}

export function emitToDriver(driverId: string, event: string, payload: unknown): void {
  io?.to(`driver:${driverId}`).emit(event, payload);
}

export function emitToUser(userId: string, event: string, payload: unknown): void {
  io?.to(`user:${userId}`).emit(event, payload);
}

export function emitToRide(rideId: string, event: string, payload: unknown): void {
  io?.to(`ride:${rideId}`).emit(event, payload);
}

export function broadcastToHub(zoneId: string, event: string, payload: unknown): void {
  io?.to(`hub:${zoneId}`).emit(event, payload);
}

export function broadcastToOnlineCaptains(event: string, payload: unknown): void {
  io?.to('captains:online').emit(event, payload);
}

export function emitToAdmins(event: string, payload: unknown): void {
  io?.to('admin:ops').emit(event, payload);
}
