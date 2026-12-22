import type { Config } from "tailwindcss";
import tailwindcssAnimate from "tailwindcss-animate";

export default {
  darkMode: ["class"],
  content: [
    "./pages/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
    "./app/**/*.{ts,tsx}",
    "./src/**/*.{ts,tsx}",
  ],
  prefix: "",
  theme: {
    container: {
      center: true,
      padding: "2rem",
      screens: { "2xl": "1400px" },
    },
    extend: {
      colors: {
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))",
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary))",
          foreground: "hsl(var(--secondary-foreground))",
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))",
        },
        good: "hsl(var(--good))",
        warning: {
          DEFAULT: "hsl(var(--warning))",
          foreground: "hsl(var(--warning-foreground))",
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))",
        },
        popover: {
          DEFAULT: "hsl(var(--popover))",
          foreground: "hsl(var(--popover-foreground))",
        },
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },
        surface: {
          pavement: "hsl(var(--surface-pavement))",
          building: "hsl(var(--surface-building))",
          vegetation: "hsl(var(--surface-vegetation))",
          water: "hsl(var(--surface-water))",
          soil: "hsl(var(--surface-soil))",
        },
        sidebar: {
          DEFAULT: "hsl(var(--sidebar-background))",
          foreground: "hsl(var(--sidebar-foreground))",
          primary: "hsl(var(--sidebar-primary))",
          "primary-foreground": "hsl(var(--sidebar-primary-foreground))",
          accent: "hsl(var(--sidebar-accent))",
          "accent-foreground": "hsl(var(--sidebar-accent-foreground))",
          border: "hsl(var(--sidebar-border))",
          ring: "hsl(var(--sidebar-ring))",
        },
        // Catalyst — the hidden layer. A single restrained gold, used nowhere
        // else in the app, so its appearance always means one thing.
        catalyst: {
          DEFAULT: "hsl(var(--catalyst-gold))",
          muted: "hsl(var(--catalyst-gold-muted))",
          foreground: "hsl(var(--catalyst-ink))",
        },
      },
      fontFamily: {
        sans: ["Overpass", "system-ui", "sans-serif"],
        mono: ["'Overpass Mono'", "ui-monospace", "monospace"],
        display: ["Overpass", "system-ui", "sans-serif"],
        editorial: ["Overpass", "system-ui", "sans-serif"],
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
      },
      keyframes: {
        "accordion-down": {
          from: { height: "0" },
          to: { height: "var(--radix-accordion-content-height)" },
        },
        "accordion-up": {
          from: { height: "var(--radix-accordion-content-height)" },
          to: { height: "0" },
        },
        "fade-in": {
          "0%": { opacity: "0", transform: "translateY(4px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        "pulse-soft": {
          "0%, 100%": { opacity: "1" },
          "50%": { opacity: "0.6" },
        },
        "catalyst-ripple": {
          "0%": { transform: "scale(0.2)", opacity: "0" },
          "12%": { opacity: "0.55" },
          "100%": { transform: "scale(1)", opacity: "0" },
        },
        "catalyst-rise": {
          "0%": { opacity: "0", transform: "translateY(10px)", letterSpacing: "0.5em" },
          "100%": { opacity: "1", transform: "translateY(0)", letterSpacing: "0.22em" },
        },
        "catalyst-rule": {
          "0%": { transform: "scaleX(0)" },
          "100%": { transform: "scaleX(1)" },
        },
      },
      animation: {
        "accordion-down": "accordion-down 0.2s ease-out",
        "accordion-up": "accordion-up 0.2s ease-out",
        "fade-in": "fade-in 0.4s ease-out",
        "pulse-soft": "pulse-soft 2.4s ease-in-out infinite",
        "catalyst-ripple": "catalyst-ripple 3.4s cubic-bezier(0.16, 1, 0.3, 1) forwards",
        "catalyst-rise": "catalyst-rise 1.1s cubic-bezier(0.16, 1, 0.3, 1) both",
        "catalyst-rule": "catalyst-rule 1.4s cubic-bezier(0.16, 1, 0.3, 1) both",
      },
    },
  },
  plugins: [tailwindcssAnimate],
} satisfies Config;
