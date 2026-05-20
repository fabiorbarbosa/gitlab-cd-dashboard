/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./src/**/*.{html,ts}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["Inter", "ui-sans-serif", "system-ui", "sans-serif"]
      },
      colors: {
        ink: {
          950: "#101417",
          900: "#172025",
          800: "#253037"
        }
      },
      boxShadow: {
        panel: "0 18px 60px rgb(16 20 23 / 0.12)"
      }
    }
  },
  plugins: []
};
