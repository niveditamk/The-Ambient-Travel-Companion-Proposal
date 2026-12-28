/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'Source Sans 3', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
      colors: {
        ivory: '#FFF9F1',
        marigold: '#FFBC12',
        peach: '#FFE5D5',
        lavender: '#F4E8FC',
        orchid: '#762197',
        graphite: '#302B36',
      },
    },
  },
  plugins: [],
};
