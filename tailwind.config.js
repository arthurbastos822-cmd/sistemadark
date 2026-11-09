/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./app/**/*.{js,jsx,mdx}", "./components/**/*.{js,jsx,mdx}"],
  corePlugins: { preflight: false },
  theme: {
    extend: {
      fontFamily: { sans: ['var(--jakarta)', '"Plus Jakarta Sans"', 'Arial', 'sans-serif'] },
    },
  },
  plugins: [],
}
