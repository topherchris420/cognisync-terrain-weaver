/**
 * Shared site-level constants.
 * Keeping external links and brand copy in one place avoids drift across pages.
 */

export const SITE = {
  /** Product name — the brand shown throughout the UI and in the page title. */
  name: "Mannahatta",
  /** The organisation behind it, credited in the footer and PDF export. */
  creator: "Vers3Dynamics",
  tagline: "Screen a parking lot before you visit",
  /** Where the app itself is served; printed on briefs and exports so they can be reopened. */
  appUrl: "https://phaseroot.vercel.app",
  repoUrl: "https://github.com/topherchris420/cognisync-terrain-weaver",
  /** A public issue, so it carries nothing from the page: a brief's address holds the lot's outline. */
  feedbackUrl: "https://github.com/topherchris420/cognisync-terrain-weaver/issues/new?template=feedback.md",
} as const;
