import type { Admin } from './entities';

export interface AuthCurrent {
  token?: string;
  admin?: Admin;
  remember?: boolean;
  [key: string]: any;
}

export interface AuthState {
  current: AuthCurrent | null | false;
  isLoggedIn: boolean;
  isLoading?: boolean;
  isSuccess?: boolean;
}

export interface TokenPayload {
  id: string;
  iat?: number;
  exp?: number;
}
