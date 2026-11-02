import { Menu, X } from "lucide-react";
import { NavLink, Outlet } from "react-router-dom";
import { useState } from "react";
import { BrandMark } from "../components/ui";

const links = [
  ["Home", "/"],
  ["Explore venues", "/venues"],
  ["How it works", "/how-it-works"],
  ["About", "/about"],
  ["Contact", "/contact"],
];

export default function PublicLayout() {
  const [isOpen, setIsOpen] = useState(false);
  const close = () => setIsOpen(false);
  return (
    <div className="public-shell">
      <header className="public-header">
        <NavLink to="/" onClick={close}><BrandMark /></NavLink>
        <nav className={isOpen ? "public-nav open" : "public-nav"} aria-label="Primary navigation">
          {links.map(([label, href]) => <NavLink key={href} to={href} onClick={close}>{label}</NavLink>)}
          <div className="mobile-nav-actions"><NavLink to="/login" onClick={close}>Log in</NavLink><NavLink className="button button-primary" to="/register" onClick={close}>Create account</NavLink></div>
        </nav>
        <div className="header-actions"><NavLink className="text-button" to="/login">Log in</NavLink><NavLink className="button button-primary" to="/register">Create account</NavLink></div>
        <button className="mobile-menu-button" aria-label="Toggle navigation" onClick={() => setIsOpen(!isOpen)}>{isOpen ? <X /> : <Menu />}</button>
      </header>
      <main><Outlet /></main>
      <footer className="site-footer">
        <div><BrandMark /><p>Better local football, thoughtfully organised.</p></div>
        <div className="footer-links"><NavLink to="/venues">Explore venues</NavLink><NavLink to="/how-it-works">How it works</NavLink><NavLink to="/contact">Contact</NavLink><NavLink to="/login">Manager portal</NavLink></div>
        <small>© {new Date().getFullYear()} FutsalHub. Demo interface.</small>
      </footer>
    </div>
  );
}
