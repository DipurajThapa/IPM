import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      // Navy to royal blue for the brand, brass for the windows. The gradient itself is in globals.css.
      colors: {
        ink: "#1C1E30",
        muted: "#5A5D70",
        line: "#D9DBE8",
        leaf: "#ECEEFA",
        roof: "#4654CC",
        pine: "#171C67",
        brass: { DEFAULT: "#D4943A", dark: "#C0822D" },
        // The quiet page tint behind white cards.
        linen: "#F7F7FB",
      },
      // Body text is 2px under Tailwind's usual sizes.
      fontSize: { base: ["14px", "22px"], lg: ["16px", "26px"] },
      boxShadow: { card: "0 1px 3px rgba(38,41,36,.08), 0 1px 2px rgba(38,41,36,.06)", raised: "0 14px 34px rgba(38,41,36,.14)" },
      fontFamily: { figure: ["Inter", "Plus Jakarta Sans", "sans-serif"] },
    },
  },
  plugins: [],
};

export default config;
