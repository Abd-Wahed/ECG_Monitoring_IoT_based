/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        bg: {
          DEFAULT: "#F2F1EE", // warm light page background
          sidebar: "#FFFFFF",
          panel: "#FFFFFF",   // stat cards / panels
          panelAlt: "#F7F6F3",
        },
        accent: {
          orange: "#F1652C",
          orangeSoft: "#FDE7DB",
          green: "#22A06B",
          greenSoft: "#E1F3EA",
          red: "#E5484D",
          redSoft: "#FBE2E2",
          yellow: "#D9A441",
          yellowSoft: "#FBF0DA",
          blue: "#3B7CE0",
        },
        ink: "#1A1A1A",
        muted: "#8B8D98",
      },
      boxShadow: {
        card: "0 2px 10px rgba(20, 20, 20, 0.05)",
        cardHover: "0 6px 20px rgba(20, 20, 20, 0.08)",
      },
      borderRadius: {
        xl2: "1rem",
      },
    },
  },
  plugins: [],
};
