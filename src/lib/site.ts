/**
 * Shared site-level constants.
 * Keeping external links and brand copy in one place avoids drift across pages.
 */

export const SITE = {
  /** Product name — the brand shown throughout the UI and in the page title. */
  name: "Mannahatta",
  /** The organisation behind it, credited in the footer and PDF export. */
  creator: "Vers3Dynamics",
  tagline: "What was. What is. What could be.",
  url: "https://vers3dynamics.com",
  /** Where the app itself is served; printed on briefs so a scenario can be reopened. */
  appUrl: "https://phaseroot.vercel.app",
  repoUrl: "https://github.com/topherchris420/cognisync-terrain-weaver",
} as const;
