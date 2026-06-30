import { createContext } from "react";

export interface AuthUser {
  email: string;
}

export interface AuthState {
  user: AuthUser | null;
  /** Dummy sign-in: accepts any credentials and stores the email. */
  login: (email: string) => void;
  logout: () => void;
}

export const AUTH_STORAGE_KEY = "dr.auth";

export const AuthContext = createContext<AuthState | null>(null);
