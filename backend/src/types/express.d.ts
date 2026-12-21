export type AppRole = 'customer' | 'captain';

export interface AuthenticatedUser {
  userId: string;
  role: AppRole;
  email: string | null;
  phone: string | null;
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
