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
        navy: {
          primary: '#102A43',
          deep: '#0B2239',
        },
        royal: {
          DEFAULT: '#2563EB',
          hover: '#1D4ED8',
          completed: '#1E40AF',
        },
        skyops: {
          accent: '#7DD3FC',
          light: '#EAF4FF',
          app: '#F3F8FD',
          border: '#D8E5F2',
          muted: '#52677D',
        },
      },
    },
  },
  plugins: [],
};
