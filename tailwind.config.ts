import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      // Taken from the logo: charcoal letters, green roof, brass windows.
      colors: {
        ink: "#262924",
        muted: "#5C635A",
        line: "#D6DBD4",
        leaf: "#EBF0EA",
        roof: "#536B58",
        pine: "#2F4235",
        brass: { DEFAULT: "#D4943A", dark: "#C0822D" },
        // The quiet page tint behind white cards.
        linen: "#F7F7F5",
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
