import { useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/useAuth";

// Standalone, centered login (no app topbar/nav). Dummy auth: any non-empty
// email + password is accepted.
export function LoginScreen() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const loc = useLocation();
  const from = (loc.state as { from?: string } | null)?.from ?? "/";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  // Already signed in → skip the form.
  if (user) return <Navigate to={from} replace />;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!email.trim() || !password) return;
    login(email.trim());
    navigate(from, { replace: true });
  }

  return (
    <main className="wrap" style={{ minHeight: "100vh", display: "grid", placeItems: "center" }}>
      <div style={{ width: "100%", maxWidth: 380 }}>
        <div className="brand" style={{ justifyContent: "center", marginBottom: 18, fontSize: 18 }}>
          <span className="logo">DR</span> DeepResearch
        </div>

        <form className="panel" onSubmit={submit}>
          <div className="eyebrow">Sign in</div>
          <h2 style={{ marginTop: 6 }}>Welcome back</h2>

          <div className="sp-16" />
          <label className="note" htmlFor="email">Email</label>
          <div className="sp-8" />
          <input
            id="email"
            className="field"
            type="email"
            aria-label="Email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />

          <div className="sp-16" />
          <label className="note" htmlFor="password">Password</label>
          <div className="sp-8" />
          <input
            id="password"
            className="field"
            type="password"
            aria-label="Password"
            placeholder="••••••••"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />

          <div className="sp-16" />
          <button className="btn primary" type="submit" style={{ width: "100%", justifyContent: "center" }} disabled={!email.trim() || !password}>
            Sign in →
          </button>

          <div className="sp-16" />
          <p className="note" style={{ textAlign: "center" }}>
            Demo login — any email and password work. No account is created.
          </p>
        </form>
      </div>
    </main>
  );
}
