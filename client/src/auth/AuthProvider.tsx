import { useCallback, useEffect, useMemo, useState } from "react";
import { AUTH_STORAGE_KEY, AuthContext, type AuthUser } from "./context";

// Dummy client-side auth: no server, no real credential check. The signed-in
// user is persisted to localStorage so a refresh keeps the session. Swap for a
// real auth backend later without changing consumers (useAuth / RequireAuth).
function loadUser(): AuthUser | null {
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as AuthUser) : null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(loadUser);

  useEffect(() => {
    if (user) localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(user));
    else localStorage.removeItem(AUTH_STORAGE_KEY);
  }, [user]);

  const login = useCallback((email: string) => setUser({ email }), []);
  const logout = useCallback(() => setUser(null), []);

  const value = useMemo(() => ({ user, login, logout }), [user, login, logout]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
