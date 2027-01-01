import { Link } from "react-router-dom";
import { SITE } from "@/lib/site";

const docs = (path: string) => `${SITE.repoUrl}/blob/main/${path}`;

/** The end of every reading page: where to go, and what this is not. */
export function SiteFooter() {
  return (
    <footer className="site-foot">
      <p className="site-foot-line">{SITE.tagline}.</p>
      <nav aria-label="Footer">
        <ul>
          <li>
            <Link to="/brief">Start a brief</Link>
          </li>
          <li>
            <Link to="/sites">Sites</Link>
          </li>
          <li>
            <Link to="/drainage">Drainage study</Link>
          </li>
          <li>
            <Link to="/demos/parking-lot/brief">Queens example</Link>
          </li>
        </ul>
        <ul>
          <li>
            <Link to="/demos">Worked examples</Link>
          </li>
          <li>
            <Link to="/analyze">Map studio</Link>
          </li>
          <li>
            <Link to="/dashboard">Studies</Link>
          </li>
          <li>
            <Link to="/futures">Futures lab (experimental)</Link>
          </li>
        </ul>
        <ul>
          <li>
            <a href={docs("experiments/INDEX.md")}>Experiments</a>
          </li>
          <li>
            <a href={SITE.repoUrl}>Source code</a>
          </li>
          <li>
            <a href={SITE.feedbackUrl} aria-describedby="feedback-note">
              Send feedback
            </a>
            <p id="feedback-note" className="site-foot-note">
              Opens a public GitHub issue. You’ll need an account there.
            </p>
          </li>
        </ul>
      </nav>
      <p className="site-foot-limits">
        Preliminary estimates only. Construction needs engineering review. Use official flood warnings and obtain approvals and guarantees from the relevant authority and provider. {SITE.name} is open source, by {SITE.creator}.
      </p>
    </footer>
  );
}
