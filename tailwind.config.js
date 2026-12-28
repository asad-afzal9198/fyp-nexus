// Design settings of the whole app. Change a value here and every page changes.

/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      // Our own colour names, used as classes such as bg-forest and text-ink
      colors: {
        forest: { DEFAULT: "#12392D", deep: "#0C2A21", mid: "#1E4D3E", soft: "#2C6352", mist: "#E6EEEA" },
        paper: "#F5F6F2",
        surface: "#FFFFFF",
        line: { DEFAULT: "#E2E5DE", strong: "#CBD1C8" },
        ink: { DEFAULT: "#16201B", 2: "#4E5A53", 3: "var(--ink-3, #87918B)" },
        marigold: { DEFAULT: "#E2A229", deep: "#B97F12", tint: "#FBF0D6" },
        ok: { DEFAULT: "#2F8A5A", tint: "#E3F2E9" },
        warn: { DEFAULT: "#D27D24", tint: "#FBEBD9" },
        risk: { DEFAULT: "#C4432E", tint: "#F8E1DC" },
      },
      fontFamily: {
        display: ['"Bricolage Grotesque Variable"', "system-ui", "sans-serif"],
        sans: ['"IBM Plex Sans"', "system-ui", "-apple-system", "Segoe UI", "sans-serif"],
      },
      borderRadius: { panel: "14px", tile: "10px" },
      boxShadow: {
        card: "0 1px 2px rgba(18,57,45,0.05)",
        lift: "0 1px 0 rgba(18,57,45,0.04), 0 8px 24px -12px rgba(18,57,45,0.18)",
        pop: "0 12px 40px -12px rgba(12,42,33,0.35)",
      },
      keyframes: {
        shimmer: { "100%": { transform: "translateX(100%)" } },
      },
      animation: { shimmer: "shimmer 1.4s infinite" },
    },
  },
  plugins: [],
};
