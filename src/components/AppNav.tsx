import { Link, NavLink, useLocation } from "react-router-dom";
import { SITE } from "@/lib/site";
import { NavOpticsControls } from "./tactical/NavOpticsControls";
import "@/styles/site.css";

const links = [
  { to: "/sites", label: "Sites" },
  { to: "/demos", label: "Examples" },
  { to: "/analyze", label: "Map studio" },
  { to: "/dashboard", label: "Studies" },
];

// Routes are lazy-loaded (Analyze alone pulls ~800 kB of MapLibre), so start
// fetching the chunk on hover/focus instead of after the click. Vite dedupes
// these against the lazy() imports in App.tsx — same module, same chunk.
const PREFETCH: Record<string, () => void> = {
  "/brief": () => void import("@/pages/SiteBriefPage"),
  "/sites": () => void import("@/pages/SitesPage"),
  "/analyze": () => void import("@/pages/Analyze"),
  "/dashboard": () => void import("@/pages/Dashboard"),
  "/demos": () => void import("@/pages/demos/DemosIndex"),
};

const prefetch = (to: string) => ({ onPointerEnter: PREFETCH[to], onFocus: PREFETCH[to] });

/** A lot that catches its water: the outline of a parking lot, filled along its low side. */
export function LotMark() {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
      <path d="M2 2h9v7h5V2h6v20H2z" fill="none" stroke="currentColor" strokeWidth="2" />
      <path d="M4.5 15.5h15v4h-15z" fill="#46b4dc" />
    </svg>
  );
}

export function AppNav() {
  // Display modes, the HUD and the command palette act on the studio's map only.
  const inStudio = useLocation().pathname === "/analyze";
  return (
    <header className="site-nav">
      {/* Keyboard users get a shortcut past the nav; invisible until focused. */}
      <a href="#main" className="site-skip">
        Skip to content
      </a>
      <Link to="/" className="site-name">
        <LotMark />
        {SITE.name}
      </Link>
      <nav aria-label="Main">
        {links.map(({ to, label }) => (
          <NavLink key={to} to={to} {...prefetch(to)}>
            {label}
          </NavLink>
        ))}
      </nav>
      <div className="site-nav-end">
        {inStudio && <NavOpticsControls />}
        <NavLink to="/brief" className="site-start" {...prefetch("/brief")}>
          Start a brief
        </NavLink>
      </div>
    </header>
  );
}
