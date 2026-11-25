/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
      colors: {
        midnight: '#0B1220',
        navy: {
          secondary: '#111E30',
          elevated: '#16263A',
          card: '#192B40',
          border: '#293B50',
        },
        teal: {
          brand: '#20C7B7',
        },
        sky: {
          brand: '#55A9FF',
        },
      },
    },
  },
  plugins: [],
};
