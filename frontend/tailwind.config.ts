import type { Config } from "tailwindcss";

export default {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        background: "rgb(var(--color-background) / <alpha-value>)",
        surface: "rgb(var(--color-surface) / <alpha-value>)",
        card: "rgb(var(--color-card) / <alpha-value>)",
        cardHover: "rgb(var(--color-card-hover) / <alpha-value>)",
        border: "rgb(var(--color-border) / var(--border-alpha))",
        borderHover: "rgb(var(--color-border-hover) / var(--border-hover-alpha))",
        primary: "rgb(var(--color-primary) / <alpha-value>)",
        primaryHover: "rgb(var(--color-primary-hover) / <alpha-value>)",
        onPrimary: "rgb(var(--color-on-primary) / <alpha-value>)",
        textPrimary: "rgb(var(--color-text-primary) / <alpha-value>)",
        textSecondary: "rgb(var(--color-text-secondary) / <alpha-value>)",
        badgeMax: "rgb(var(--color-badge-max) / <alpha-value>)",
        badgeMaxBg: "var(--color-badge-max-bg)",
        badgeHigh: "rgb(var(--color-primary) / <alpha-value>)",
        accent: "rgb(var(--color-accent) / <alpha-value>)",
      },
      borderRadius: {
        tidal: "10px",
      },
    },
  },
  plugins: [],
} satisfies Config;
