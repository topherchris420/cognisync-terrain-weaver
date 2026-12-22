import { useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import { AppNav } from "@/components/AppNav";
import { SiteFooter } from "@/components/SiteFooter";
import { usePageTitle } from "@/hooks/use-page-title";
import "@/styles/atlas.css";
import "@/styles/demos.css";
import "@/styles/sites.css";

const NotFound = () => {
  usePageTitle("Page not found");
  const { pathname } = useLocation();

  useEffect(() => {
    console.error("404 Error: User attempted to access non-existent route:", pathname);
  }, [pathname]);

  return (
    <div className="atlas-app demo-page">
      <AppNav />
      <main id="main" className="sites-page">
        <section className="sites-empty">
          <h1>There’s no page here</h1>
          <p>
            Nothing is at <strong>{pathname}</strong>. It may have moved, or the link may be missing a piece.
          </p>
          <div>
            <Link to="/brief" className="demo-button">
              Start a brief
            </Link>
            <Link to="/" className="sites-quiet inline-flex items-center">
              Go to the front page
            </Link>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
};

export default NotFound;
