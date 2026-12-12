import type { Config } from "tailwindcss";
import plugin from "tailwindcss/plugin";

// Design tokens for the app (docs/rules/ui-standards.md, Design system).
// Colours are HSL triples (hue saturation lightness) so Tailwind can apply
// opacity modifiers. The triples are written once to :root as CSS variables
// below, and the colour names map to them. Screens use these names only; no
// hex values or pixel sizes in components.
const colorTokens = {
  background: "0 0% 100%",
  foreground: "222 47% 11%",
  card: "0 0% 100%",
  "card-foreground": "222 47% 11%",
  primary: "221 60% 30%",
  "primary-foreground": "0 0% 100%",
  secondary: "210 20% 94%",
  "secondary-foreground": "222 47% 11%",
  muted: "210 20% 94%",
  "muted-foreground": "215 16% 35%",
  accent: "210 20% 94%",
  "accent-foreground": "222 47% 11%",
  destructive: "0 60% 40%",
  "destructive-foreground": "0 0% 100%",
  border: "214 20% 80%",
  input: "214 20% 80%",
  ring: "221 60% 40%",
} as const;

const radiusToken = "0.5rem";

const config: Config = {
  darkMode: ["class"],
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    container: {
      center: true,
      padding: "1rem",
    },
    extend: {
      colors: Object.fromEntries(
        Object.keys(colorTokens).map((name) => [
          name,
          `hsl(var(--${name}) / <alpha-value>)`,
        ]),
      ),
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
      },
      maxWidth: {
        content: "40rem",
      },
    },
  },
  plugins: [
    plugin(({ addBase }) => {
      addBase({
        ":root": {
          ...Object.fromEntries(
            Object.entries(colorTokens).map(([name, value]) => [
              `--${name}`,
              value,
            ]),
          ),
          "--radius": radiusToken,
        },
      });
    }),
  ],
};

export default config;
