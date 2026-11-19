import { Menu, X } from "lucide-react";
import { useState } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";

import { BrandMark } from "../components/ui";
import { useAuth } from "../hooks/useAuth";

const links = [
  ["Home", "/"],
  ["Explore venues", "/venues"],
  ["How it works", "/how-it-works"],
  ["About", "/about"],
  ["Contact", "/contact"],
];

function destinationFor(user) {
  if (user.is_superuser) return "/admin";
  if (user.can_manage_venues || user.role === "venue_manager")
    return "/manager";
  return "/account";
}

export default function PublicLayout() {
  const [isOpen, setIsOpen] = useState(false);
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const close = () => setIsOpen(false);

  const handleLogout = async () => {
    await logout();
    close();
    navigate("/");
  };

  const accountActions = user ? (
    <>
      <NavLink
        className="text-button"
        to={destinationFor(user)}
        onClick={close}
      >
        My account
      </NavLink>
      <button className="button button-primary" onClick={handleLogout}>
        Log out
      </button>
    </>
  ) : (
    <>
      <NavLink className="text-button" to="/login" onClick={close}>
        Log in
      </NavLink>
      <NavLink className="button button-primary" to="/register" onClick={close}>
        Create account
      </NavLink>
    </>
  );

  return (
    <div className="public-shell">
      <header className="public-header">
        <NavLink to="/" onClick={close}>
          <BrandMark />
        </NavLink>
        <nav
          className={isOpen ? "public-nav open" : "public-nav"}
          aria-label="Primary navigation"
        >
          {links.map(([label, href]) => (
            <NavLink key={href} to={href} onClick={close}>
              {label}
            </NavLink>
          ))}
          <div className="mobile-nav-actions">{accountActions}</div>
        </nav>
        <div className="header-actions">{accountActions}</div>
        <button
          className="mobile-menu-button"
          aria-label="Toggle navigation"
          onClick={() => setIsOpen(!isOpen)}
        >
          {isOpen ? <X /> : <Menu />}
        </button>
      </header>
      <main>
        <Outlet />
      </main>
      <footer className="site-footer">
        <div>
          <BrandMark />
          <p>Better local football, thoughtfully organised.</p>
        </div>
        <div className="footer-links">
          <NavLink to="/venues">Explore venues</NavLink>
          <NavLink to="/how-it-works">How it works</NavLink>
          <NavLink to="/contact">Contact</NavLink>
          <NavLink to="/login">Manager portal</NavLink>
        </div>
        <small>© {new Date().getFullYear()} FutsalHub.</small>
      </footer>
    </div>
  );
}
