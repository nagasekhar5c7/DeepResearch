import { NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/useAuth";

export function Topbar({ right }: { right?: React.ReactNode }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  function signOut() {
    logout();
    navigate("/login", { replace: true });
  }

  return (
    <header className="topbar">
      <div className="wrap">
        <div className="brand">
          <span className="logo">DR</span> DeepResearch
        </div>
        <nav className="nav">
          <NavLink to="/" end className={({ isActive }) => (isActive ? "active" : "")}>
            Research
          </NavLink>
          <NavLink to="/history" className={({ isActive }) => (isActive ? "active" : "")}>
            History
          </NavLink>
        </nav>
        <div className="grow" />
        {right}
        {user && (
          <>
            <span className="chip" title={user.email}>{user.email}</span>
            <button className="btn sm ghost" onClick={signOut}>
              Log out
            </button>
          </>
        )}
      </div>
    </header>
  );
}
