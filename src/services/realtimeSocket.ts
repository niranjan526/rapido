import { io, type Socket } from 'socket.io-client';

import { API_HOST } from '@/config/api';

export interface RealtimeRideStatusEvent {
  rideId: string;
  status:
    | 'requested'
    | 'searching'
    | 'accepted'
    | 'arrived'
    | 'in_progress'
    | 'completed'
    | 'cancelled';
  driverId?: string;
  captainCode?: string;
  captainName?: string;
  captainRating?: number;
  driverTotalTrips?: number;
  driverLat?: number | null;
  driverLng?: number | null;
  vehicleModelLabel?: string | null;
  vehiclePlateNumber?: string | null;
  arrivedAtIso?: string;
  startedAtIso?: string;
  finalFareInr?: number;
  cancelledBy?: 'customer' | 'driver';
  reason?: string;
}

export interface RealtimeDriverLocationEvent {
  rideId?: string;
  driverId?: string;
  latitude: number;
  longitude: number;
  heading?: number | null;
  speedKmh?: number | null;
  recordedAtIso?: string;
  recordedAt?: string;
}

export interface RealtimeNewRequestEvent {
  rideId: string;
  orderCode?: string;
  vehicleCategory?: string;
  vehicleLabel?: string;
  pickupAddress?: string;
  dropAddress?: string;
  pickupLat?: number;
  pickupLng?: number;
  dropLat?: number;
  dropLng?: number;
  estimatedDistanceKm?: number;
  estimatedDurationMins?: number;
  estimatedFareInr?: number;
  requestExpiresAtIso?: string | null;
}

type EventListener = (payload: unknown) => void;

let currentToken: string | null = null;
let socketInstance: Socket | null = null;
const joinedRideIds = new Set<string>();
const subscribedHubs = new Set<string>();
const listenersByEvent = new Map<string, Set<EventListener>>();

function attachStoredListeners(socket: Socket): void {
  for (const [event, handlers] of listenersByEvent.entries()) {
    for (const handler of handlers) {
      socket.on(event, handler);
    }
  }
}

export function disconnectRealtimeSocket(): void {
  if (socketInstance) {
    socketInstance.removeAllListeners();
    socketInstance.disconnect();
    socketInstance = null;
  }
}

export function setRealtimeAuthToken(token: string | null): void {
  const normalized = token && token.trim() ? token.trim() : null;
  if (normalized === currentToken && socketInstance) {
    return;
  }
  currentToken = normalized;
  disconnectRealtimeSocket();
  if (currentToken) {
    ensureRealtimeSocket();
  }
}

export function ensureRealtimeSocket(): Socket | null {
  if (!currentToken || !API_HOST) {
    return null;
  }
  if (socketInstance) {
    if (!socketInstance.connected) {
      socketInstance.connect();
    }
    return socketInstance;
  }

  const socket = io(API_HOST, {
    auth: { token: currentToken },
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1500,
    reconnectionDelayMax: 8000,
    timeout: 15000,
  });

  socket.on('connect', () => {
    for (const hubId of subscribedHubs) {
      socket.emit('hub:subscribe', hubId);
    }
    for (const rideId of joinedRideIds) {
      socket.emit('ride:join', rideId);
    }
  });

  attachStoredListeners(socket);
  socketInstance = socket;
  return socket;
}

export function joinRideRoom(rideId: string): void {
  const cleanId = rideId.trim();
  if (!cleanId) return;
  joinedRideIds.add(cleanId);
  const socket = ensureRealtimeSocket();
  if (socket?.connected) {
    socket.emit('ride:join', cleanId);
  }
}

export function leaveRideRoomTracking(rideId: string): void {
  const cleanId = rideId.trim();
  if (!cleanId) return;
  joinedRideIds.delete(cleanId);
}

export function subscribeHubRoom(zoneId: string): void {
  const cleanZone = zoneId.trim();
  if (!cleanZone) return;
  subscribedHubs.add(cleanZone);
  const socket = ensureRealtimeSocket();
  if (socket?.connected) {
    socket.emit('hub:subscribe', cleanZone);
  }
}

export function subscribeSocketEvent<T = unknown>(
  event: string,
  handler: (payload: T) => void
): () => void {
  const wrapped: EventListener = (payload) => {
    handler(payload as T);
  };
  let set = listenersByEvent.get(event);
  if (!set) {
    set = new Set();
    listenersByEvent.set(event, set);
  }
  set.add(wrapped);

  const socket = ensureRealtimeSocket();
  socket?.on(event, wrapped);

  return () => {
    set?.delete(wrapped);
    if (set && set.size === 0) {
      listenersByEvent.delete(event);
    }
    socketInstance?.off(event, wrapped);
  };
}

export function emitDriverLocationTelemetry(payload: {
  latitude: number;
  longitude: number;
  heading?: number;
  speedKmh?: number;
  rideId?: string;
}): void {
  const socket = ensureRealtimeSocket();
  if (socket?.connected) {
    socket.emit('driver:location', payload);
  }
}
