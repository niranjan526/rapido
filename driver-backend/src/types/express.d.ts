export type AppRole = 'customer' | 'captain' | 'admin';

export interface AuthenticatedUser {
  userId: string;
  role: AppRole;
  email: string;
  phone: string | null;
  sessionId: string;
  captainCode?: string | null;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

export {};
