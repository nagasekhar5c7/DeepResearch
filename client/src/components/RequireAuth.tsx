import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../auth/useAuth";

/** Gates a route: unauthenticated visitors are redirected to /login, with the
 *  attempted path captured so login can send them back. */
export function RequireAuth({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const loc = useLocation();
  if (!user) {
    return <Navigate to="/login" replace state={{ from: loc.pathname + loc.search + loc.hash }} />;
  }
  return <>{children}</>;
}
