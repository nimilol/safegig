import type { Config } from "tailwindcss";

// SafeGig palette: bottle green + bone, with a touch of vermillion.
const v = (name: string) => `rgb(var(--${name}) / <alpha-value>)`;
export default {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        bone: v("bone"),
        paper: v("paper"),
        ink: v("ink"),
        muted: v("muted"),
        line: v("line"),
        bottle: { DEFAULT: v("bottle"), deep: v("bottle-deep"), soft: v("bottle-soft") },
        vermillion: { DEFAULT: v("vermillion"), soft: v("vermillion-soft") },
      },
      fontFamily: {
        display: ["var(--font-display)", "Georgia", "serif"],
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
        mono: ["ui-monospace", "SFMono-Regular", "Menlo", "monospace"],
      },
      borderRadius: { xl: "14px" },
    },
  },
  plugins: [],
} satisfies Config;
