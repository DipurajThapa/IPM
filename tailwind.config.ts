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
      },
    },
  },
  plugins: [],
};

export default config;
