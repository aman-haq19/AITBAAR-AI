/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        canvas: '#F6F5F1',
        surface: '#FFFFFF',
        ink: '#1A1E24',
        muted: '#5A6270',
        border: '#E2E0D8',
        verified: {
          DEFAULT: '#0F766E',
          soft: '#ECFDF5',
          ring: '#99F6E4',
        },
        review: {
          DEFAULT: '#B45309',
          soft: '#FFFBEB',
          ring: '#FDE68A',
        },
        alert: {
          DEFAULT: '#B91C1C',
          soft: '#FEF2F2',
          ring: '#FECACA',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
    },
  },
  plugins: [],
};
