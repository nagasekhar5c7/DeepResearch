import { NavLink } from "react-router-dom";

export function Topbar({ right }: { right?: React.ReactNode }) {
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
      </div>
    </header>
  );
}
